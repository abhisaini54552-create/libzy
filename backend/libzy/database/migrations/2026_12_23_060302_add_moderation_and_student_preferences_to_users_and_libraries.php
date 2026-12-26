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
        Schema::table('users', function (Blueprint $table) {
            $table->boolean('active')->default(true);
            $table->json('assistant_conversations')->nullable();
        });

        Schema::table('libraries', function (Blueprint $table) {
            $table->text('rejection_reason')->nullable();
        });

        Schema::create('saved_libraries', function (Blueprint $table) {
            $table->string('id', 96)->primary();
            $table->string('user_id', 64);
            $table->string('library_id', 64);
            $table->timestamps();

            $table->foreign('user_id')->references('id')->on('users')->cascadeOnDelete();
            $table->foreign('library_id')->references('id')->on('libraries')->cascadeOnDelete();
            $table->unique(['user_id', 'library_id']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('saved_libraries');

        Schema::table('libraries', function (Blueprint $table) {
            $table->dropColumn('rejection_reason');
        });

        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn(['active', 'assistant_conversations']);
        });
    }
};
