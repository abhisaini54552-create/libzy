<?php

namespace App\Http\Controllers;

use App\Models\Library;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

class SeatController extends ApiController
{
    public function available(Request $request): JsonResponse
    {
        $data = $request->validate([
            'library_id' => ['required', 'string', 'exists:libraries,id'],
            'date' => ['required', 'date_format:Y-m-d'],
            'slot' => ['required', 'in:full-day,morning,afternoon,evening'],
        ]);
        $library = DB::table('libraries')->where('id', $data['library_id'])->first();
        $seats = DB::table('seats')->where('library_id', $library->id)->orderBy('seat_row')->orderBy('number')->get();
        $bookedIds = DB::table('bookings')
            ->where('library_id', $library->id)
            ->whereIn('status', ['pending_payment', 'confirmed'])
            ->whereDate('start_date', '<=', $data['date'])
            ->whereDate('end_date', '>=', $data['date'])
            ->get()
            ->filter(fn (object $booking) => $this->slotsOverlap($booking->slot, $data['slot']))
            ->pluck('seat_id')
            ->all();

        return $this->success([
            'libraryId' => (string) $library->id,
            'date' => $data['date'],
            'slot' => $data['slot'],
            'seatsPerRow' => 10,
            'seats' => $seats->map(fn (object $seat) => $this->seatPayload($seat, in_array($seat->id, $bookedIds, true)))->all(),
        ]);
    }

    public function layout(Request $request): JsonResponse
    {
        $data = $request->validate(['library_id' => ['required', 'string', 'exists:libraries,id']]);
        $this->authorizeLayout($request, $data['library_id']);
        $seats = DB::table('seats')->where('library_id', $data['library_id'])->orderBy('seat_row')->orderBy('number')->get();

        return $this->success($seats->map(fn (object $seat) => $this->seatPayload($seat))->all());
    }

    public function status(Request $request): JsonResponse
    {
        $data = $request->validate(['library_id' => ['required', 'string', 'exists:libraries,id']]);
        $this->authorizeLayout($request, $data['library_id']);

        return $this->success([
            'custom' => (bool) DB::table('libraries')->where('id', $data['library_id'])->value('has_custom_seat_layout'),
        ]);
    }

    public function updateLayout(Request $request): JsonResponse
    {
        $data = $request->validate([
            'library_id' => ['required', 'string', 'exists:libraries,id'],
            'seats' => ['required', 'array', 'min:1', 'max:1000'],
            'seats.*.id' => ['required', 'string', 'max:96'],
            'seats.*.label' => ['required', 'string', 'max:20'],
            'seats.*.row' => ['required', 'string', 'max:10'],
            'seats.*.number' => ['required', 'integer', 'min:1'],
            'seats.*.category' => ['required', 'in:standard,premium,cabin'],
            'seats.*.status' => ['required', 'in:available,occupied,blocked'],
            'seats.*.features' => ['present', 'array'],
            'seats.*.features.*' => ['string', 'max:100'],
        ]);
        $libraryId = $data['library_id'];
        $library = Library::query()->findOrFail($libraryId);
        if ($request->user()->role !== 'admin') {
            Gate::authorize('manage', $library);
        }

        $seats = collect($data['seats']);
        abort_if($seats->pluck('id')->unique()->count() !== $seats->count(), 422, 'Seat IDs must be unique.');
        abort_if($seats->pluck('label')->unique()->count() !== $seats->count(), 422, 'Seat labels must be unique.');

        $existingBooked = DB::table('bookings')
            ->where('library_id', $libraryId)
            ->pluck('seat_id')
            ->unique();
        $submittedIds = $seats->pluck('id');
        abort_if($existingBooked->diff($submittedIds)->isNotEmpty(), 422, 'A seat with booking history cannot be removed.');

        DB::transaction(function () use ($libraryId, $seats): void {
            $timestamp = now();
            $rows = $seats->map(function (array $seat) use ($libraryId, $timestamp): array {
                abort_if($seat['id'] !== $libraryId.'-'.$seat['label'], 422, 'Seat ID must match its library and label.');

                return [
                    'id' => $seat['id'],
                    'library_id' => $libraryId,
                    'label' => $seat['label'],
                    'seat_row' => $seat['row'],
                    'number' => $seat['number'],
                    'category' => $seat['category'],
                    'status' => $seat['status'],
                    'features' => json_encode($seat['features'], JSON_THROW_ON_ERROR),
                    'created_at' => $timestamp,
                    'updated_at' => $timestamp,
                ];
            })->all();

            DB::table('seats')->upsert($rows, ['id'], [
                'label', 'seat_row', 'number', 'category', 'status', 'features', 'updated_at',
            ]);
            DB::table('seats')
                ->where('library_id', $libraryId)
                ->whereNotIn('id', $seats->pluck('id'))
                ->delete();
            DB::table('libraries')->where('id', $libraryId)->update([
                'total_seats' => $seats->count(),
                'available_seats' => $seats->where('status', 'available')->count(),
                'has_custom_seat_layout' => true,
                'updated_at' => $timestamp,
            ]);
        });

        $saved = DB::table('seats')->where('library_id', $libraryId)->orderBy('seat_row')->orderBy('number')->get();

        return $this->success($saved->map(fn (object $seat) => $this->seatPayload($seat))->all(), 'Seat layout saved.');
    }

    /**
     * @return array<string, mixed>
     */
    private function seatPayload(object $seat, bool $occupiedByBooking = false): array
    {
        return [
            'id' => (string) $seat->id,
            'libraryId' => (string) $seat->library_id,
            'label' => $seat->label,
            'row' => $seat->seat_row ?? '',
            'number' => (int) ($seat->number ?? 0),
            'category' => $seat->category,
            'status' => $seat->status === 'blocked' ? 'blocked' : ($occupiedByBooking ? 'occupied' : $seat->status),
            'features' => json_decode($seat->features ?? '[]', true) ?: [],
        ];
    }

    private function slotsOverlap(string $stored, string $requested): bool
    {
        return $stored === 'full-day' || $requested === 'full-day' || $stored === $requested;
    }

    private function authorizeLayout(Request $request, string $libraryId): void
    {
        if ($request->user()->role !== 'admin') {
            Gate::authorize('manage', Library::query()->findOrFail($libraryId));
        }
    }
}
