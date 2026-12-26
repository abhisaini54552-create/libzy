<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('membership_plans', function (Blueprint $table) {
            $table->decimal('original_price', 10, 2)->nullable()->after('price');
        });

        Schema::table('bookings', function (Blueprint $table) {
            $table->string('library_name');
            $table->string('library_slug');
            $table->string('library_area');
            $table->string('plan_name');
            $table->string('plan_duration', 30);
            $table->string('seat_label', 20);
            $table->string('seat_category', 30);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('bookings', function (Blueprint $table) {
            $table->dropColumn([
                'library_name',
                'library_slug',
                'library_area',
                'plan_name',
                'plan_duration',
                'seat_label',
                'seat_category',
            ]);
        });

        Schema::table('membership_plans', function (Blueprint $table) {
            $table->dropColumn('original_price');
        });
    }
};
