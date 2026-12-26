<?php

namespace App\Http\Controllers;

use App\Models\Library;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class OwnerController extends ApiController
{
    public function __construct(private readonly LibraryController $libraries) {}

    public function stats(Request $request): JsonResponse
    {
        $libraryIds = $this->ownedLibraryIds($request);
        $libraryCount = count($libraryIds);
        $bookings = DB::table('bookings')->whereIn('library_id', $libraryIds);
        $bookingCount = (clone $bookings)->count();
        $todayBookings = (clone $bookings)->whereDate('start_date', today())->count();
        $studentCount = (clone $bookings)->distinct('user_id')->count('user_id');
        $memberships = DB::table('memberships')->whereIn('library_id', $libraryIds)->where('status', 'active');
        $membershipCount = (clone $memberships)->count();
        $seatCounts = DB::table('libraries')->whereIn('id', $libraryIds)
            ->selectRaw('COALESCE(SUM(total_seats), 0) as total, COALESCE(SUM(available_seats), 0) as available')
            ->first();
        $revenue = DB::table('payments as p')
            ->join('bookings as b', 'b.id', '=', 'p.booking_id')
            ->whereIn('b.library_id', $libraryIds)
            ->where('p.status', 'success')
            ->whereMonth('p.created_at', now()->month)
            ->whereYear('p.created_at', now()->year)
            ->sum('p.amount');
        $occupancy = $seatCounts->total > 0
            ? round((($seatCounts->total - $seatCounts->available) / $seatCounts->total) * 100, 1)
            : 0;

        return $this->success([
            $this->metric('total-libraries', 'Total libraries', $libraryCount, 'local_library', 'primary'),
            $this->metric('total-students', 'Total students', $studentCount, 'groups', 'accent'),
            $this->metric('active-memberships', 'Active memberships', $membershipCount, 'workspace_premium', 'success'),
            $this->metric('todays-bookings', "Today's bookings", $todayBookings, 'event_available', 'primary'),
            [...$this->metric('available-seats', 'Available seats', (int) $seatCounts->available, 'event_seat', 'warning'),
                'caption' => "of {$seatCounts->total} total seats"],
            $this->metric('occupancy-rate', 'Occupancy rate', $occupancy, 'donut_large', 'accent', 'percent'),
            $this->metric('monthly-revenue', 'Revenue this month', (float) $revenue, 'currency_rupee', 'success', 'currency'),
        ]);
    }

    public function libraries(Request $request): JsonResponse
    {
        return $this->success(DB::table('libraries')->where('owner_id', $request->user()->id)
            ->orderBy('name')->get()->map(fn (object $library) => $this->libraries->libraryPayload($library)));
    }

    public function createLibrary(Request $request): JsonResponse
    {
        $data = $this->validateLibrary($request);
        $id = 'lib-'.Str::uuid();
        $slug = $this->slug($data['name']);
        abort_if(DB::table('libraries')->where('slug', $slug)->exists(), 422, 'A library with this name already exists.');
        DB::transaction(function () use ($data, $request, $id, $slug): void {
            $this->saveLibrary($id, $request->user()->id, $slug, $data, true);
            $this->createDefaultSeats($id, $data['totalSeats']);
        });

        return $this->success($this->libraryById($id), 'Library submitted for verification.');
    }

    public function updateLibrary(Request $request, string $id): JsonResponse
    {
        $library = $this->ownedLibrary($request, $id);
        $data = $this->validateLibrary($request);
        $slug = $this->slug($data['name']);
        abort_if(DB::table('libraries')->where('slug', $slug)->where('id', '!=', $id)->exists(), 422,
            'A library with this name already exists.');
        DB::transaction(function () use ($data, $request, $id, $slug, $library): void {
            $this->saveLibrary($id, $request->user()->id, $slug, $data, false, (bool) $library->is_verified);
            $this->syncSeats($id, $data['totalSeats']);
        });

        return $this->success($this->libraryById($id), 'Library updated.');
    }

    public function deleteLibrary(Request $request, string $id): JsonResponse
    {
        $this->ownedLibrary($request, $id);
        abort_if(DB::table('bookings')->where('library_id', $id)->exists(), 409,
            'Libraries with booking history cannot be deleted.');
        DB::table('libraries')->where('id', $id)->delete();

        return $this->success(null, 'Library deleted.');
    }

    public function upload(Request $request): JsonResponse
    {
        $request->validate([
            'image' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
        ]);
        $path = $request->file('image')->store('library-images', 'public');

        return $this->success(['url' => Storage::disk('public')->url($path)], 'Image uploaded.');
    }

    public function bookings(Request $request): JsonResponse
    {
        $ids = $this->ownedLibraryIds($request);
        $rows = DB::table('bookings')->whereIn('library_id', $ids)->orderByDesc('created_at')->get();

        return $this->success($rows->map(fn (object $booking) => $this->bookingPayload($booking)));
    }

    public function payments(Request $request): JsonResponse
    {
        $ids = $this->ownedLibraryIds($request);

        return $this->success(DB::table('payments as p')
            ->join('bookings as b', 'b.id', '=', 'p.booking_id')
            ->whereIn('b.library_id', $ids)
            ->orderByDesc('p.created_at')
            ->select('p.*')
            ->get()->map(fn (object $payment) => $this->paymentPayload($payment)));
    }

    public function memberships(Request $request): JsonResponse
    {
        $ids = $this->ownedLibraryIds($request);

        return $this->success(DB::table('memberships as m')
            ->join('libraries as l', 'l.id', '=', 'm.library_id')
            ->join('membership_plans as p', 'p.id', '=', 'm.plan_id')
            ->whereIn('m.library_id', $ids)
            ->orderByDesc('m.start_date')
            ->select('m.*', 'l.name as library_name', 'l.slug as library_slug', 'l.area as library_area', 'p.name as plan_name')
            ->get()->map(fn (object $membership) => $this->membershipPayload($membership)));
    }

    public function students(Request $request): JsonResponse
    {
        $ids = $this->ownedLibraryIds($request);

        return $this->success(DB::table('users as u')
            ->join('bookings as b', 'b.user_id', '=', 'u.id')
            ->whereIn('b.library_id', $ids)
            ->where('u.role', 'student')
            ->select('u.id', 'u.name', 'u.email', 'u.phone', 'u.city', 'u.role', 'u.avatar', 'u.preferences', 'u.email_verified_at', 'u.created_at')
            ->distinct()
            ->get()->map(fn (object $user) => [
                'id' => (string) $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'phone' => $user->phone ?? '',
                'city' => $user->city ?? '',
                'role' => $user->role,
                'avatarUrl' => $user->avatar,
                'preferences' => json_decode($user->preferences ?? '{}', true) ?: [],
                'emailVerifiedAt' => $user->email_verified_at,
                'createdAt' => $user->created_at,
                'active' => true,
            ]));
    }

    /**
     * @return array<string, mixed>
     */
    private function validateLibrary(Request $request): array
    {
        return $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'description' => ['required', 'string', 'max:10000'],
            'phone' => ['required', 'string', 'max:30'],
            'email' => ['required', 'email', 'max:255'],
            'address' => ['required', 'array'],
            'address.line1' => ['required', 'string', 'max:255'],
            'address.area' => ['required', 'string', 'max:100'],
            'address.city' => ['required', 'string', 'max:100'],
            'address.state' => ['required', 'string', 'max:100'],
            'address.pincode' => ['required', 'string', 'max:20'],
            'location.lat' => ['required', 'numeric', 'between:-90,90'],
            'location.lng' => ['required', 'numeric', 'between:-180,180'],
            'facilities' => ['required', 'array'],
            'facilities.*' => ['string', 'max:80'],
            'openingHours' => ['required', 'array', 'size:7'],
            'openingHours.*.day' => ['required', 'in:mon,tue,wed,thu,fri,sat,sun'],
            'openingHours.*.open' => ['nullable', 'date_format:H:i'],
            'openingHours.*.close' => ['nullable', 'date_format:H:i'],
            'openingHours.*.closed' => ['required', 'boolean'],
            'isOpen24x7' => ['required', 'boolean'],
            'totalSeats' => ['required', 'integer', 'between:1,1000'],
            'pricePerDay' => ['required', 'numeric', 'min:0', 'max:1000000'],
            'pricePerMonth' => ['required', 'numeric', 'min:0', 'max:1000000'],
            'coverImage' => ['required', 'string', 'max:2048'],
            'images' => ['required', 'array'],
            'images.*' => ['string', 'max:2048'],
            'tags' => ['required', 'array'],
            'tags.*' => ['string', 'max:100'],
        ]);
    }

    /**
     * @param  array<string, mixed>  $data
     */
    private function saveLibrary(string $id, string $ownerId, string $slug, array $data, bool $new, bool $verified = false): void
    {
        $address = $data['address'];
        $location = $data['location'];
        $now = now();
        $attributes = [
            'owner_id' => $ownerId,
            'slug' => $slug,
            'name' => $data['name'],
            'description' => $data['description'],
            'address_line1' => $address['line1'],
            'area' => $address['area'],
            'city' => $address['city'],
            'state' => $address['state'],
            'pincode' => $address['pincode'],
            'latitude' => $location['lat'],
            'longitude' => $location['lng'],
            'cover_image' => $data['coverImage'],
            'price_per_day' => $data['pricePerDay'],
            'price_per_month' => $data['pricePerMonth'],
            'total_seats' => $data['totalSeats'],
            'is_open_24x7' => $data['isOpen24x7'],
            'phone' => $data['phone'],
            'email' => $data['email'],
            'tags' => json_encode($data['tags'], JSON_THROW_ON_ERROR),
            'updated_at' => $now,
        ];
        if ($new) {
            $attributes += [
                'id' => $id,
                'rating' => 0,
                'review_count' => 0,
                'available_seats' => $data['totalSeats'],
                'is_verified' => false,
                'is_featured' => false,
                'created_at' => $now,
            ];
            DB::table('libraries')->insert($attributes);
        } else {
            DB::table('libraries')->where('id', $id)->update($attributes + ['is_verified' => $verified]);
        }

        DB::table('library_images')->where('library_id', $id)->delete();
        $images = array_values(array_unique(array_merge([$data['coverImage']], $data['images'])));
        foreach ($images as $position => $url) {
            DB::table('library_images')->insert([
                'id' => $id.'-image-'.$position,
                'library_id' => $id,
                'url' => $url,
                'position' => $position,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }

        DB::table('facilities')->where('library_id', $id)->delete();
        foreach (array_unique($data['facilities']) as $facility) {
            DB::table('facilities')->insert([
                'id' => $id.'-facility-'.Str::slug($facility),
                'library_id' => $id,
                'name' => $facility,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }

        DB::table('opening_hours')->where('library_id', $id)->delete();
        foreach ($data['openingHours'] as $hours) {
            DB::table('opening_hours')->insert([
                'id' => $id.'-hours-'.$hours['day'],
                'library_id' => $id,
                'day' => $hours['day'],
                'opens_at' => $hours['open'] ?? null,
                'closes_at' => $hours['close'] ?? null,
                'is_closed' => $hours['closed'],
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }
    }

    private function createDefaultSeats(string $libraryId, int $count): void
    {
        $seats = [];
        for ($number = 1; $number <= $count; $number++) {
            $row = chr(65 + intdiv($number - 1, 10));
            $column = (($number - 1) % 10) + 1;
            $label = $row.$column;
            $seats[] = [
                'id' => $libraryId.'-'.$label,
                'library_id' => $libraryId,
                'label' => $label,
                'seat_row' => $row,
                'number' => $column,
                'category' => $column === 1 || $column === 10 ? 'premium' : 'standard',
                'status' => 'available',
                'features' => '[]',
                'created_at' => now(),
                'updated_at' => now(),
            ];
        }
        DB::table('seats')->insert($seats);
    }

    private function syncSeats(string $libraryId, int $count): void
    {
        $existing = DB::table('seats')->where('library_id', $libraryId)->orderBy('seat_row')->orderBy('number')->get();
        $bookedIds = DB::table('bookings')->where('library_id', $libraryId)->pluck('seat_id')->unique();
        abort_if($count < $bookedIds->count(), 409, 'Total seats cannot be lower than the number of seats with booking history.');

        if ($existing->isEmpty()) {
            $this->createDefaultSeats($libraryId, $count);
            DB::table('libraries')->where('id', $libraryId)->update(['available_seats' => $count]);

            return;
        }

        $wanted = [];
        for ($number = 1; $number <= $count; $number++) {
            $row = chr(65 + intdiv($number - 1, 10));
            $column = (($number - 1) % 10) + 1;
            $label = $row.$column;
            $id = $libraryId.'-'.$label;
            $wanted[] = $id;
            $seat = $existing->firstWhere('id', $id);
            if (! $seat) {
                DB::table('seats')->insert([
                    'id' => $id, 'library_id' => $libraryId, 'label' => $label, 'seat_row' => $row,
                    'number' => $column, 'category' => 'standard', 'status' => 'available', 'features' => '[]',
                    'created_at' => now(), 'updated_at' => now(),
                ]);
            }
        }
        abort_if($bookedIds->diff($wanted)->isNotEmpty(), 409, 'Cannot remove seats with booking history.');
        DB::table('seats')->where('library_id', $libraryId)->whereNotIn('id', $wanted)->delete();
        DB::table('libraries')->where('id', $libraryId)->update([
            'available_seats' => DB::table('seats')->where('library_id', $libraryId)->where('status', 'available')->count(),
        ]);
    }

    private function ownedLibrary(Request $request, string $id): object
    {
        $library = Library::query()->find($id);
        abort_if(! $library, 404, 'Library not found.');
        Gate::authorize('manage', $library);

        return $library;
    }

    /**
     * @return list<string>
     */
    private function ownedLibraryIds(Request $request): array
    {
        return DB::table('libraries')->where('owner_id', $request->user()->id)->pluck('id')->all();
    }

    private function libraryById(string $id): array
    {
        return $this->libraries->libraryPayload(DB::table('libraries')->where('id', $id)->firstOrFail());
    }

    private function slug(string $name): string
    {
        return Str::slug($name).'-'.Str::lower(Str::random(5));
    }

    /**
     * @return array<string, mixed>
     */
    private function metric(string $id, string $label, int|float $value, string $icon, string $tone, string $format = 'number'): array
    {
        return compact('id', 'label', 'value', 'format', 'icon', 'tone');
    }

    /**
     * @return array<string, mixed>
     */
    private function bookingPayload(object $booking): array
    {
        return [
            'id' => (string) $booking->id, 'code' => $booking->code, 'userId' => (string) $booking->user_id,
            'libraryId' => (string) $booking->library_id, 'libraryName' => $booking->library_name,
            'librarySlug' => $booking->library_slug, 'libraryArea' => $booking->library_area,
            'planId' => (string) $booking->plan_id, 'planName' => $booking->plan_name,
            'planDuration' => $booking->plan_duration, 'seatId' => (string) $booking->seat_id,
            'seatLabel' => $booking->seat_label, 'seatCategory' => $booking->seat_category,
            'slot' => $booking->slot, 'startDate' => $booking->start_date, 'endDate' => $booking->end_date,
            'status' => $booking->status, 'price' => json_decode($booking->price, true),
            'paymentId' => $booking->payment_id, 'createdAt' => date(DATE_ATOM, strtotime($booking->created_at)),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function paymentPayload(object $payment): array
    {
        return [
            'id' => (string) $payment->id, 'userId' => (string) $payment->user_id,
            'bookingId' => (string) $payment->booking_id, 'description' => $payment->description,
            'amount' => (float) $payment->amount, 'currency' => $payment->currency,
            'method' => $payment->method, 'methodLabel' => $payment->method_label, 'status' => $payment->status,
            'gatewayRef' => $payment->gateway_ref, 'invoiceNumber' => $payment->invoice_number,
            'failureReason' => $payment->failure_reason, 'createdAt' => date(DATE_ATOM, strtotime($payment->created_at)),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function membershipPayload(object $membership): array
    {
        return [
            'id' => (string) $membership->id, 'userId' => (string) $membership->user_id,
            'bookingId' => (string) $membership->booking_id, 'libraryId' => (string) $membership->library_id,
            'libraryName' => $membership->library_name, 'librarySlug' => $membership->library_slug,
            'libraryArea' => $membership->library_area, 'planId' => (string) $membership->plan_id,
            'planName' => $membership->plan_name, 'duration' => $membership->duration,
            'seatType' => $membership->seat_type, 'seatLabel' => $membership->seat_label,
            'slot' => $membership->slot, 'startDate' => $membership->start_date, 'endDate' => $membership->end_date,
            'status' => $membership->status, 'autoRenew' => (bool) $membership->auto_renew,
            'amountPaid' => (float) $membership->amount_paid,
        ];
    }
}
