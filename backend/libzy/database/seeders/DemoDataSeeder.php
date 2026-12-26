<?php

namespace Database\Seeders;

use Carbon\Carbon;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use JsonException;
use RuntimeException;

class DemoDataSeeder extends Seeder
{
    private array $passwordHashes = [];

    private ?string $placeholderPassword = null;

    /**
     * @throws JsonException
     */
    public function run(): void
    {
        DB::transaction(fn () => $this->seedFixtures());
    }

    /**
     * @throws JsonException
     */
    private function seedFixtures(): void
    {
        $users = $this->fixture('users');
        $libraries = $this->fixture('libraries');
        $plans = $this->fixture('membership-plans');
        $bookings = $this->fixture('bookings');
        $payments = $this->fixture('payments');
        $memberships = $this->fixture('memberships');
        $reviews = $this->fixture('reviews');
        $progress = $this->fixture('study-progress');

        $usersById = [];
        foreach ($users as $user) {
            $usersById[$user['id']] = $this->userRow($user);
        }

        foreach ($libraries as $library) {
            $ownerId = $library['ownerId'];
            if (! isset($usersById[$ownerId])) {
                $usersById[$ownerId] = $this->placeholderUser(
                    $ownerId,
                    $library['name'].' owner',
                    $library['address']['city'],
                    'owner',
                );
            }
        }

        foreach ($reviews as $review) {
            $reviewerId = $review['userId'];
            if (! isset($usersById[$reviewerId])) {
                $usersById[$reviewerId] = $this->placeholderUser(
                    $reviewerId,
                    $review['userName'],
                    'Indore',
                    'student',
                );
            }
        }

        $this->upsert('users', array_values($usersById));

        $libraryRows = [];
        $imageRows = [];
        $facilityRows = [];
        $openingHourRows = [];
        foreach ($libraries as $library) {
            $address = $library['address'];
            $location = $library['location'];
            $libraryRows[] = [
                'id' => $library['id'],
                'owner_id' => $library['ownerId'],
                'slug' => $library['slug'],
                'name' => $library['name'],
                'description' => $library['description'],
                'address_line1' => $address['line1'],
                'area' => $address['area'],
                'city' => $address['city'],
                'state' => $address['state'],
                'pincode' => $address['pincode'],
                'latitude' => $location['lat'],
                'longitude' => $location['lng'],
                'cover_image' => $library['coverImage'],
                'rating' => $library['rating'],
                'review_count' => $library['reviewCount'],
                'price_per_day' => $library['pricePerDay'],
                'price_per_month' => $library['pricePerMonth'],
                'total_seats' => $library['totalSeats'],
                'available_seats' => $library['availableSeats'],
                'is_open_24x7' => $library['isOpen24x7'],
                'is_verified' => $library['isVerified'],
                'is_featured' => $library['isFeatured'],
                'phone' => $library['phone'],
                'email' => $library['email'],
                'tags' => $this->json($library['tags']),
                ...$this->timestamps(),
            ];

            foreach ($library['images'] as $position => $url) {
                $imageRows[] = [
                    'id' => $library['id'].'-image-'.$position,
                    'library_id' => $library['id'],
                    'url' => $url,
                    'position' => $position,
                    ...$this->timestamps(),
                ];
            }

            foreach ($library['facilities'] as $facility) {
                $facilityRows[] = [
                    'id' => $library['id'].'-facility-'.Str::slug($facility),
                    'library_id' => $library['id'],
                    'name' => $facility,
                    ...$this->timestamps(),
                ];
            }

            foreach ($library['openingHours'] as $hours) {
                $openingHourRows[] = [
                    'id' => $library['id'].'-hours-'.$hours['day'],
                    'library_id' => $library['id'],
                    'day' => $hours['day'],
                    'opens_at' => $hours['open'],
                    'closes_at' => $hours['close'],
                    'is_closed' => $hours['closed'],
                    ...$this->timestamps(),
                ];
            }
        }

        $this->upsert('libraries', $libraryRows);
        $this->upsert('library_images', $imageRows);
        $this->upsert('facilities', $facilityRows);
        $this->upsert('opening_hours', $openingHourRows);

        $this->upsert('membership_plans', array_map(fn (array $plan) => [
            'id' => $plan['id'],
            'library_id' => $plan['libraryId'],
            'name' => $plan['name'],
            'duration' => $plan['duration'],
            'duration_days' => $plan['durationDays'],
            'price' => $plan['price'],
            'original_price' => $plan['originalPrice'] ?? null,
            'seat_type' => $plan['seatType'],
            'features' => $this->json($plan['features']),
            'popular' => $plan['popular'],
            ...$this->timestamps(),
        ], $plans));

        $this->upsert('seats', $this->seatRows($libraries, $bookings));

        $this->upsert('bookings', array_map(fn (array $booking) => [
            'id' => $booking['id'],
            'code' => $booking['code'],
            'user_id' => $booking['userId'],
            'library_id' => $booking['libraryId'],
            'library_name' => $booking['libraryName'],
            'library_slug' => $booking['librarySlug'],
            'library_area' => $booking['libraryArea'],
            'plan_id' => $booking['planId'],
            'plan_name' => $booking['planName'],
            'plan_duration' => $booking['planDuration'],
            'seat_id' => $booking['seatId'],
            'seat_label' => $booking['seatLabel'],
            'seat_category' => $booking['seatCategory'],
            'slot' => $booking['slot'],
            'start_date' => $this->date($booking['startDate']),
            'end_date' => $this->date($booking['endDate']),
            'status' => $booking['status'],
            'price' => $this->json($booking['price']),
            'payment_id' => $booking['paymentId'],
            ...$this->timestamps($this->dateTime($booking['createdAt'])),
        ], $bookings));

        $this->upsert('payments', array_map(fn (array $payment) => [
            'id' => $payment['id'],
            'user_id' => $payment['userId'],
            'booking_id' => $payment['bookingId'],
            'description' => $payment['description'],
            'amount' => $payment['amount'],
            'currency' => $payment['currency'],
            'method' => $payment['method'],
            'method_label' => $payment['methodLabel'],
            'status' => $payment['status'],
            'gateway_ref' => $payment['gatewayRef'],
            'invoice_number' => $payment['invoiceNumber'] ?? null,
            'failure_reason' => $payment['failureReason'] ?? null,
            ...$this->timestamps($this->dateTime($payment['createdAt'])),
        ], $payments));

        $this->upsert('memberships', array_map(fn (array $membership) => [
            'id' => $membership['id'],
            'user_id' => $membership['userId'],
            'booking_id' => $membership['bookingId'],
            'library_id' => $membership['libraryId'],
            'plan_id' => $membership['planId'],
            'duration' => $membership['duration'],
            'seat_type' => $membership['seatType'],
            'seat_label' => $membership['seatLabel'],
            'slot' => $membership['slot'],
            'start_date' => $this->date($membership['startDate']),
            'end_date' => $this->date($membership['endDate']),
            'status' => $membership['status'],
            'auto_renew' => $membership['autoRenew'],
            'amount_paid' => $membership['amountPaid'],
            ...$this->timestamps(),
        ], $memberships));

        $this->upsert('reviews', array_map(function (array $review): array {
            $ownerReply = $review['ownerReply'] ?? null;

            return [
                'id' => $review['id'],
                'library_id' => $review['libraryId'],
                'user_id' => $review['userId'],
                'rating' => $review['rating'],
                'title' => $review['title'],
                'comment' => $review['comment'],
                'status' => $review['status'],
                'helpful_count' => $review['helpfulCount'],
                'owner_reply' => $ownerReply['message'] ?? null,
                'owner_replied_at' => isset($ownerReply['createdAt'])
                    ? $this->dateTime($ownerReply['createdAt'])
                    : null,
                ...$this->timestamps($this->dateTime($review['createdAt'])),
            ];
        }, $reviews));

        $this->upsert('testimonials', array_map(fn (array $testimonial) => [
            'id' => $testimonial['id'],
            'name' => $testimonial['name'],
            'role' => $testimonial['role'],
            'city' => $testimonial['city'],
            'rating' => $testimonial['rating'],
            'quote' => $testimonial['quote'],
            ...$this->timestamps(),
        ], $this->fixture('testimonials')));

        $this->upsert('notifications', array_map(fn (array $notification) => [
            'id' => $notification['id'],
            'user_id' => $notification['userId'],
            'type' => $notification['type'],
            'title' => $notification['title'],
            'message' => $notification['message'],
            'link' => $notification['link'],
            'is_read' => $notification['read'],
            ...$this->timestamps($this->dateTime($notification['createdAt'])),
        ], $this->fixture('notifications')));

        $weeklyGoals = [];
        $progressRows = [];
        foreach ($progress as $userProgress) {
            $weeklyGoals[$userProgress['userId']] = $userProgress['weeklyGoalHours'];
            foreach ($userProgress['sessions'] as $session) {
                $date = $this->date($session['date']);
                $progressRows[] = [
                    'id' => 'study-'.substr(hash('sha256', $userProgress['userId'].'|'.$date), 0, 40),
                    'user_id' => $userProgress['userId'],
                    'date' => $date,
                    'hours' => $session['hours'],
                    ...$this->timestamps(),
                ];
            }
        }

        $this->upsert('study_plans', array_map(fn (array $plan) => [
            'id' => $plan['id'],
            'user_id' => $plan['userId'],
            'weekly_goal_hours' => $weeklyGoals[$plan['userId']] ?? null,
            'subjects' => $this->json($plan['subjects']),
            'goals' => $this->json($plan['goals']),
            'settings' => $this->json($plan['settings']),
            'weeks' => $this->json($plan['weeks']),
            ...$this->timestamps(),
        ], $this->fixture('study-plans')));

        $this->upsert('study_progress', $progressRows);
    }

