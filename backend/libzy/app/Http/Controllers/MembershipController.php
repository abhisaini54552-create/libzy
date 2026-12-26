<?php

namespace App\Http\Controllers;

use App\Models\Library;
use App\Models\Membership;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Str;

class MembershipController extends ApiController
{
    public function index(Request $request): JsonResponse
    {
        return $this->success(DB::table('memberships as m')
            ->join('libraries as l', 'l.id', '=', 'm.library_id')
            ->join('membership_plans as p', 'p.id', '=', 'm.plan_id')
            ->where('m.user_id', $request->user()->id)
            ->orderByDesc('m.start_date')
            ->select('m.*', 'l.name as library_name', 'l.slug as library_slug', 'l.area as library_area', 'p.name as plan_name')
            ->get()
            ->map(fn (object $membership) => $this->membershipPayload($membership)));
    }

    public function update(Request $request, string $id): JsonResponse
    {
        $data = $request->validate(['auto_renew' => ['required', 'boolean']]);
        $membership = Membership::query()->find($id);
        abort_if(! $membership, 404, 'Membership not found.');
        Gate::authorize('update', $membership);
        abort_if($membership->status !== 'active', 422, 'Only active memberships can be renewed automatically.');
        abort_if($data['auto_renew'], 422, 'Automatic renewal is unavailable until recurring payment authorization is supported.');

        DB::table('memberships')->where('id', $id)->update([
            'auto_renew' => false,
            'updated_at' => now(),
        ]);

        return $this->success($this->membershipById($id), 'Membership updated.');
    }

    public function plans(Request $request): JsonResponse
    {
        $data = $request->validate(['library_id' => ['required', 'string', 'exists:libraries,id']]);
        $plans = DB::table('membership_plans')->where('library_id', $data['library_id'])
            ->orderBy('duration_days')->orderBy('price')->get();

        return $this->success($plans->map(fn (object $plan) => $this->planPayload($plan)));
    }

    public function createPlan(Request $request): JsonResponse
    {
        $data = $this->validatePlan($request);
        $this->assertOwner($request, $data['libraryId']);
        $id = (string) Str::uuid();
        $this->savePlan($id, $data);

        return $this->success($this->planById($id), 'Plan created.');
    }

    public function updatePlan(Request $request, string $id): JsonResponse
    {
        $plan = DB::table('membership_plans')->where('id', $id)->first();
        abort_if(! $plan, 404, 'Membership plan not found.');
        $this->assertOwner($request, $plan->library_id);
        $data = $this->validatePlan($request, (string) $plan->library_id);
        $this->savePlan($id, $data);

        return $this->success($this->planById($id), 'Plan updated.');
    }

    public function deletePlan(Request $request, string $id): JsonResponse
    {
        $plan = DB::table('membership_plans')->where('id', $id)->first();
        abort_if(! $plan, 404, 'Membership plan not found.');
        $this->assertOwner($request, $plan->library_id);
        abort_if(DB::table('bookings')->where('plan_id', $id)->exists(), 409, 'Plans used by bookings cannot be deleted.');
        DB::table('membership_plans')->where('id', $id)->delete();

        return $this->success(null, 'Plan deleted.');
    }

    /**
     * @return array<string, mixed>
     */
    private function validatePlan(Request $request, ?string $libraryId = null): array
    {
        $data = $request->validate([
            'libraryId' => [$libraryId ? 'sometimes' : 'required', 'string', 'exists:libraries,id'],
            'name' => ['required', 'string', 'max:255'],
            'duration' => ['required', 'in:daily,weekly,monthly,quarterly,yearly'],
            'durationDays' => ['required', 'integer', 'min:1', 'max:3660'],
            'price' => ['required', 'numeric', 'min:0', 'max:10000000'],
            'originalPrice' => ['nullable', 'numeric', 'min:0', 'max:10000000'],
            'seatType' => ['required', 'in:standard,reserved'],
            'features' => ['required', 'array'],
            'features.*' => ['string', 'max:255'],
            'popular' => ['required', 'boolean'],
        ]);
        $data['libraryId'] ??= $libraryId;

        return $data;
    }

    /**
     * @param  array<string, mixed>  $data
     */
    private function savePlan(string $id, array $data): void
    {
        DB::transaction(function () use ($id, $data): void {
            $library = DB::table('libraries')->where('id', $data['libraryId'])->lockForUpdate()->first();
            abort_if(! $library, 404, 'Library not found.');

            if ($data['popular']) {
                DB::table('membership_plans')
                    ->where('library_id', $data['libraryId'])
                    ->where('id', '!=', $id)
                    ->update(['popular' => false, 'updated_at' => now()]);
            }

            DB::table('membership_plans')->updateOrInsert(
                ['id' => $id],
                [
                    'library_id' => $data['libraryId'],
                    'name' => $data['name'],
                    'duration' => $data['duration'],
                    'duration_days' => $data['durationDays'],
                    'price' => $data['price'],
                    'original_price' => $data['originalPrice'] ?? null,
                    'seat_type' => $data['seatType'],
                    'features' => json_encode($data['features'], JSON_THROW_ON_ERROR),
                    'popular' => $data['popular'],
                    'created_at' => now(),
                    'updated_at' => now(),
                ],
            );
        });
    }

    private function assertOwner(Request $request, string $libraryId): void
    {
        $library = Library::query()->find($libraryId);
        abort_if(! $library, 404, 'Library not found.');
        Gate::authorize('manage', $library);
    }

    /**
     * @return array<string, mixed>
     */
    private function planPayload(object $plan): array
    {
        return [
            'id' => (string) $plan->id,
            'libraryId' => (string) $plan->library_id,
            'name' => $plan->name,
            'duration' => $plan->duration,
            'durationDays' => (int) $plan->duration_days,
            'price' => (float) $plan->price,
            'originalPrice' => $plan->original_price === null ? null : (float) $plan->original_price,
            'seatType' => $plan->seat_type,
            'features' => json_decode($plan->features ?? '[]', true) ?: [],
            'popular' => (bool) $plan->popular,
        ];
    }

    private function planById(string $id): array
    {
        return $this->planPayload(DB::table('membership_plans')->where('id', $id)->firstOrFail());
    }

    private function membershipById(string $id): array
    {
        $membership = DB::table('memberships as m')
            ->join('libraries as l', 'l.id', '=', 'm.library_id')
            ->join('membership_plans as p', 'p.id', '=', 'm.plan_id')
            ->where('m.id', $id)
            ->select('m.*', 'l.name as library_name', 'l.slug as library_slug', 'l.area as library_area', 'p.name as plan_name')
            ->firstOrFail();

        return $this->membershipPayload($membership);
    }

    /**
     * @return array<string, mixed>
     */
    private function membershipPayload(object $membership): array
    {
        return [
            'id' => (string) $membership->id,
            'userId' => (string) $membership->user_id,
            'bookingId' => (string) $membership->booking_id,
            'libraryId' => (string) $membership->library_id,
            'libraryName' => $membership->library_name,
            'librarySlug' => $membership->library_slug,
            'libraryArea' => $membership->library_area,
            'planId' => (string) $membership->plan_id,
            'planName' => $membership->plan_name,
            'duration' => $membership->duration,
            'seatType' => $membership->seat_type,
            'seatLabel' => $membership->seat_label,
            'slot' => $membership->slot,
            'startDate' => $membership->start_date,
            'endDate' => $membership->end_date,
            'status' => $membership->status,
            'autoRenew' => false,
            'amountPaid' => (float) $membership->amount_paid,
        ];
    }
}
