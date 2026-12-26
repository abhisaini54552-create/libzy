<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class ExpirePendingBookings extends Command
{
    protected $signature = 'bookings:expire-pending';

    protected $description = 'Release bookings that were not paid before their payment window expired';

    public function handle(): int
    {
        $cutoff = now()->subMinutes(max(1, (int) config('services.booking_expiration_minutes', 30)));
        $expiredCount = 0;

        DB::table('bookings')
            ->where('status', 'pending_payment')
            ->where('created_at', '<=', $cutoff)
            ->orderBy('created_at')
            ->chunkById(100, function ($bookings) use ($cutoff, &$expiredCount): void {
                foreach ($bookings as $candidate) {
                    $expired = DB::transaction(function () use ($candidate, $cutoff): bool {
                        $booking = DB::table('bookings')
                            ->where('id', $candidate->id)
                            ->where('status', 'pending_payment')
                            ->where('created_at', '<=', $cutoff)
                            ->lockForUpdate()
                            ->first();

                        if (! $booking) {
                            return false;
                        }

                        DB::table('bookings')->where('id', $booking->id)->update([
                            'status' => 'cancelled',
                            'updated_at' => now(),
                        ]);
                        DB::table('payments')->where('booking_id', $booking->id)
                            ->where('status', 'pending')
                            ->update([
                                'status' => 'failed',
                                'failure_reason' => 'The payment window expired.',
                                'updated_at' => now(),
                            ]);
                        DB::table('notifications')->insert([
                            'id' => (string) Str::uuid(),
                            'user_id' => $booking->user_id,
                            'type' => 'booking',
                            'title' => 'Booking expired',
                            'message' => "Booking {$booking->code} expired because payment was not received. The seat is available again.",
                            'link' => '/student/bookings/'.$booking->id,
                            'is_read' => false,
                            'created_at' => now(),
                            'updated_at' => now(),
                        ]);

                        return true;
                    });

                    if ($expired) {
                        $expiredCount++;
                    }
                }
            });

        $this->info("Expired {$expiredCount} pending booking(s).");

        return self::SUCCESS;
    }
}
