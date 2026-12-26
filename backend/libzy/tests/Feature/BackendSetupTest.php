<?php

namespace Tests\Feature;

use App\Models\User;
use App\Notifications\BookingConfirmedNotification;
use Database\Seeders\DemoDataSeeder;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request as HttpRequest;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class BackendSetupTest extends TestCase
{
    use RefreshDatabase;

    public function test_api_health_uses_the_frontend_response_envelope(): void
    {
        $this->getJson('/api/health')
            ->assertOk()
            ->assertExactJson([
                'data' => ['status' => 'ok'],
                'message' => 'API is running.',
            ]);
    }

    public function test_api_allows_the_configured_frontend_origin(): void
    {
        foreach (['http://localhost:4200', 'http://127.0.0.1:4200', 'http://localhost:7700'] as $origin) {
            $this->withHeaders([
                'Origin' => $origin,
                'Access-Control-Request-Method' => 'GET',
            ])->options('/api/health')
                ->assertNoContent()
                ->assertHeader('Access-Control-Allow-Origin', $origin);
        }
    }

    public function test_role_middleware_restricts_routes_to_allowed_roles(): void
    {
        Route::get('/api/owner-check', fn () => response()->json(['data' => true]))
            ->middleware(['auth:sanctum', 'role:owner,admin']);

        $student = User::factory()->create();
        $student->forceFill(['role' => 'student'])->save();
        Sanctum::actingAs($student);
        $this->getJson('/api/owner-check')->assertForbidden();

        $owner = User::factory()->create();
        $owner->role = 'owner';
        $owner->save();
        Sanctum::actingAs($owner);
        $this->getJson('/api/owner-check')->assertOk();
    }

    public function test_mock_fixtures_seed_related_records_with_string_ids_and_hashed_passwords(): void
    {
        $this->seed(DemoDataSeeder::class);

        $this->assertDatabaseHas('users', [
            'id' => 'u-owner-015',
            'role' => 'owner',
        ]);
        $this->assertDatabaseHas('libraries', [
            'id' => 'lib-001',
            'owner_id' => 'u-owner-001',
        ]);
        $this->assertDatabaseHas('reviews', [
            'id' => 'rev-0002',
            'user_id' => 'u-student-395',
        ]);
        $this->assertDatabaseHas('testimonials', ['id' => 't-1']);
        $this->assertDatabaseHas('notifications', ['id' => 'ntf-demo-1']);
        $this->assertDatabaseHas('study_plans', [
            'id' => 'u-student-001',
            'weekly_goal_hours' => 30,
        ]);

        $student = DB::table('users')->where('id', 'u-student-001')->first();
        $this->assertTrue(Hash::check('Student@123', $student->password));

        $libraryCount = DB::table('libraries')->count();
        $bookingCount = DB::table('bookings')->count();
        $this->seed(DemoDataSeeder::class);
        $this->assertSame($libraryCount, DB::table('libraries')->count());
        $this->assertSame($bookingCount, DB::table('bookings')->count());
    }

    public function test_registration_returns_a_string_id_token_and_does_not_allow_admin_self_registration(): void
    {
        $this->postJson('/api/auth/register', [
            'name' => 'New Owner',
            'email' => 'new-owner@example.com',
            'phone' => '1234567890',
            'city' => 'Indore',
            'password' => 'StrongPassword123!',
            'password_confirmation' => 'StrongPassword123!',
            'role' => 'owner',
        ])->assertCreated()
            ->assertJsonPath('data.user.role', 'owner')
            ->assertJsonPath('data.user.email', 'new-owner@example.com')
            ->assertJsonStructure(['data' => ['user' => ['id', 'createdAt'], 'token', 'expiresAt']]);

        $this->postJson('/api/auth/register', [
            'name' => 'Admin User',
            'email' => 'admin@example.com',
            'phone' => '1234567890',
            'city' => 'Indore',
            'password' => 'StrongPassword123!',
            'password_confirmation' => 'StrongPassword123!',
            'role' => 'admin',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors('role');
    }

    public function test_login_and_password_recovery_endpoints_are_rate_limited(): void
    {
        for ($attempt = 0; $attempt < 10; $attempt++) {
            $this->postJson('/api/auth/login', [
                'email' => 'unknown@example.com',
                'password' => 'not-a-password',
            ])->assertUnauthorized();
        }
        $this->postJson('/api/auth/login', [
            'email' => 'unknown@example.com',
            'password' => 'not-a-password',
        ])->assertTooManyRequests();

        $this->withServerVariables(['REMOTE_ADDR' => '127.0.0.2']);
        for ($attempt = 0; $attempt < 5; $attempt++) {
            $this->postJson('/api/auth/forgot-password', ['email' => 'unknown@example.com'])->assertOk();
        }
        $this->postJson('/api/auth/forgot-password', ['email' => 'unknown@example.com'])->assertTooManyRequests();
    }

    public function test_public_library_search_only_returns_verified_libraries_and_camel_case_metadata(): void
    {
        $this->seed(DemoDataSeeder::class);

        $response = $this->getJson('/api/libraries?city=Indore&per_page=2');

        $response->assertOk()
            ->assertJsonStructure(['data' => [['id', 'ownerId', 'address', 'availableSeats']], 'meta' => [
                'currentPage', 'perPage', 'total', 'lastPage',
            ]])
            ->assertJsonPath('meta.perPage', 2);

        foreach ($response->json('data') as $library) {
            $this->assertIsString($library['id']);
            $this->assertEquals(1, DB::table('libraries')->where('id', $library['id'])->value('is_verified'));
        }

        $this->getJson('/api/libraries/areas')->assertOk()->assertJsonStructure(['data' => [['libraryCount', 'startingPrice']]]);
    }

    public function test_booking_prices_are_server_calculated_and_seats_cannot_be_double_booked(): void
    {
        $this->seed(DemoDataSeeder::class);
        $student = User::query()->findOrFail('u-student-001');
        Sanctum::actingAs($student);
        $startDate = now()->addYear()->toDateString();
        $payload = [
            'libraryId' => 'lib-001',
            'planId' => 'lib-001-daily',
            'seatId' => 'lib-001-A1',
            'slot' => 'full-day',
            'startDate' => $startDate,
            'amount' => 1,
        ];

        $this->postJson('/api/bookings', $payload)
            ->assertCreated()
            ->assertJsonPath('data.status', 'pending_payment')
            ->assertJsonPath('data.price.base', 90)
            ->assertJsonPath('data.price.total', 122.13)
            ->assertJsonPath('data.userId', 'u-student-001');
        $this->assertDatabaseHas('notifications', [
            'user_id' => 'u-student-001',
            'title' => 'Booking created',
        ]);

        $this->postJson('/api/bookings', [...$payload, 'slot' => 'morning'])
            ->assertStatus(409)
            ->assertJsonPath('message', 'That seat was just taken. Please choose another seat.');
    }

    public function test_owner_routes_are_restricted_and_student_data_is_private(): void
    {
        $student = User::factory()->create();
        $student->forceFill(['role' => 'student'])->save();
        Sanctum::actingAs($student);

        $this->getJson('/api/owners/me/libraries')->assertForbidden();
        $this->getJson('/api/admin/stats')->assertForbidden();
        $this->getJson('/api/bookings')->assertOk()->assertExactJson([
            'data' => [],
            'message' => 'Request successful.',
        ]);
    }

    public function test_owner_can_read_and_save_the_custom_seat_layout(): void
    {
        $this->seed(DemoDataSeeder::class);
        $owner = User::query()->findOrFail('u-owner-001');
        Sanctum::actingAs($owner);

        $this->getJson('/api/seats/layout/status?library_id=lib-001')
            ->assertOk()
            ->assertJsonPath('data.custom', false);

        $seats = $this->getJson('/api/seats/layout?library_id=lib-001')
            ->assertOk()
            ->json('data');
        $this->putJson('/api/seats/layout', ['library_id' => 'lib-001', 'seats' => $seats])
            ->assertOk()
            ->assertJsonCount(50, 'data');

        $this->getJson('/api/seats/layout/status?library_id=lib-001')
            ->assertOk()
            ->assertJsonPath('data.custom', true);
    }

    public function test_admin_can_manage_any_library_seat_layout_but_owners_cannot_read_other_layouts(): void
    {
        $this->seed(DemoDataSeeder::class);
        $admin = User::query()->findOrFail('u-admin-001');
        Sanctum::actingAs($admin);

        $this->getJson('/api/admin/libraries?status=all&per_page=100')
            ->assertOk()
            ->assertJsonCount(DB::table('libraries')->count(), 'data');

        $this->getJson('/api/admin/seats/layout/status?library_id=lib-001')
            ->assertOk()
            ->assertJsonPath('data.custom', false);
        $seats = $this->getJson('/api/admin/seats/layout?library_id=lib-001')
            ->assertOk()
            ->json('data');
        $this->putJson('/api/admin/seats/layout', ['library_id' => 'lib-001', 'seats' => $seats])
            ->assertOk()
            ->assertJsonCount(50, 'data');

        $owner = User::factory()->create();
        $owner->forceFill(['role' => 'owner'])->save();
        Sanctum::actingAs($owner);
        $this->getJson('/api/seats/layout?library_id=lib-001')->assertForbidden();
    }

    public function test_new_student_gets_a_usable_study_plan(): void
    {
        $student = User::factory()->create();
        $student->forceFill(['role' => 'student'])->save();
        Sanctum::actingAs($student);

        $this->getJson('/api/students/me/study-plan')
            ->assertOk()
            ->assertJsonPath('data.userId', (string) $student->id)
            ->assertJsonPath('data.subjects.0.name', 'History')
            ->assertJsonPath('data.goals.0.target', 25);
    }

    public function test_students_can_save_libraries_and_persist_private_assistant_conversations(): void
    {
        $this->seed(DemoDataSeeder::class);
        $student = User::query()->findOrFail('u-student-001');
        Sanctum::actingAs($student);

        $this->postJson('/api/students/me/saved-libraries', ['library_id' => 'lib-001'])
            ->assertOk()
            ->assertJsonPath('data', 'lib-001');
        $this->getJson('/api/students/me/saved-libraries')
            ->assertOk()
            ->assertJsonPath('data.0', 'lib-001');

        $conversations = [[
            'id' => 'conversation-1',
            'title' => 'Study plan',
            'updatedAt' => '2026-01-02T10:00:00Z',
            'messages' => [[
                'id' => 'message-1',
                'role' => 'user',
                'content' => 'Help me plan my study week.',
                'createdAt' => '2026-01-02T10:00:00Z',
                'source' => 'demo',
            ]],
        ]];
        $this->putJson('/api/students/me/assistant/conversations', ['conversations' => $conversations])
            ->assertOk()
            ->assertJsonPath('data.0.id', 'conversation-1');
        $this->getJson('/api/students/me/assistant/conversations')
            ->assertOk()
            ->assertJsonPath('data.0.messages.0.content', 'Help me plan my study week.');

        $otherStudent = User::factory()->create();
        $otherStudent->forceFill(['role' => 'student'])->save();
        Sanctum::actingAs($otherStudent);
        $this->getJson('/api/students/me/saved-libraries')->assertExactJson([
            'data' => [],
            'message' => 'Request successful.',
        ]);
        $this->getJson('/api/students/me/assistant/conversations')->assertExactJson([
            'data' => [],
            'message' => 'Request successful.',
        ]);
    }

    public function test_password_recovery_sends_a_frontend_link_and_resets_the_password(): void
    {
        Notification::fake();
        $user = User::factory()->create(['email' => 'reset@example.com']);

        $this->postJson('/api/auth/forgot-password', ['email' => $user->email])
            ->assertOk()
            ->assertJsonPath('message', 'If an account exists for that email, a password reset link has been sent.');
        Notification::assertSentTo($user, ResetPassword::class);

        $notification = Notification::sent($user, ResetPassword::class)->first();
        $this->assertStringContainsString('/auth/reset-password?', $notification->toMail($user)->actionUrl);
        $this->postJson('/api/auth/reset-password', [
            'email' => $user->email,
            'token' => $notification->token,
            'password' => 'NewStrongPassword123!',
            'password_confirmation' => 'NewStrongPassword123!',
        ])->assertOk();

        $this->assertTrue(Hash::check('NewStrongPassword123!', $user->fresh()->password));
    }

    public function test_email_verification_accepts_frontend_payload_and_signed_email_link(): void
    {
        $user = User::factory()->create(['email_verified_at' => null]);
        Sanctum::actingAs($user);
        $hash = sha1($user->getEmailForVerification());

        $this->postJson('/api/auth/email/verify', ['id' => (string) $user->id, 'hash' => $hash])
            ->assertOk();
        $this->assertNotNull($user->fresh()->email_verified_at);

        $anotherUser = User::factory()->create(['email_verified_at' => null]);
        $anotherHash = sha1($anotherUser->getEmailForVerification());
        $signedUrl = URL::temporarySignedRoute('verification.verify', now()->addMinutes(10), [
            'id' => $anotherUser->id,
            'hash' => $anotherHash,
        ]);
        $this->get($signedUrl)->assertRedirect(config('app.frontend_url').'/verify-email/'.$anotherUser->id.'/'.$anotherHash);
        $this->assertNotNull($anotherUser->fresh()->email_verified_at);
    }

    public function test_admin_can_moderate_libraries_and_inactive_accounts_are_blocked(): void
    {
        $this->seed(DemoDataSeeder::class);
        $admin = User::factory()->create();
        $admin->forceFill(['role' => 'admin'])->save();
        Sanctum::actingAs($admin);

        DB::table('libraries')->where('id', 'lib-001')->update([
            'is_verified' => false,
            'rejection_reason' => null,
        ]);
        $this->getJson('/api/admin/libraries?status=pending')
            ->assertOk()
            ->assertJsonFragment(['id' => 'lib-001']);
        $this->patchJson('/api/admin/libraries/lib-001/reject', ['reason' => 'Please update the submitted documents.'])
            ->assertOk()
            ->assertJsonPath('data.verificationStatus', 'rejected');
        $this->patchJson('/api/admin/libraries/lib-001/approve')
            ->assertOk()
            ->assertJsonPath('data.verificationStatus', 'approved');

        DB::table('users')->where('id', $admin->id)->update(['active' => false]);
        Sanctum::actingAs($admin->fresh());
        $this->getJson('/api/admin/stats')->assertForbidden();
    }

    public function test_booking_prices_keep_cents_and_enforce_slot_and_date_conflicts(): void
    {
        $this->seed(DemoDataSeeder::class);
        DB::table('membership_plans')->where('id', 'lib-001-daily')->update(['price' => 100.50]);
        Sanctum::actingAs(User::query()->findOrFail('u-student-001'));
        $startDate = now()->addYears(5)->toDateString();
        $payload = [
            'libraryId' => 'lib-001',
            'planId' => 'lib-001-daily',
            'seatId' => 'lib-001-A1',
            'slot' => 'morning',
            'startDate' => $startDate,
            'amount' => 0.01,
        ];

        $booking = $this->postJson('/api/bookings', $payload)
            ->assertCreated()
            ->assertJsonPath('data.price.base', 100.5)
            ->assertJsonPath('data.price.slotAdjustment', -40.2)
            ->assertJsonPath('data.price.seatSurcharge', 9.05)
            ->assertJsonPath('data.price.gst', 12.48)
            ->assertJsonPath('data.price.total', 81.83)
            ->json('data');
        config(['services.razorpay.key' => 'test-key', 'services.razorpay.secret' => 'test-secret']);
        Http::fake(['*' => Http::response(['id' => 'order-price-test', 'amount' => 8183, 'currency' => 'INR'])]);
        $this->postJson('/api/payments/orders', ['booking_id' => $booking['id']])->assertOk();
        Http::assertSent(fn (HttpRequest $request) => (int) $request['amount'] === 8183);

        $afternoon = $this->postJson('/api/bookings', [...$payload, 'slot' => 'afternoon'])->assertCreated()->json('data');
        $this->postJson('/api/bookings', $payload)->assertStatus(409);
        $this->postJson('/api/bookings', [...$payload, 'slot' => 'full-day'])->assertStatus(409);
        $this->postJson('/api/bookings', [...$payload, 'seatId' => 'lib-001-A2', 'startDate' => now()->subDay()->toDateString()])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('startDate');

        DB::table('bookings')->where('id', $afternoon['id'])->update(['start_date' => today()->toDateString()]);
        $this->postJson('/api/bookings/'.$afternoon['id'].'/cancel')->assertUnprocessable();
    }

    public function test_unpaid_bookings_expire_and_release_their_pending_payments(): void
    {
        $this->seed(DemoDataSeeder::class);
        $student = User::query()->findOrFail('u-student-001');
        Sanctum::actingAs($student);
        $booking = $this->postJson('/api/bookings', [
            'libraryId' => 'lib-001',
            'planId' => 'lib-001-daily',
            'seatId' => 'lib-001-A2',
            'slot' => 'morning',
            'startDate' => now()->addYears(5)->toDateString(),
        ])->assertCreated()->json('data');
        DB::table('bookings')->where('id', $booking['id'])->update([
            'created_at' => now()->subMinutes(31),
        ]);
        DB::table('payments')->insert([
            'id' => 'payment-expiring-test',
            'user_id' => $student->id,
            'booking_id' => $booking['id'],
            'description' => 'Test payment',
            'amount' => $booking['price']['total'],
            'currency' => 'INR',
            'method' => 'upi',
            'method_label' => 'Razorpay',
            'status' => 'pending',
            'razorpay_order_id' => 'order-expiring-test',
            'created_at' => now()->subMinutes(31),
            'updated_at' => now()->subMinutes(31),
        ]);

        config(['services.booking_expiration_minutes' => 30]);
        $this->artisan('bookings:expire-pending')->assertSuccessful();

        $this->assertDatabaseHas('bookings', ['id' => $booking['id'], 'status' => 'cancelled']);
        $this->assertDatabaseHas('payments', [
            'id' => 'payment-expiring-test',
            'status' => 'failed',
            'failure_reason' => 'The payment window expired.',
        ]);
        $this->assertDatabaseHas('notifications', [
            'user_id' => $student->id,
            'title' => 'Booking expired',
        ]);
    }

    public function test_successful_payment_confirms_booking_creates_only_non_daily_membership_and_refunds_on_cancel(): void
    {
        $this->seed(DemoDataSeeder::class);
        Notification::fake();
        $student = User::query()->findOrFail('u-student-001');
        Sanctum::actingAs($student);
        $monthlyPlan = DB::table('membership_plans')->where('library_id', 'lib-001')->where('duration', 'monthly')->first();
        $dailyPlan = DB::table('membership_plans')->where('library_id', 'lib-001')->where('duration', 'daily')->first();
        $bookings = [];
        foreach ([
            ['plan' => $monthlyPlan, 'slot' => 'morning', 'payment' => 'pay-monthly-test', 'order' => 'order-monthly-test'],
            ['plan' => $dailyPlan, 'slot' => 'evening', 'payment' => 'pay-daily-test', 'order' => 'order-daily-test'],
        ] as $bookingPayment) {
            $booking = $this->postJson('/api/bookings', [
                'libraryId' => 'lib-001',
                'planId' => $bookingPayment['plan']->id,
                'seatId' => 'lib-001-A2',
                'slot' => $bookingPayment['slot'],
                'startDate' => now()->addYears(5)->toDateString(),
            ])->assertCreated()->json('data');
            $bookings[$bookingPayment['plan']->duration] = $booking;
            DB::table('payments')->insert([
                'id' => $bookingPayment['payment'],
                'user_id' => $student->id,
                'booking_id' => $booking['id'],
                'description' => 'Test payment',
                'amount' => $booking['price']['total'],
                'currency' => 'INR',
                'method' => 'upi',
                'method_label' => 'Razorpay',
                'status' => 'pending',
                'razorpay_order_id' => $bookingPayment['order'],
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }

        config(['services.razorpay.key' => 'test-key', 'services.razorpay.secret' => 'test-secret']);
        $gatewayPayments = [
            'pay-monthly-test' => ['order' => 'order-monthly-test', 'amount' => $bookings['monthly']['price']['total']],
            'pay-daily-test' => ['order' => 'order-daily-test', 'amount' => $bookings['daily']['price']['total']],
        ];
        Http::fake(function (HttpRequest $request) use ($gatewayPayments) {
            if ($request->method() === 'POST') {
                return Http::response(['id' => 'refund-test', 'status' => 'processed']);
            }

            $paymentId = basename((string) parse_url($request->url(), PHP_URL_PATH));
            $payment = $gatewayPayments[$paymentId];

            return Http::response([
                'id' => $paymentId,
                'order_id' => $payment['order'],
                'status' => 'captured',
                'amount' => (int) round((float) $payment['amount'] * 100),
                'method' => 'upi',
                'vpa' => 'student@example',
            ]);
        });

        foreach ($gatewayPayments as $paymentId => $gatewayPayment) {
            $signature = hash_hmac('sha256', $gatewayPayment['order'].'|'.$paymentId, 'test-secret');
            $this->postJson('/api/payments/verify', [
                'razorpay_payment_id' => $paymentId,
                'razorpay_order_id' => $gatewayPayment['order'],
                'razorpay_signature' => $signature,
            ])->assertOk();
        }

        $monthlyBooking = $bookings['monthly'];
        $dailyBooking = $bookings['daily'];
        $this->assertDatabaseHas('bookings', ['id' => $monthlyBooking['id'], 'status' => 'confirmed']);
        $this->assertDatabaseHas('memberships', ['booking_id' => $monthlyBooking['id'], 'status' => 'active']);
        $this->assertDatabaseHas('bookings', ['id' => $dailyBooking['id'], 'status' => 'confirmed']);
        $this->assertDatabaseMissing('memberships', ['booking_id' => $dailyBooking['id']]);
        $this->assertDatabaseHas('notifications', ['user_id' => $student->id, 'title' => 'Payment received']);
        Notification::assertSentTo($student, BookingConfirmedNotification::class);

        $this->postJson('/api/bookings/'.$monthlyBooking['id'].'/cancel')
            ->assertOk()
            ->assertJsonPath('data.status', 'cancelled');
        $this->assertDatabaseHas('payments', ['id' => 'pay-monthly-test', 'status' => 'refunded']);
        $this->assertDatabaseHas('memberships', ['booking_id' => $monthlyBooking['id'], 'status' => 'cancelled']);
        $this->assertDatabaseHas('notifications', ['user_id' => $student->id, 'title' => 'Booking cancelled']);
        $this->assertDatabaseHas('notifications', ['user_id' => $student->id, 'title' => 'Refund initiated']);
    }

    public function test_owner_and_student_data_queries_are_scoped_to_their_records(): void
    {
        $this->seed(DemoDataSeeder::class);
        $student = User::query()->findOrFail('u-student-001');
        $otherBooking = DB::table('bookings')->where('user_id', '!=', $student->id)->first();
        $otherPayment = DB::table('payments')->where('user_id', '!=', $student->id)->first();
        Sanctum::actingAs($student);
        $this->getJson('/api/bookings/'.$otherBooking->id)->assertForbidden();
        $this->getJson('/api/payments/'.$otherPayment->id)->assertForbidden();

        $owner = User::query()->findOrFail('u-owner-001');
        Sanctum::actingAs($owner);
        $libraryIds = DB::table('libraries')->where('owner_id', $owner->id)->pluck('id')->all();
        $visibleBookingLibraries = $this->getJson('/api/owners/me/bookings')->assertOk()->json('data');
        foreach ($visibleBookingLibraries as $booking) {
            $this->assertContains($booking['libraryId'], $libraryIds);
        }
        $visibleStudentIds = $this->getJson('/api/owners/me/students')->assertOk()->json('data');
        $ownedStudentIds = DB::table('bookings')->whereIn('library_id', $libraryIds)->distinct()->pluck('user_id')->all();
        foreach ($visibleStudentIds as $visibleStudent) {
            $this->assertContains($visibleStudent['id'], $ownedStudentIds);
        }
        $otherLibrary = DB::table('libraries')->whereNotIn('id', $libraryIds)->first();
        $this->putJson('/api/owners/me/libraries/'.$otherLibrary->id, [])->assertForbidden();
    }

    public function test_only_one_plan_per_library_can_be_marked_popular(): void
    {
        $this->seed(DemoDataSeeder::class);
        $owner = User::query()->findOrFail('u-owner-001');
        Sanctum::actingAs($owner);
        $plan = [
            'libraryId' => 'lib-001',
            'name' => 'New popular plan',
            'duration' => 'weekly',
            'durationDays' => 7,
            'price' => 500,
            'seatType' => 'standard',
            'features' => ['Priority seating'],
            'popular' => true,
        ];

        $firstId = $this->postJson('/api/memberships/plans', $plan)->assertOk()->json('data.id');
        $this->assertSame(1, DB::table('membership_plans')->where('library_id', 'lib-001')->where('popular', true)->count());
        $secondId = $this->postJson('/api/memberships/plans', [...$plan, 'name' => 'Newest popular plan'])
            ->assertOk()->json('data.id');

        $this->assertSame(1, DB::table('membership_plans')->where('library_id', 'lib-001')->where('popular', true)->count());
        $this->assertDatabaseHas('membership_plans', ['id' => $firstId, 'popular' => false]);
        $this->assertDatabaseHas('membership_plans', ['id' => $secondId, 'popular' => true]);
    }

    public function test_razorpay_webhook_validates_signatures_and_processes_captured_payments_once(): void
    {
        $this->seed(DemoDataSeeder::class);
        Notification::fake();
        $student = User::query()->findOrFail('u-student-001');
        Sanctum::actingAs($student);
        $plan = DB::table('membership_plans')->where('library_id', 'lib-001')->where('duration', 'monthly')->first();
        $booking = $this->postJson('/api/bookings', [
            'libraryId' => 'lib-001',
            'planId' => $plan->id,
            'seatId' => 'lib-001-A3',
            'slot' => 'full-day',
            'startDate' => now()->addYears(5)->toDateString(),
        ])->assertCreated()->json('data');
        DB::table('payments')->insert([
            'id' => 'payment-webhook-test',
            'user_id' => $student->id,
            'booking_id' => $booking['id'],
            'description' => 'Webhook test',
            'amount' => $booking['price']['total'],
            'currency' => 'INR',
            'method' => 'upi',
            'method_label' => 'Razorpay',
            'status' => 'pending',
            'razorpay_order_id' => 'order-webhook-test',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        config(['services.razorpay.key' => 'test-key', 'services.razorpay.secret' => 'test-secret']);
        config(['services.razorpay.webhook_secret' => 'webhook-secret']);
        $payload = [
            'event' => 'payment.captured',
            'payload' => ['payment' => ['entity' => [
                'id' => 'pay-webhook-test',
                'order_id' => 'order-webhook-test',
                'status' => 'captured',
                'amount' => (int) round((float) $booking['price']['total'] * 100),
                'method' => 'upi',
                'vpa' => 'student@example',
            ]]],
        ];
        $body = json_encode($payload, JSON_THROW_ON_ERROR);
        $signature = hash_hmac('sha256', $body, 'webhook-secret');
        $headers = [
            'CONTENT_TYPE' => 'application/json',
            'HTTP_ACCEPT' => 'application/json',
            'HTTP_X_RAZORPAY_EVENT_ID' => 'evt-webhook-test',
        ];

        $this->call('POST', '/api/webhooks/razorpay', [], [], [], [
            ...$headers,
            'HTTP_X_RAZORPAY_SIGNATURE' => 'invalid',
        ], $body)->assertForbidden();

        $this->call('POST', '/api/webhooks/razorpay', [], [], [], [
            ...$headers,
            'HTTP_X_RAZORPAY_SIGNATURE' => $signature,
        ], $body)->assertOk();
        $this->call('POST', '/api/webhooks/razorpay', [], [], [], [
            ...$headers,
            'HTTP_X_RAZORPAY_SIGNATURE' => $signature,
        ], $body)->assertOk();

        $this->assertDatabaseHas('bookings', ['id' => $booking['id'], 'status' => 'confirmed']);
        $this->assertDatabaseHas('payments', ['id' => 'payment-webhook-test', 'status' => 'success']);
        $this->assertDatabaseHas('razorpay_webhook_events', ['event_id' => 'evt-webhook-test']);
        $this->assertSame(1, DB::table('notifications')->where('user_id', $student->id)->where('title', 'Booking confirmed')->count());
        Notification::assertSentTo($student, BookingConfirmedNotification::class);
    }

    public function test_membership_lifecycle_sends_one_reminder_expires_memberships_and_disables_auto_renewal(): void
    {
        $this->seed(DemoDataSeeder::class);
        $student = User::query()->findOrFail('u-student-001');
        $booking = DB::table('bookings')->where('user_id', $student->id)->first();
        $plan = DB::table('membership_plans')->where('id', $booking->plan_id)->first();
        $membershipId = 'membership-lifecycle-test';
        DB::table('memberships')->insert([
            'id' => $membershipId,
            'user_id' => $student->id,
            'booking_id' => $booking->id,
            'library_id' => $booking->library_id,
            'plan_id' => $booking->plan_id,
            'duration' => $booking->plan_duration,
            'seat_type' => $plan->seat_type,
            'seat_label' => $booking->seat_label,
            'slot' => $booking->slot,
            'start_date' => today()->subMonth()->toDateString(),
            'end_date' => today()->addDays(2)->toDateString(),
            'status' => 'active',
            'auto_renew' => true,
            'amount_paid' => 100,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        Sanctum::actingAs($student);
        $reminderCount = DB::table('notifications')
            ->where('user_id', $student->id)
            ->where('title', 'Membership expires soon')
            ->count();

        $this->patchJson('/api/memberships/'.$membershipId, ['auto_renew' => true])
            ->assertUnprocessable()
            ->assertJsonPath('message', 'Automatic renewal is unavailable until recurring payment authorization is supported.');
        $this->artisan('memberships:process-lifecycle')->assertSuccessful();
        $this->artisan('memberships:process-lifecycle')->assertSuccessful();
        $this->assertSame(1, DB::table('membership_expiry_reminders')->where('membership_id', $membershipId)->count());
        $this->assertSame($reminderCount + 1, DB::table('notifications')
            ->where('user_id', $student->id)
            ->where('title', 'Membership expires soon')
            ->count());

        DB::table('memberships')->where('id', $membershipId)->update([
            'end_date' => today()->subDay()->toDateString(),
            'auto_renew' => true,
        ]);
        $this->artisan('memberships:process-lifecycle')->assertSuccessful();
        $this->assertDatabaseHas('memberships', [
            'id' => $membershipId,
            'status' => 'expired',
            'auto_renew' => false,
        ]);
        $this->assertDatabaseHas('notifications', [
            'user_id' => $student->id,
            'title' => 'Membership expired',
        ]);
    }

    public function test_owner_image_upload_rejects_non_images_and_accepts_supported_files(): void
    {
        $owner = User::factory()->create();
        $owner->forceFill(['role' => 'owner'])->save();
        Sanctum::actingAs($owner);
        Storage::fake('public');

        $this->postJson('/api/owners/me/uploads', [
            'image' => UploadedFile::fake()->create('payload.txt', 10, 'text/plain'),
        ])->assertUnprocessable()->assertJsonValidationErrors('image');
        $this->postJson('/api/owners/me/uploads', [
            'image' => UploadedFile::fake()->create('library.jpg', 100, 'image/jpeg'),
        ])->assertOk()->assertJsonStructure(['data' => ['url']]);
    }
}
