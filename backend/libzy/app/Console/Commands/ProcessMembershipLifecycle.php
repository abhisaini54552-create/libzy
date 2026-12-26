<?php

namespace App\Console\Commands;

use App\Models\Membership;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class ProcessMembershipLifecycle extends Command
{
    protected $signature = 'memberships:process-lifecycle';

    protected $description = 'Expire ended memberships and notify students before memberships end';

    public function handle(): int
    {
        $expiredCount = $this->expireMemberships();
        $reminderCount = $this->sendExpiryReminders();
        $this->info("Expired {$expiredCount} membership(s); sent {$reminderCount} expiry reminder(s).");

        return self::SUCCESS;
    }

    private function expireMemberships(): int
    {
        $expiredCount = 0;
        DB::table('memberships')
            ->where('status', 'active')
            ->whereDate('end_date', '<', today())
            ->orderBy('id')
            ->chunkById(100, function ($memberships) use (&$expiredCount): void {
                foreach ($memberships as $candidate) {
                    $expired = DB::transaction(function () use ($candidate): bool {
                        $membership = Membership::query()
                            ->where('id', $candidate->id)
                            ->where('status', 'active')
                            ->whereDate('end_date', '<', today())
                            ->lockForUpdate()
                            ->first();

                        if (! $membership) {
                            return false;
                        }

                        $membership->forceFill([
                            'status' => 'expired',
                            'auto_renew' => false,
                        ])->save();
                        $this->notify(
                            $membership->user_id,
                            'Membership expired',
                            "Your {$membership->duration} membership has expired. Book another plan to continue using your library.",
                            '/student/memberships',
                        );

                        return true;
                    });

                    if ($expired) {
                        $expiredCount++;
                    }
                }
            });

        return $expiredCount;
    }

    private function sendExpiryReminders(): int
    {
        $reminderCount = 0;
        DB::table('memberships')
            ->where('status', 'active')
            ->whereDate('end_date', '>=', today())
            ->whereDate('end_date', '<=', today()->addDays(3))
            ->orderBy('id')
            ->chunkById(100, function ($memberships) use (&$reminderCount): void {
                foreach ($memberships as $candidate) {
                    $sent = DB::transaction(function () use ($candidate): bool {
                        $membership = Membership::query()
                            ->where('id', $candidate->id)
                            ->where('status', 'active')
                            ->whereDate('end_date', '>=', today())
                            ->whereDate('end_date', '<=', today()->addDays(3))
                            ->lockForUpdate()
                            ->first();

                        if (! $membership || DB::table('membership_expiry_reminders')
                            ->where('membership_id', $membership->id)
                            ->where('end_date', $membership->end_date)
                            ->exists()) {
                            return false;
                        }

                        DB::table('membership_expiry_reminders')->insert([
                            'id' => (string) Str::uuid(),
                            'membership_id' => $membership->id,
                            'end_date' => $membership->end_date,
                            'notified_at' => now(),
                            'created_at' => now(),
                            'updated_at' => now(),
                        ]);
                        $this->notify(
                            $membership->user_id,
                            'Membership expires soon',
                            "Your {$membership->duration} membership expires on {$membership->end_date}. Book another plan to continue using your library.",
                            '/student/memberships',
                        );

                        return true;
                    });

                    if ($sent) {
                        $reminderCount++;
                    }
                }
            });

        return $reminderCount;
    }

    private function notify(string $userId, string $title, string $message, string $link): void
    {
        DB::table('notifications')->insert([
            'id' => (string) Str::uuid(),
            'user_id' => $userId,
            'type' => 'membership',
            'title' => $title,
            'message' => $message,
            'link' => $link,
            'is_read' => false,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }
}
