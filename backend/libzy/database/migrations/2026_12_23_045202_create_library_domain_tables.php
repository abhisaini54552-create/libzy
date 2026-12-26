<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('id', 64)->change();
        });

        Schema::table('sessions', function (Blueprint $table) {
            $table->string('user_id', 64)->nullable()->change();
        });

        Schema::table('personal_access_tokens', function (Blueprint $table) {
            $table->string('tokenable_id')->change();
        });

        Schema::create('libraries', function (Blueprint $table) {
            $table->string('id', 64)->primary();
            $table->string('owner_id', 64);
            $table->string('slug')->unique();
            $table->string('name');
            $table->text('description');
            $table->string('address_line1');
            $table->string('area');
            $table->string('city');
            $table->string('state');
            $table->string('pincode', 20);
            $table->decimal('latitude', 10, 7)->nullable();
            $table->decimal('longitude', 10, 7)->nullable();
            $table->text('cover_image')->nullable();
            $table->decimal('rating', 3, 2)->default(0);
            $table->unsignedInteger('review_count')->default(0);
            $table->decimal('price_per_day', 10, 2)->default(0);
            $table->decimal('price_per_month', 10, 2)->default(0);
            $table->unsignedInteger('total_seats')->default(0);
            $table->unsignedInteger('available_seats')->default(0);
            $table->boolean('is_open_24x7')->default(false);
            $table->boolean('is_verified')->default(false);
            $table->boolean('is_featured')->default(false);
            $table->string('phone', 30)->nullable();
            $table->string('email')->nullable();
            $table->json('tags')->nullable();
            $table->timestamps();

            $table->foreign('owner_id')->references('id')->on('users')->restrictOnDelete();
            $table->index(['city', 'area']);
            $table->index(['is_verified', 'is_featured']);
        });

        Schema::create('library_images', function (Blueprint $table) {
            $table->string('id', 96)->primary();
            $table->string('library_id', 64);
            $table->text('url');
            $table->unsignedSmallInteger('position')->default(0);
            $table->timestamps();

            $table->foreign('library_id')->references('id')->on('libraries')->cascadeOnDelete();
            $table->index(['library_id', 'position']);
        });

        Schema::create('facilities', function (Blueprint $table) {
            $table->string('id', 128)->primary();
            $table->string('library_id', 64);
            $table->string('name', 80);
            $table->timestamps();

            $table->foreign('library_id')->references('id')->on('libraries')->cascadeOnDelete();
            $table->unique(['library_id', 'name']);
        });

        Schema::create('opening_hours', function (Blueprint $table) {
            $table->string('id', 96)->primary();
            $table->string('library_id', 64);
            $table->string('day', 12);
            $table->time('opens_at')->nullable();
            $table->time('closes_at')->nullable();
            $table->boolean('is_closed')->default(false);
            $table->timestamps();

            $table->foreign('library_id')->references('id')->on('libraries')->cascadeOnDelete();
            $table->unique(['library_id', 'day']);
        });

        Schema::create('membership_plans', function (Blueprint $table) {
            $table->string('id', 64)->primary();
            $table->string('library_id', 64);
            $table->string('name');
            $table->string('duration', 30);
            $table->unsignedSmallInteger('duration_days');
            $table->decimal('price', 10, 2);
            $table->string('seat_type', 30);
            $table->json('features')->nullable();
            $table->boolean('popular')->default(false);
            $table->timestamps();

            $table->foreign('library_id')->references('id')->on('libraries')->cascadeOnDelete();
            $table->index(['library_id', 'popular']);
        });

        Schema::create('seats', function (Blueprint $table) {
            $table->string('id', 96)->primary();
            $table->string('library_id', 64);
            $table->string('label', 20);
            $table->string('seat_row', 10)->nullable();
            $table->unsignedSmallInteger('number')->nullable();
            $table->string('category', 30)->default('standard');
            $table->string('status', 30)->default('available');
            $table->json('features')->nullable();
            $table->timestamps();

            $table->foreign('library_id')->references('id')->on('libraries')->cascadeOnDelete();
            $table->unique(['library_id', 'label']);
            $table->index(['library_id', 'status']);
        });

        Schema::create('bookings', function (Blueprint $table) {
            $table->string('id', 64)->primary();
            $table->string('code', 40)->unique();
            $table->string('user_id', 64);
            $table->string('library_id', 64);
            $table->string('plan_id', 64);
            $table->string('seat_id', 96);
            $table->string('slot', 30);
            $table->date('start_date');
            $table->date('end_date');
            $table->string('status', 30);
            $table->json('price');
            $table->string('payment_id', 64)->nullable();
            $table->timestamps();

            $table->foreign('user_id')->references('id')->on('users')->restrictOnDelete();
            $table->foreign('library_id')->references('id')->on('libraries')->restrictOnDelete();
            $table->foreign('plan_id')->references('id')->on('membership_plans')->restrictOnDelete();
            $table->foreign('seat_id')->references('id')->on('seats')->restrictOnDelete();
            $table->index(['user_id', 'start_date']);
            $table->index(['seat_id', 'start_date', 'end_date', 'status']);
        });

        Schema::create('payments', function (Blueprint $table) {
            $table->string('id', 64)->primary();
            $table->string('user_id', 64);
            $table->string('booking_id', 64);
            $table->text('description');
            $table->decimal('amount', 10, 2);
            $table->string('currency', 3)->default('INR');
            $table->string('method', 30);
            $table->string('method_label');
            $table->string('status', 30);
            $table->string('gateway_ref')->nullable();
            $table->string('invoice_number')->nullable();
            $table->text('failure_reason')->nullable();
            $table->timestamps();

            $table->foreign('user_id')->references('id')->on('users')->restrictOnDelete();
            $table->foreign('booking_id')->references('id')->on('bookings')->restrictOnDelete();
            $table->index(['user_id', 'created_at']);
        });

        Schema::create('memberships', function (Blueprint $table) {
            $table->string('id', 64)->primary();
            $table->string('user_id', 64);
            $table->string('booking_id', 64);
            $table->string('library_id', 64);
            $table->string('plan_id', 64);
            $table->string('duration', 30);
            $table->string('seat_type', 30);
            $table->string('seat_label', 20);
            $table->string('slot', 30);
            $table->date('start_date');
            $table->date('end_date');
            $table->string('status', 30);
            $table->boolean('auto_renew')->default(false);
            $table->decimal('amount_paid', 10, 2);
            $table->timestamps();

            $table->foreign('user_id')->references('id')->on('users')->restrictOnDelete();
            $table->foreign('booking_id')->references('id')->on('bookings')->restrictOnDelete();
            $table->foreign('library_id')->references('id')->on('libraries')->restrictOnDelete();
            $table->foreign('plan_id')->references('id')->on('membership_plans')->restrictOnDelete();
            $table->index(['user_id', 'status', 'end_date']);
        });

        Schema::create('reviews', function (Blueprint $table) {
            $table->string('id', 64)->primary();
            $table->string('library_id', 64);
            $table->string('user_id', 64);
            $table->unsignedTinyInteger('rating');
            $table->string('title');
            $table->text('comment');
            $table->string('status', 30)->default('pending');
            $table->unsignedInteger('helpful_count')->default(0);
            $table->text('owner_reply')->nullable();
            $table->timestamp('owner_replied_at')->nullable();
            $table->timestamps();

            $table->foreign('library_id')->references('id')->on('libraries')->cascadeOnDelete();
            $table->foreign('user_id')->references('id')->on('users')->restrictOnDelete();
            $table->index(['library_id', 'status', 'created_at']);
        });

        Schema::create('review_helpful_votes', function (Blueprint $table) {
            $table->string('id', 96)->primary();
            $table->string('review_id', 64);
            $table->string('user_id', 64);
            $table->timestamps();

            $table->foreign('review_id')->references('id')->on('reviews')->cascadeOnDelete();
            $table->foreign('user_id')->references('id')->on('users')->cascadeOnDelete();
            $table->unique(['review_id', 'user_id']);
        });

        Schema::create('testimonials', function (Blueprint $table) {
            $table->string('id', 64)->primary();
            $table->string('name');
            $table->string('role');
            $table->string('city');
            $table->unsignedTinyInteger('rating');
            $table->text('quote');
            $table->timestamps();
        });

        Schema::create('notifications', function (Blueprint $table) {
            $table->string('id', 64)->primary();
            $table->string('user_id', 64);
            $table->string('type', 40);
            $table->string('title');
            $table->text('message');
            $table->string('link')->nullable();
            $table->boolean('is_read')->default(false);
            $table->timestamps();

            $table->foreign('user_id')->references('id')->on('users')->cascadeOnDelete();
            $table->index(['user_id', 'is_read', 'created_at']);
        });

        Schema::create('study_plans', function (Blueprint $table) {
            $table->string('id', 64)->primary();
            $table->string('user_id', 64)->unique();
            $table->unsignedSmallInteger('weekly_goal_hours')->nullable();
            $table->json('subjects')->nullable();
            $table->json('goals')->nullable();
            $table->json('settings')->nullable();
            $table->json('weeks')->nullable();
            $table->timestamps();

            $table->foreign('user_id')->references('id')->on('users')->cascadeOnDelete();
        });

        Schema::create('study_progress', function (Blueprint $table) {
            $table->string('id', 96)->primary();
            $table->string('user_id', 64);
            $table->date('date');
            $table->decimal('hours', 5, 2);
            $table->timestamps();

            $table->foreign('user_id')->references('id')->on('users')->cascadeOnDelete();
            $table->unique(['user_id', 'date']);
            $table->index(['user_id', 'date']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        if (DB::table('users')->pluck('id')->contains(fn ($id) => ! ctype_digit((string) $id))) {
            throw new RuntimeException('String user IDs cannot be safely converted back to numeric IDs.');
        }

        foreach ([
            'study_progress',
            'study_plans',
            'notifications',
            'testimonials',
            'review_helpful_votes',
            'reviews',
            'memberships',
            'payments',
            'bookings',
            'seats',
            'membership_plans',
            'opening_hours',
            'facilities',
            'library_images',
            'libraries',
        ] as $table) {
            Schema::dropIfExists($table);
        }

        Schema::table('personal_access_tokens', function (Blueprint $table) {
            $table->unsignedBigInteger('tokenable_id')->change();
        });

        Schema::table('sessions', function (Blueprint $table) {
            $table->unsignedBigInteger('user_id')->nullable()->change();
        });

        Schema::table('users', function (Blueprint $table) {
            $table->unsignedBigInteger('id')->autoIncrement()->change();
        });
    }
};
