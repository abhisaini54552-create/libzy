<?php

namespace App\Http\Controllers;

use App\Models\Payment;
use App\Models\User;
use App\Notifications\BookingConfirmedNotification;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use JsonException;

class PaymentController extends ApiController
{
    public function index(Request $request): JsonResponse
    {
        return $this->success(DB::table('payments')
            ->where('user_id', $request->user()->id)
            ->orderByDesc('created_at')
            ->get()
            ->map(fn (object $payment) => $this->paymentPayload($payment)));
    }

    public function show(Request $request, string $id): JsonResponse
    {
        $payment = Payment::query()->find($id);
        abort_if(! $payment, 404, 'Payment not found.');
        Gate::authorize('view', $payment);

        return $this->success($this->paymentPayload($payment));
    }

    public function createOrder(Request $request): JsonResponse
    {
        $data = $request->validate(['booking_id' => ['required', 'string', 'exists:bookings,id']]);
        $booking = DB::table('bookings')
            ->where('id', $data['booking_id'])
            ->where('user_id', $request->user()->id)
            ->first();
        abort_if(! $booking, 404, 'Booking not found.');
        abort_if($booking->status !== 'pending_payment', 422, 'This booking does not need a payment.');

        $key = config('services.razorpay.key');
        $secret = config('services.razorpay.secret');
        abort_if(! $key || ! $secret, 503, 'Razorpay is not configured on the server.');

        $price = json_decode($booking->price, true, flags: JSON_THROW_ON_ERROR);
        $response = Http::withBasicAuth($key, $secret)
            ->acceptJson()
            ->timeout(15)
            ->post('https://api.razorpay.com/v1/orders', [
                'amount' => (int) round((float) $price['total'] * 100),
                'currency' => 'INR',
                'receipt' => $booking->code,
                'notes' => ['booking_id' => $booking->id],
            ])
            ->throw()
            ->json();

        $paymentId = (string) Str::uuid();
        DB::table('payments')->insert([
            'id' => $paymentId,
            'user_id' => $booking->user_id,
            'booking_id' => $booking->id,
            'description' => $booking->plan_name.' - '.$booking->library_name,
            'amount' => $price['total'],
            'currency' => 'INR',
            'method' => 'upi',
            'method_label' => 'Razorpay',
            'status' => 'pending',
            'gateway_ref' => null,
            'razorpay_order_id' => $response['id'],
            'invoice_number' => null,
            'failure_reason' => null,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return $this->success([
            'orderId' => $response['id'],
            'amount' => (int) $response['amount'],
            'currency' => $response['currency'],
        ], 'Payment order created.');
    }

    public function verify(Request $request): JsonResponse
    {
        $data = $request->validate([
            'razorpay_payment_id' => ['required', 'string'],
            'razorpay_order_id' => ['required', 'string'],
            'razorpay_signature' => ['required', 'string'],
        ]);
        $secret = config('services.razorpay.secret');
        abort_if(! $secret, 503, 'Razorpay is not configured on the server.');
        $expected = hash_hmac('sha256', $data['razorpay_order_id'].'|'.$data['razorpay_payment_id'], $secret);
        abort_unless(hash_equals($expected, $data['razorpay_signature']), 422, 'Payment signature is invalid.');
        $key = config('services.razorpay.key');
        abort_if(! $key, 503, 'Razorpay is not configured on the server.');

        $payment = DB::table('payments')
            ->where('razorpay_order_id', $data['razorpay_order_id'])
            ->where('user_id', $request->user()->id)
            ->first();
        abort_if(! $payment, 404, 'Payment order not found.');
        if ($payment->status === 'success') {
            return $this->success([
                'paymentId' => (string) $payment->id,
                'method' => $payment->method,
                'methodLabel' => $payment->method_label,
            ], 'Payment verified.');
        }
        abort_unless(in_array($payment->status, ['pending', 'failed'], true), 422, 'This payment order is no longer pending.');

        $gatewayPayment = Http::withBasicAuth($key, $secret)
            ->acceptJson()
            ->timeout(15)
            ->get('https://api.razorpay.com/v1/payments/'.$data['razorpay_payment_id'])
            ->throw()
            ->json();

        $result = $this->settleCapturedPayment($payment, $gatewayPayment);
        abort_if($result === 'refunded', 409, 'The booking is no longer available. A refund has been initiated.');
        $payment = DB::table('payments')->where('id', $payment->id)->firstOrFail();

        return $this->success([
            'paymentId' => (string) $payment->id,
            'method' => $payment->method,
            'methodLabel' => $payment->method_label,
        ], 'Payment verified.');
    }

    public function webhook(Request $request): JsonResponse
    {
        $secret = config('services.razorpay.webhook_secret');
        abort_if(! $secret, 503, 'Razorpay webhook verification is not configured.');

        $body = $request->getContent();
        $signature = (string) $request->header('X-Razorpay-Signature', '');
        $expected = hash_hmac('sha256', $body, $secret);
        abort_unless($signature !== '' && hash_equals($expected, $signature), 403, 'Webhook signature is invalid.');

        try {
            $payload = json_decode($body, true, 512, JSON_THROW_ON_ERROR);
        } catch (JsonException) {
            abort(400, 'Webhook body must be valid JSON.');
        }
        abort_unless(is_array($payload) && is_string($payload['event'] ?? null), 422, 'Webhook event is missing.');

        $event = $payload['event'];
        abort_if(strlen($event) > 100, 422, 'Webhook event name is invalid.');
        $eventId = (string) $request->header('X-Razorpay-Event-Id', '');
        if ($eventId === '') {
            $eventId = hash('sha256', $body);
        }
        abort_if(strlen($eventId) > 128, 422, 'Webhook event ID is invalid.');
        $storedEvent = DB::table('razorpay_webhook_events')->where('event_id', $eventId)->first();
        if ($storedEvent && $storedEvent->processed_at !== null) {
            return $this->success(null, 'Webhook event already processed.');
        }

        if (in_array($event, ['payment.captured', 'order.paid'], true)) {
            $gatewayPayment = data_get($payload, 'payload.payment.entity');
            abort_unless(is_array($gatewayPayment), 422, 'Captured payment data is missing.');
            $gatewayPayment = Validator::make($gatewayPayment, [
                'id' => ['required', 'string'],
                'order_id' => ['required', 'string'],
                'status' => ['required', 'string'],
                'amount' => ['required', 'integer', 'min:1'],
            ])->validate();
            $payment = DB::table('payments')->where('razorpay_order_id', $gatewayPayment['order_id'])->first();

            if ($payment && ! in_array($payment->status, ['success', 'refunded'], true)) {
                $this->settleCapturedPayment($payment, $gatewayPayment);
            }
        } elseif ($event === 'payment.failed') {
            $gatewayPayment = data_get($payload, 'payload.payment.entity');
            abort_unless(is_array($gatewayPayment), 422, 'Failed payment data is missing.');
            $gatewayPayment = Validator::make($gatewayPayment, [
                'order_id' => ['required', 'string'],
                'error_description' => ['nullable', 'string', 'max:1000'],
            ])->validate();
            $payment = DB::table('payments')->where('razorpay_order_id', $gatewayPayment['order_id'])->first();

            if ($payment && $payment->status === 'pending') {
                DB::transaction(function () use ($payment, $gatewayPayment): void {
                    $current = DB::table('payments')->where('id', $payment->id)->lockForUpdate()->first();
                    if (! $current || $current->status !== 'pending') {
                        return;
                    }

                    $reason = $gatewayPayment['error_description'] ?? 'Payment failed at the payment gateway.';
                    DB::table('payments')->where('id', $current->id)->update([
                        'status' => 'failed',
                        'failure_reason' => $reason,
                        'updated_at' => now(),
                    ]);
                    $this->notify(
                        (string) $current->user_id,
                        'payment',
                        'Payment failed',
                        "Payment for booking {$current->booking_id} failed: {$reason}",
                        '/student/payments',
                    );

                });
            }
        }

        DB::table('razorpay_webhook_events')->insertOrIgnore([
            'event_id' => $eventId,
            'event' => $event,
            'processed_at' => now(),
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return $this->success(null, 'Webhook event processed.');
    }

    private function settleCapturedPayment(object $payment, array $gatewayPayment): string
    {
        abort_unless(
            ($gatewayPayment['order_id'] ?? null) === $payment->razorpay_order_id
                && ($gatewayPayment['status'] ?? null) === 'captured'
                && (int) ($gatewayPayment['amount'] ?? 0) === (int) round((float) $payment->amount * 100),
            422,
            'The payment could not be confirmed as captured.',
        );

        $method = in_array($gatewayPayment['method'] ?? '', ['upi', 'card', 'netbanking'], true)
            ? $gatewayPayment['method']
            : 'upi';
        $label = match ($method) {
            'card' => trim(($gatewayPayment['card']['network'] ?? 'Card').' •••• '.($gatewayPayment['card']['last4'] ?? '')),
            'netbanking' => 'Net banking'.(isset($gatewayPayment['bank']) ? ' · '.$gatewayPayment['bank'] : ''),
            default => 'UPI'.(isset($gatewayPayment['vpa']) ? ' · '.$gatewayPayment['vpa'] : ''),
        };
        $invoice = 'SL/'.now()->format('y').'-'.now()->addYear()->format('y').'/'.Str::upper(Str::random(8));

        $result = DB::transaction(function () use ($payment, $gatewayPayment, $method, $label, $invoice): string {
            $booking = DB::table('bookings')->where('id', $payment->booking_id)->lockForUpdate()->first();
            $currentPayment = DB::table('payments')->where('id', $payment->id)->lockForUpdate()->first();
            if ($currentPayment->status === 'success' && $booking->payment_id === $payment->id) {
                return 'already_confirmed';
            }
            if (! in_array($currentPayment->status, ['pending', 'failed'], true) || $booking->status !== 'pending_payment') {
                return 'late';
            }

            DB::table('payments')->where('id', $payment->id)->update([
                'method' => $method,
                'method_label' => $label,
                'status' => 'success',
                'gateway_ref' => $gatewayPayment['id'],
                'razorpay_order_id' => $gatewayPayment['order_id'],
                'invoice_number' => $invoice,
                'updated_at' => now(),
            ]);

            DB::table('bookings')->where('id', $payment->booking_id)->update([
                'status' => 'confirmed',
                'payment_id' => $payment->id,
                'updated_at' => now(),
            ]);

            $booking = DB::table('bookings')->where('id', $payment->booking_id)->first();
            if ($booking->plan_duration !== 'daily') {
                $plan = DB::table('membership_plans')->where('id', $booking->plan_id)->first();
                DB::table('memberships')->updateOrInsert(
                    ['booking_id' => $booking->id],
                    [
                        'id' => (string) Str::uuid(),
                        'user_id' => $booking->user_id,
                        'library_id' => $booking->library_id,
                        'plan_id' => $booking->plan_id,
                        'duration' => $booking->plan_duration,
                        'seat_type' => $plan->seat_type,
                        'seat_label' => $booking->seat_label,
                        'slot' => $booking->slot,
                        'start_date' => $booking->start_date,
                        'end_date' => $booking->end_date,
                        'status' => 'active',
                        'auto_renew' => false,
                        'amount_paid' => $payment->amount,
                        'created_at' => now(),
                        'updated_at' => now(),
                    ],
                );
            }

            $this->notify($booking->user_id, 'booking', 'Booking confirmed',
                "Seat {$booking->seat_label} at {$booking->library_name} is reserved. Show code {$booking->code} at the desk.",
                '/student/bookings/'.$booking->id);
            $this->notify($booking->user_id, 'payment', 'Payment received',
                "Payment received for booking {$booking->code}. Invoice {$invoice}.",
                '/student/payments/'.$payment->id.'/invoice');

            return 'confirmed';
        });

        if ($result === 'late') {
            $key = config('services.razorpay.key');
            $secret = config('services.razorpay.secret');
            abort_if(! $key || ! $secret, 503, 'Razorpay is not configured; the captured payment could not be refunded.');
            Http::withBasicAuth($key, $secret)
                ->acceptJson()
                ->timeout(15)
                ->post('https://api.razorpay.com/v1/payments/'.$gatewayPayment['id'].'/refund', [
                    'amount' => (int) round((float) $payment->amount * 100),
                    'notes' => ['booking_id' => $payment->booking_id, 'reason' => 'Booking is no longer available'],
                ])
                ->throw();
            DB::table('payments')->where('id', $payment->id)->update([
                'status' => 'refunded',
                'gateway_ref' => $gatewayPayment['id'],
                'failure_reason' => 'Payment captured after the booking was no longer available; refund initiated.',
                'updated_at' => now(),
            ]);
            $this->notify(
                (string) $payment->user_id,
                'payment',
                'Refund initiated',
                'The payment was captured after its booking expired, so a refund has been initiated.',
                '/student/payments',
            );

            return 'refunded';
        }

        if ($result === 'confirmed') {
            $booking = DB::table('bookings')->where('id', $payment->booking_id)->firstOrFail();
            User::query()->findOrFail($payment->user_id)->notify(new BookingConfirmedNotification(
                (string) $booking->id,
                (string) $booking->code,
                (string) $booking->library_name,
                (string) $booking->seat_label,
            ));
        }

        return $result;
    }

    public function failure(Request $request): JsonResponse
    {
        $data = $request->validate([
            'booking_id' => ['required', 'string', 'exists:bookings,id'],
            'razorpay_order_id' => ['required', 'string'],
            'reason' => ['required', 'string', 'max:1000'],
        ]);
        $booking = DB::table('bookings')
            ->where('id', $data['booking_id'])
            ->where('user_id', $request->user()->id)
            ->first();
        abort_if(! $booking, 404, 'Booking not found.');
        $payment = DB::table('payments')
            ->where('booking_id', $booking->id)
            ->where('razorpay_order_id', $data['razorpay_order_id'])
            ->where('status', 'pending')
            ->first();
        abort_if(! $payment, 404, 'Payment order not found.');

        DB::table('payments')->where('id', $payment->id)->update([
            'status' => 'failed',
            'failure_reason' => $data['reason'],
            'updated_at' => now(),
        ]);
        $this->notify(
            (string) $booking->user_id,
            'payment',
            'Payment failed',
            "Payment for booking {$booking->code} failed: {$data['reason']}",
            '/student/payments',
        );

        return $this->success(['paymentId' => (string) $payment->id], 'Payment failure recorded.');
    }

    /**
     * @return array<string, mixed>
     */
    private function paymentPayload(object $payment): array
    {
        return [
            'id' => (string) $payment->id,
            'userId' => (string) $payment->user_id,
            'bookingId' => (string) $payment->booking_id,
            'description' => $payment->description,
            'amount' => (float) $payment->amount,
            'currency' => $payment->currency,
            'method' => $payment->method,
            'methodLabel' => $payment->method_label,
            'status' => $payment->status,
            'gatewayRef' => $payment->gateway_ref,
            'invoiceNumber' => $payment->invoice_number,
            'failureReason' => $payment->failure_reason,
            'createdAt' => date(DATE_ATOM, strtotime($payment->created_at)),
        ];
    }

    private function notify(string $userId, string $type, string $title, string $message, string $link): void
    {
        DB::table('notifications')->insert([
            'id' => (string) Str::uuid(),
            'user_id' => $userId,
            'type' => $type,
            'title' => $title,
            'message' => $message,
            'link' => $link,
            'is_read' => false,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }
}
