<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class LibraryController extends ApiController
{
    public function index(Request $request): JsonResponse
    {
        $libraries = DB::table('libraries')->where('is_verified', true)->get();
        $items = $libraries->map(fn (object $library) => $this->libraryPayload($library))->all();
        $query = trim((string) $request->query('q', ''));
        $city = trim((string) $request->query('city', ''));
        $area = trim((string) $request->query('area', ''));
        $ids = $this->csv($request->query('ids'));
        $excluded = $this->csv($request->query('exclude'));
        $maxPrice = $request->query('max_price');
        $minRating = (float) $request->query('min_rating', 0);
        $ac = $request->query('ac');
        $wifi = filter_var($request->query('wifi', false), FILTER_VALIDATE_BOOLEAN);
        $available = filter_var($request->query('available_only', false), FILTER_VALIDATE_BOOLEAN);
        $featured = filter_var($request->query('featured', false), FILTER_VALIDATE_BOOLEAN);
        $hours = $request->query('hours');
        $lat = is_numeric($request->query('lat')) ? (float) $request->query('lat') : null;
        $lng = is_numeric($request->query('lng')) ? (float) $request->query('lng') : null;
        $openNowIds = [];
        if ($hours === 'open-now') {
            $openNowIds = DB::table('opening_hours')
                ->where('day', strtolower(now()->format('D')))
                ->where('is_closed', false)
                ->where('opens_at', '<=', now()->format('H:i:s'))
                ->where('closes_at', '>=', now()->format('H:i:s'))
                ->pluck('library_id')
                ->all();
        }

        $items = array_values(array_filter($items, function (array $library) use (
            $query, $city, $area, $ids, $excluded, $maxPrice, $minRating, $ac,
            $wifi, $available, $featured, $hours, $openNowIds
        ): bool {
            $facilities = $library['facilities'];
            $haystack = mb_strtolower($library['name'].' '.$library['description'].' '.$library['address']['area']);

            return ($query === '' || str_contains($haystack, mb_strtolower($query)))
                && ($city === '' || strcasecmp($library['address']['city'], $city) === 0)
                && ($area === '' || strcasecmp($library['address']['area'], $area) === 0)
                && ($ids === [] || in_array($library['id'], $ids, true))
                && ! in_array($library['id'], $excluded, true)
                && (! is_numeric($maxPrice) || $library['pricePerMonth'] <= (float) $maxPrice)
                && $library['rating'] >= $minRating
                && (! $featured || $library['isFeatured'])
                && ($ac !== 'ac' || in_array('ac', $facilities, true))
                && ($ac !== 'non-ac' || ! in_array('ac', $facilities, true))
                && (! $wifi || in_array('wifi', $facilities, true))
                && (! $available || $library['availableSeats'] > 0)
                && ($hours !== '24x7' || $library['isOpen24x7'])
                && ($hours !== 'open-now' || in_array($library['id'], $openNowIds, true));
        }));

        if ($lat !== null && $lng !== null) {
            foreach ($items as &$library) {
                $library['distanceKm'] = $this->distance(
                    $lat,
                    $lng,
                    $library['location']['lat'],
                    $library['location']['lng'],
                );
            }
            unset($library);
        }

        $sort = $request->query('sort', 'relevance');
        usort($items, match ($sort) {
            'price_asc' => fn (array $a, array $b) => $a['pricePerMonth'] <=> $b['pricePerMonth'],
            'price_desc' => fn (array $a, array $b) => $b['pricePerMonth'] <=> $a['pricePerMonth'],
            'rating' => fn (array $a, array $b) => $b['rating'] <=> $a['rating'],
            'distance' => fn (array $a, array $b) => ($a['distanceKm'] ?? PHP_FLOAT_MAX) <=> ($b['distanceKm'] ?? PHP_FLOAT_MAX),
            default => fn (array $a, array $b) => [$b['isFeatured'], $b['rating']] <=> [$a['isFeatured'], $a['rating']],
        });

        $page = max(1, (int) $request->query('page', 1));
        $perPage = min(100, max(1, (int) $request->query('per_page', 15)));
        $total = count($items);

        return response()->json([
            'data' => array_slice($items, ($page - 1) * $perPage, $perPage),
            'meta' => [
                'currentPage' => $page,
                'perPage' => $perPage,
                'total' => $total,
                'lastPage' => max(1, (int) ceil($total / $perPage)),
            ],
        ]);
    }

    public function areas(): JsonResponse
    {
        $libraries = DB::table('libraries')
            ->where('is_verified', true)
            ->orderBy('city')
            ->orderBy('area')
            ->get();
        $areas = [];

        foreach ($libraries as $library) {
            $key = mb_strtolower($library->city.'|'.$library->area);
            if (! isset($areas[$key])) {
                $areas[$key] = [
                    'area' => $library->area,
                    'city' => $library->city,
                    'libraryCount' => 0,
                    'startingPrice' => (float) $library->price_per_month,
                    'coverImage' => $library->cover_image,
                ];
            }
            $areas[$key]['libraryCount']++;
            $areas[$key]['startingPrice'] = min($areas[$key]['startingPrice'], (float) $library->price_per_month);
        }

        return $this->success(array_values($areas));
    }

    public function showById(string $id): JsonResponse
    {
        $library = DB::table('libraries')->where('id', $id)->where('is_verified', true)->first();
        abort_if(! $library, 404, 'Library not found.');

        return $this->success($this->libraryPayload($library));
    }

    public function showBySlug(string $slug): JsonResponse
    {
        $library = DB::table('libraries')->where('slug', $slug)->where('is_verified', true)->first();
        abort_if(! $library, 404, 'Library not found.');

        return $this->success($this->libraryPayload($library));
    }

    /**
     * @return array<string, mixed>
     */
    public function libraryPayload(object $library): array
    {
        $images = DB::table('library_images')->where('library_id', $library->id)->orderBy('position')->pluck('url')->all();
        $facilities = DB::table('facilities')->where('library_id', $library->id)->orderBy('name')->pluck('name')->all();
        $dayOrder = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
        $openingHours = DB::table('opening_hours')->where('library_id', $library->id)->get()
            ->sortBy(fn (object $hours) => array_search($hours->day, $dayOrder, true))->values()
            ->map(fn (object $hours) => [
                'day' => $hours->day,
                'open' => $hours->opens_at ? substr($hours->opens_at, 0, 5) : '',
                'close' => $hours->closes_at ? substr($hours->closes_at, 0, 5) : '',
                'closed' => (bool) $hours->is_closed,
            ])->all();

        return [
            'id' => (string) $library->id,
            'slug' => $library->slug,
            'name' => $library->name,
            'ownerId' => (string) $library->owner_id,
            'description' => $library->description,
            'address' => [
                'line1' => $library->address_line1,
                'area' => $library->area,
                'city' => $library->city,
                'state' => $library->state,
                'pincode' => $library->pincode,
            ],
            'location' => ['lat' => (float) $library->latitude, 'lng' => (float) $library->longitude],
            'coverImage' => $library->cover_image,
            'images' => $images,
            'rating' => (float) $library->rating,
            'reviewCount' => (int) $library->review_count,
            'pricePerDay' => (float) $library->price_per_day,
            'pricePerMonth' => (float) $library->price_per_month,
            'totalSeats' => (int) $library->total_seats,
            'availableSeats' => (int) $library->available_seats,
            'facilities' => $facilities,
            'openingHours' => $openingHours,
            'isOpen24x7' => (bool) $library->is_open_24x7,
            'isVerified' => (bool) $library->is_verified,
            'verificationStatus' => $library->is_verified
                ? 'approved'
                : ($library->rejection_reason !== null ? 'rejected' : 'pending'),
            'rejectionReason' => $library->rejection_reason,
            'isFeatured' => (bool) $library->is_featured,
            'phone' => $library->phone ?? '',
            'email' => $library->email ?? '',
            'tags' => json_decode($library->tags ?? '[]', true) ?: [],
        ];
    }

    /**
     * @return list<string>
     */
    private function csv(mixed $value): array
    {
        if (! is_string($value) || trim($value) === '') {
            return [];
        }

        return array_values(array_filter(array_map('trim', explode(',', $value))));
    }

    private function distance(float $lat1, float $lng1, float $lat2, float $lng2): float
    {
        $earthRadius = 6371;
        $latDelta = deg2rad($lat2 - $lat1);
        $lngDelta = deg2rad($lng2 - $lng1);
        $a = sin($latDelta / 2) ** 2 + cos(deg2rad($lat1)) * cos(deg2rad($lat2)) * sin($lngDelta / 2) ** 2;

        return round($earthRadius * 2 * atan2(sqrt($a), sqrt(1 - $a)), 2);
    }
}
