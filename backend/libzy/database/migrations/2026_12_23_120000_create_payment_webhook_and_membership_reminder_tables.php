<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('razorpay_webhook_events', function (Blueprint $table) {
            $table->string('event_id', 128)->primary();
            $table->string('event', 100);
            $table->timestamp('processed_at')->nullable();
            $table->timestamps();
        });

        Schema::create('membership_expiry_reminders', function (Blueprint $table) {
            $table->string('id', 96)->primary();
            $table->string('membership_id', 64);
            $table->date('end_date');
            $table->timestamp('notified_at');
            $table->timestamps();

            $table->foreign('membership_id')->references('id')->on('memberships')->cascadeOnDelete();
            $table->unique(['membership_id', 'end_date']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('membership_expiry_reminders');
        Schema::dropIfExists('razorpay_webhook_events');
    }
};