    /**
     * @return array<int, array<string, mixed>>
     *
     * @throws JsonException
     */
    private function fixture(string $name): array
    {
        $path = dirname(base_path(), 2).DIRECTORY_SEPARATOR.'src'.DIRECTORY_SEPARATOR
            .'assets'.DIRECTORY_SEPARATOR.'mock-data'.DIRECTORY_SEPARATOR.$name.'.json';

        if (! is_file($path)) {
            throw new RuntimeException("Demo fixture [{$name}.json] was not found at [{$path}].");
        }

        $data = json_decode(file_get_contents($path), true, flags: JSON_THROW_ON_ERROR);

        if (! is_array($data)) {
            throw new RuntimeException("Demo fixture [{$name}.json] must contain a JSON array.");
        }

        return $data;
    }

    /**
     * @param  array<string, mixed>  $user
     * @return array<string, mixed>
     */
    private function userRow(array $user): array
    {
        return [
            'id' => $user['id'],
            'name' => $user['name'],
            'email' => $user['email'],
            'email_verified_at' => null,
            'phone' => $user['phone'],
            'city' => $user['city'],
            'role' => $user['role'],
            'avatar' => null,
            'preferences' => isset($user['preferences']) ? $this->json($user['preferences']) : null,
            'password' => $this->hashedPassword($user['password']),
            'remember_token' => null,
            ...$this->timestamps($this->dateTime($user['createdAt'] ?? null)),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function placeholderUser(string $id, string $name, string $city, string $role): array
    {
        return [
            'id' => $id,
            'name' => $name,
            'email' => $id.'@demo.invalid',
            'email_verified_at' => null,
            'phone' => null,
            'city' => $city,
            'role' => $role,
            'avatar' => null,
            'preferences' => null,
            'password' => $this->placeholderPassword ??= Hash::make(Str::random(48)),
            'remember_token' => null,
            ...$this->timestamps(),
        ];
    }

    /**
     * @param  array<int, array<string, mixed>>  $libraries
     * @param  array<int, array<string, mixed>>  $bookings
     * @return array<int, array<string, mixed>>
     */
    private function seatRows(array $libraries, array $bookings): array
    {
        $rows = [];

        foreach ($libraries as $library) {
            $seats = [];
            foreach ($bookings as $booking) {
                if ($booking['libraryId'] !== $library['id']) {
                    continue;
                }

                $label = $booking['seatLabel'];
                $seats[$label] = [
                    'id' => $booking['seatId'],
                    'library_id' => $library['id'],
                    'label' => $label,
                    'category' => $booking['seatCategory'],
                ];
            }

            $candidate = 1;
            while (count($seats) < $library['totalSeats']) {
                $label = chr(65 + intdiv($candidate - 1, 10)).((($candidate - 1) % 10) + 1);
                if (! isset($seats[$label])) {
                    $seats[$label] = [
                        'id' => $library['id'].'-'.$label,
                        'library_id' => $library['id'],
                        'label' => $label,
                        'category' => 'standard',
                    ];
                }
                $candidate++;
            }

            foreach ($seats as $seat) {
                preg_match('/^([A-Z]+)[-_ ]?(\\d+)$/i', $seat['label'], $match);
                $rows[] = [
                    ...$seat,
                    'seat_row' => $match[1] ?? null,
                    'number' => isset($match[2]) ? (int) $match[2] : null,
                    'status' => 'available',
                    'features' => $this->json([]),
                    ...$this->timestamps(),
                ];
            }
        }

        return $rows;
    }

    /**
     * @param  array<int, array<string, mixed>>  $rows
     */
    private function upsert(string $table, array $rows): void
    {
        foreach (array_chunk($rows, 500) as $chunk) {
            $columns = array_values(array_diff(array_keys($chunk[0]), ['id']));
            DB::table($table)->upsert($chunk, ['id'], $columns);
        }
    }

    /**
     * @throws JsonException
     */
    private function json(mixed $value): string
    {
        return json_encode($value, JSON_THROW_ON_ERROR);
    }

    private function hashedPassword(string $password): string
    {
        return $this->passwordHashes[$password] ??= Hash::make($password);
    }

    private function date(string $value): string
    {
        return $this->dateValue($value)->toDateString();
    }

    private function dateTime(?string $value): string
    {
        if ($value === null) {
            return now()->toDateTimeString();
        }

        return $this->dateValue($value)->toDateTimeString();
    }

    private function dateValue(string $value): Carbon
    {
        if (preg_match('/^@today(?:([+-]\\d+)d)?$/', $value, $match)) {
            return Carbon::today()->addDays((int) ($match[1] ?? 0));
        }

        return Carbon::parse($value);
    }

    /**
     * @return array{created_at: string, updated_at: string}
     */
    private function timestamps(?string $createdAt = null): array
    {
        $createdAt ??= now()->toDateTimeString();

        return [
            'created_at' => $createdAt,
            'updated_at' => $createdAt,
        ];
    }
}
