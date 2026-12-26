<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AdminController extends ApiController
{
    public function __construct(private readonly LibraryController $libraries) {}

    public function stats(): JsonResponse
    {
        $grossRevenue = (float) DB::table('payments')->whereIn('status', ['success', 'refunded'])->sum('amount');

        return $this->success([
            $this->metric('total-students', 'Total students', DB::table('users')->where('role', 'student')->count(), 'school', 'primary'),
            $this->metric('total-owners', 'Library owners', DB::table('users')->where('role', 'owner')->count(), 'storefront', 'accent'),
            $this->metric('total-libraries', 'Total libraries', DB::table('libraries')->count(), 'local_library', 'success'),
            $this->metric('total-bookings', 'Total bookings', DB::table('bookings')->count(), 'event_available', 'primary'),
            $this->metric('platform-revenue', 'Platform revenue', $grossRevenue, 'currency_rupee', 'success', 'currency'),
            [...$this->metric('pending-verifications', 'Pending verifications',
                DB::table('libraries')->where('is_verified', false)->whereNull('rejection_reason')->count(), 'pending_actions', 'warning'),
                'caption' => 'Libraries awaiting review'],
        ]);
    }

    public function libraries(Request $request): JsonResponse
    {
        $data = $request->validate(['status' => ['sometimes', 'in:pending,approved,rejected,all']]);
        $status = $data['status'] ?? 'pending';
        $query = DB::table('libraries');

        if ($status !== 'all') {
            match ($status) {
                'approved' => $query->where('is_verified', true),
                'rejected' => $query->whereNotNull('rejection_reason'),
                default => $query->where('is_verified', false)->whereNull('rejection_reason'),
            };
        }

        $items = $query->orderByDesc('created_at')->get()
            ->map(fn (object $library) => $this->libraries->libraryPayload($library))
            ->all();

        return $this->pageItems($items, $request);
    }

    public function approveLibrary(string $id): JsonResponse
    {
        $library = DB::table('libraries')->where('id', $id)->first();
        abort_if(! $library, 404, 'Library not found.');

        DB::table('libraries')->where('id', $id)->update([
            'is_verified' => true,
            'rejection_reason' => null,
            'updated_at' => now(),
        ]);

        return $this->success(
            $this->libraries->libraryPayload(DB::table('libraries')->where('id', $id)->first()),
            'Library approved.',
        );
    }

    public function rejectLibrary(Request $request, string $id): JsonResponse
    {
        $data = $request->validate(['reason' => ['required', 'string', 'min:3', 'max:2000']]);
        abort_unless(DB::table('libraries')->where('id', $id)->exists(), 404, 'Library not found.');
        DB::table('libraries')->where('id', $id)->update([
            'is_verified' => false,
            'rejection_reason' => $data['reason'],
            'updated_at' => now(),
        ]);

        return $this->success(
            $this->libraries->libraryPayload(DB::table('libraries')->where('id', $id)->first()),
            'Library rejected.',
        );
    }

    public function users(Request $request): JsonResponse
    {
        $items = DB::table('users')->orderByDesc('created_at')->get()
            ->map(fn (object $user) => $this->userPayload($user))
            ->all();

        return $this->pageItems($items, $request);
    }

    public function updateUser(Request $request, string $id): JsonResponse
    {
        $data = $request->validate(['active' => ['required', 'boolean']]);
        $user = DB::table('users')->where('id', $id)->first();
        abort_if(! $user, 404, 'User not found.');
        abort_if($request->user()->id === $id && ! $data['active'], 422, 'You cannot deactivate your own account.');

        DB::table('users')->where('id', $id)->update([
            'active' => $data['active'],
            'updated_at' => now(),
        ]);

        if (! $data['active']) {
            DB::table('personal_access_tokens')->where('tokenable_type', User::class)
                ->where('tokenable_id', $id)->delete();
        }

        return $this->success($this->userPayload(DB::table('users')->where('id', $id)->first()), 'User status updated.');
    }

    public function reviews(Request $request): JsonResponse
    {
        $items = DB::table('reviews as r')
            ->join('users as u', 'u.id', '=', 'r.user_id')
            ->orderByDesc('r.created_at')
            ->select('r.*', 'u.name as user_name')
            ->get()
            ->map(fn (object $review) => $this->reviewPayload($review))
            ->all();

        return $this->pageItems($items, $request);
    }

    public function updateReview(Request $request, string $id): JsonResponse
    {
        $data = $request->validate(['status' => ['required', 'in:published,pending,flagged,removed']]);
        $review = DB::table('reviews')->where('id', $id)->first();
        abort_if(! $review, 404, 'Review not found.');

        DB::transaction(function () use ($id, $data, $review): void {
            DB::table('reviews')->where('id', $id)->update([
                'status' => $data['status'],
                'updated_at' => now(),
            ]);
            $this->refreshLibraryRating((string) $review->library_id);
        });

        $updated = DB::table('reviews as r')
            ->join('users as u', 'u.id', '=', 'r.user_id')
            ->where('r.id', $id)
            ->select('r.*', 'u.name as user_name')
            ->first();

        return $this->success($this->reviewPayload($updated), 'Review status updated.');
    }

    public function bookings(Request $request): JsonResponse
    {
        $items = DB::table('bookings')->orderByDesc('created_at')->get()
            ->map(fn (object $booking) => $this->bookingPayload($booking))
            ->all();

        return $this->pageItems($items, $request);
    }

    public function payments(Request $request): JsonResponse
    {
        $items = DB::table('payments')->orderByDesc('created_at')->get()
            ->map(fn (object $payment) => $this->paymentPayload($payment))
            ->all();

        return $this->pageItems($items, $request);
    }

    public function reports(): JsonResponse
    {
        return $this->success([
            'libraryCount' => DB::table('libraries')->count(),
            'pendingLibraries' => DB::table('libraries')->where('is_verified', false)->whereNull('rejection_reason')->count(),
            'userCount' => DB::table('users')->count(),
            'bookingCount' => DB::table('bookings')->count(),
            'paymentCount' => DB::table('payments')->count(),
            'grossRevenue' => (float) DB::table('payments')->where('status', 'success')->sum('amount'),
        ]);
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
    private function userPayload(object $user): array
    {
        return [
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
            'active' => (bool) $user->active,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function reviewPayload(object $review): array
    {
        return [
            'id' => (string) $review->id,
            'libraryId' => (string) $review->library_id,
            'userId' => (string) $review->user_id,
            'userName' => $review->user_name,
            'rating' => (int) $review->rating,
            'title' => $review->title,
            'comment' => $review->comment,
            'createdAt' => $review->created_at,
            'helpfulCount' => (int) $review->helpful_count,
            'status' => $review->status,
            'ownerReply' => $review->owner_reply === null ? null : [
                'message' => $review->owner_reply,
                'createdAt' => $review->owner_replied_at,
            ],
        ];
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
            'price' => json_decode($booking->price, true),
            'paymentId' => $booking->payment_id,
            'createdAt' => $booking->created_at,
        ];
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
            'createdAt' => $payment->created_at,
        ];
    }

    private function refreshLibraryRating(string $libraryId): void
    {
        $summary = DB::table('reviews')->where('library_id', $libraryId)->where('status', 'published')
            ->selectRaw('COUNT(*) as total, COALESCE(AVG(rating), 0) as average')->first();
        DB::table('libraries')->where('id', $libraryId)->update([
            'review_count' => (int) $summary->total,
            'rating' => round((float) $summary->average, 2),
            'updated_at' => now(),
        ]);
    }
}
