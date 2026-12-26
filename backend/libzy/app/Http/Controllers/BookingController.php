<?php

namespace App\Http\Controllers;

use App\Models\Booking;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

class BookingController extends ApiController
{
    public function index(Request $request): JsonResponse
    {
        return $this->success(DB::table('bookings')
            ->where('user_id', $request->user()->id)
            ->orderByDesc('created_at')
            ->get()
            ->map(fn (object $booking) => $this->bookingPayload($booking)));
    }

    public function show(Request $request, string $id): JsonResponse
    {
        $booking = Booking::query()->find($id);
        abort_if(! $booking, 404, 'Booking not found.');
        Gate::authorize('view', $booking);

        return $this->success($this->bookingPayload($booking));
    }

    public function create(Request $request): JsonResponse
    {
        $data = $request->validate([
            'libraryId' => ['required', 'string', 'exists:libraries,id'],
            'planId' => ['required', 'string', 'exists:membership_plans,id'],
            'seatId' => ['required', 'string', 'exists:seats,id'],
            'slot' => ['required', 'in:full-day,morning,afternoon,evening'],
            'startDate' => ['required', 'date_format:Y-m-d', 'after_or_equal:today'],
        ]);

        $booking = DB::transaction(function () use ($request, $data): object {
            $library = DB::table('libraries')->where('id', $data['libraryId'])->lockForUpdate()->first();
            abort_if(! $library || ! $library->is_verified, 404, 'Library not found.');
            $plan = DB::table('membership_plans')
                ->where('id', $data['planId'])
                ->where('library_id', $library->id)
                ->first();
            abort_if(! $plan, 422, 'Choose a valid plan for this library.');
            $seat = DB::table('seats')
                ->where('id', $data['seatId'])
                ->where('library_id', $library->id)
                ->lockForUpdate()
                ->first();
            abort_if(! $seat, 422, 'Choose a valid seat for this library.');
            abort_if($seat->status === 'blocked', 409, 'That seat is not available.');
            $start = Carbon::parse($data['startDate'])->startOfDay();
            $end = $start->copy()->addDays(max(0, (int) $plan->duration_days - 1));

            $overlap = DB::table('bookings')
                ->where('seat_id', $seat->id)
                ->whereIn('status', ['pending_payment', 'confirmed'])
                ->whereDate('start_date', '<=', $end->toDateString())
                ->whereDate('end_date', '>=', $start->toDateString())
                ->get()
                ->contains(fn (object $existing) => $this->slotsOverlap($existing->slot, $data['slot']));
            abort_if($overlap, 409, 'That seat was just taken. Please choose another seat.');

            $base = round((float) $plan->price, 2);
            $slotPrice = round($base * ($data['slot'] === 'full-day' ? 1 : 0.6), 2);
            $surchargeRate = match ($seat->category) {
                'premium' => 0.15,
                'cabin' => 0.35,
                default => 0,
            };
            $surcharge = round($slotPrice * $surchargeRate, 2);
            $subtotal = round($slotPrice + $surcharge, 2);
            $gst = round($subtotal * 0.18, 2);
            $id = (string) Str::uuid();
            $code = 'SL-'.Str::upper(Str::random(6));
            $price = [
                'base' => $base,
                'slotAdjustment' => round($slotPrice - $base, 2),
                'seatSurcharge' => $surcharge,
                'subtotal' => $subtotal,
                'gst' => $gst,
                'total' => round($subtotal + $gst, 2),
            ];
            DB::table('bookings')->insert([
                'id' => $id,
                'code' => $code,
                'user_id' => $request->user()->id,
                'library_id' => $library->id,
                'library_name' => $library->name,
                'library_slug' => $library->slug,
                'library_area' => $library->area,
                'plan_id' => $plan->id,
                'plan_name' => $plan->name,
                'plan_duration' => $plan->duration,
                'seat_id' => $seat->id,
                'seat_label' => $seat->label,
                'seat_category' => $seat->category,
                'slot' => $data['slot'],
                'start_date' => $start->toDateString(),
                'end_date' => $end->toDateString(),
                'status' => 'pending_payment',
                'price' => json_encode($price, JSON_THROW_ON_ERROR),
                'payment_id' => null,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
            DB::table('notifications')->insert([
                'id' => (string) Str::uuid(),
                'user_id' => $request->user()->id,
                'type' => 'booking',
                'title' => 'Booking created',
                'message' => "Booking {$code} at {$library->name} is waiting for payment.",
                'link' => '/student/bookings/'.$id,
                'is_read' => false,
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            return DB::table('bookings')->where('id', $id)->first();
        });

        return $this->success($this->bookingPayload($booking), 'Booking created. Complete payment to confirm.', 201);
    }

    public function cancel(Request $request, string $id): JsonResponse
    {
        $booking = DB::transaction(function () use ($id): object {
            $booking = Booking::query()->where('id', $id)->lockForUpdate()->first();
            abort_if(! $booking, 404, 'Booking not found.');
            Gate::authorize('cancel', $booking);
            abort_if($booking->status === 'cancelled' || $booking->status === 'completed', 422, 'This booking can no longer be cancelled.');
            abort_if($booking->start_date <= now()->toDateString(), 422, 'Bookings can only be cancelled before the start date.');

            $payment = $booking->payment_id
                ? DB::table('payments')->where('id', $booking->payment_id)->lockForUpdate()->first()
                : null;
            if ($payment && $payment->status === 'success') {
                $key = config('services.razorpay.key');
                $secret = config('services.razorpay.secret');
                abort_if(! $key || ! $secret, 503, 'Razorpay is not configured; the paid booking was not cancelled.');
                Http::withBasicAuth($key, $secret)
                    ->acceptJson()
                    ->timeout(15)
                    ->post('https://api.razorpay.com/v1/payments/'.$payment->gateway_ref.'/refund', [
                        'amount' => (int) round((float) $payment->amount * 100),
                        'notes' => ['booking_id' => $booking->id],
                    ])
                    ->throw();
            }

            DB::table('bookings')->where('id', $booking->id)->update([
                'status' => 'cancelled',
                'updated_at' => now(),
            ]);
            if ($payment && $payment->status === 'success') {
                DB::table('payments')->where('id', $payment->id)->update([
                    'status' => 'refunded',
                    'updated_at' => now(),
                ]);
            }
            DB::table('memberships')->where('booking_id', $booking->id)->update([
                'status' => 'cancelled',
                'updated_at' => now(),
            ]);
            DB::table('notifications')->insert([
                'id' => (string) Str::uuid(),
                'user_id' => $booking->user_id,
                'type' => 'booking',
                'title' => 'Booking cancelled',
                'message' => "Your booking {$booking->code} at {$booking->library_name} was cancelled"
                    .($payment && $payment->status === 'success' ? ' and the refund was initiated.' : '.'),
                'link' => '/student/bookings/'.$booking->id,
                'is_read' => false,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
            if ($payment && $payment->status === 'success') {
                DB::table('notifications')->insert([
                    'id' => (string) Str::uuid(),
                    'user_id' => $booking->user_id,
                    'type' => 'payment',
                    'title' => 'Refund initiated',
                    'message' => "A refund for booking {$booking->code} has been initiated.",
                    'link' => '/student/payments/'.$payment->id,
                    'is_read' => false,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            }

            return DB::table('bookings')->where('id', $booking->id)->first();
        });

        return $this->success($this->bookingPayload($booking), 'Booking cancelled.');
    }

    /**
     * @return array<string, mixed>
     */
    private function bookingPayload(object $booking): array
    {
        return [
            'id' => (string) $booking->id,
            'code' => $booking->code,
            'userId' => (string) $booking->user_id,
            'libraryId' => (string) $booking->library_id,
            'libraryName' => $booking->library_name,
            'librarySlug' => $booking->library_slug,
            'libraryArea' => $booking->library_area,
            'planId' => (string) $booking->plan_id,
            'planName' => $booking->plan_name,
            'planDuration' => $booking->plan_duration,
            'seatId' => (string) $booking->seat_id,
            'seatLabel' => $booking->seat_label,
            'seatCategory' => $booking->seat_category,
            'slot' => $booking->slot,
            'startDate' => $booking->start_date,
            'endDate' => $booking->end_date,
            'status' => $booking->status,
            'price' => json_decode($booking->price, true, flags: JSON_THROW_ON_ERROR),
            'paymentId' => $booking->payment_id,
            'createdAt' => date(DATE_ATOM, strtotime($booking->created_at)),
        ];
    }

    private function slotsOverlap(string $existing, string $requested): bool
    {
        return $existing === 'full-day' || $requested === 'full-day' || $existing === $requested;
    }
}
