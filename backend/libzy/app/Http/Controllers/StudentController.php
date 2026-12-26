<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class StudentController extends ApiController
{
    public function stats(Request $request): JsonResponse
    {
        $userId = $request->user()->id;
        $memberships = DB::table('memberships')->where('user_id', $userId)->where('status', 'active')->count();
        $bookings = DB::table('bookings')->where('user_id', $userId)
            ->whereIn('status', ['pending_payment', 'confirmed'])
            ->whereDate('start_date', '>=', today())->count();
        $hours = (float) DB::table('study_progress')->where('user_id', $userId)
            ->whereBetween('date', [now()->startOfWeek()->toDateString(), today()->toDateString()])
            ->sum('hours');

        return $this->success([
            ['id' => 'active-memberships', 'label' => 'Active memberships', 'value' => $memberships, 'format' => 'number', 'icon' => 'workspace_premium', 'tone' => 'primary'],
            ['id' => 'upcoming-bookings', 'label' => 'Upcoming bookings', 'value' => $bookings, 'format' => 'number', 'icon' => 'event_upcoming', 'tone' => 'accent'],
            ['id' => 'study-hours', 'label' => 'Study hours this week', 'value' => $hours, 'format' => 'number', 'icon' => 'schedule', 'tone' => 'success', 'suffix' => 'hrs'],
            ['id' => 'saved-libraries', 'label' => 'Saved libraries', 'value' => DB::table('saved_libraries')->where('user_id', $userId)->count(), 'format' => 'number', 'icon' => 'favorite', 'tone' => 'warning'],
        ]);
    }

    public function studyPlan(Request $request): JsonResponse
    {
        $userId = $request->user()->id;
        $plan = DB::table('study_plans')->where('user_id', $userId)->first();
        if (! $plan) {
            return $this->success([
                'id' => (string) $userId,
                'userId' => (string) $userId,
                'subjects' => [
                    ['id' => 'sub-history', 'name' => 'History', 'weeklyHours' => 5, 'priority' => 'high', 'color' => '#2563EB'],
                    ['id' => 'sub-geography', 'name' => 'Geography', 'weeklyHours' => 5, 'priority' => 'medium', 'color' => '#0D9488'],
                    ['id' => 'sub-aptitude', 'name' => 'Aptitude', 'weeklyHours' => 5, 'priority' => 'medium', 'color' => '#9333EA'],
                ],
                'goals' => [
                    ['id' => 'goal-week', 'title' => 'Study 25 hours this week', 'kind' => 'weekly-hours', 'target' => 25],
                ],
                'settings' => [
                    'dailyHours' => 6,
                    'startTime' => '08:00',
                    'restDay' => 'sun',
                    'blockMinutes' => 60,
                    'breakMinutes' => 10,
                ],
                'weeks' => (object) [],
            ]);
        }

        return $this->success([
            'id' => (string) $plan->id,
            'userId' => (string) $plan->user_id,
            'subjects' => json_decode($plan->subjects ?? '[]', true) ?: [],
            'goals' => json_decode($plan->goals ?? '[]', true) ?: [],
            'settings' => json_decode($plan->settings ?? '{}', true) ?: [],
            'weeks' => json_decode($plan->weeks ?? '{}', true) ?: (object) [],
        ]);
    }

    public function saveStudyPlan(Request $request): JsonResponse
    {
        $data = $request->validate([
            'subjects' => ['required', 'array'],
            'goals' => ['required', 'array'],
            'settings' => ['required', 'array'],
            'settings.dailyHours' => ['required', 'numeric', 'min:1', 'max:24'],
            'settings.startTime' => ['required', 'date_format:H:i'],
            'settings.restDay' => ['nullable', 'in:mon,tue,wed,thu,fri,sat,sun'],
            'settings.blockMinutes' => ['required', 'integer', 'between:15,180'],
            'settings.breakMinutes' => ['required', 'integer', 'between:0,60'],
            'weeks' => ['required', 'array'],
        ]);
        $userId = (string) $request->user()->id;
        DB::table('study_plans')->updateOrInsert(
            ['user_id' => $userId],
            [
                'id' => $userId,
                'subjects' => json_encode($data['subjects'], JSON_THROW_ON_ERROR),
                'goals' => json_encode($data['goals'], JSON_THROW_ON_ERROR),
                'settings' => json_encode($data['settings'], JSON_THROW_ON_ERROR),
                'weeks' => json_encode($data['weeks'], JSON_THROW_ON_ERROR),
                'created_at' => now(),
                'updated_at' => now(),
            ],
        );

        return $this->studyPlan($request);
    }

    public function studyProgress(Request $request): JsonResponse
    {
        $userId = (string) $request->user()->id;
        $plan = DB::table('study_plans')->where('user_id', $userId)->first();

        return $this->success([
            'userId' => $userId,
            'weeklyGoalHours' => (int) ($plan->weekly_goal_hours ?? 25),
            'sessions' => DB::table('study_progress')->where('user_id', $userId)->orderBy('date')
                ->get()->map(fn (object $row) => ['date' => $row->date, 'hours' => (float) $row->hours]),
        ]);
    }

    public function addStudyProgress(Request $request): JsonResponse
    {
        $data = $request->validate([
            'date' => ['required', 'date_format:Y-m-d', 'before_or_equal:today'],
            'hours' => ['required', 'numeric', 'between:-24,24', 'not_in:0'],
        ]);
        $userId = (string) $request->user()->id;

        DB::transaction(function () use ($userId, $data): void {
            $existing = DB::table('study_progress')
                ->where('user_id', $userId)
                ->where('date', $data['date'])
                ->lockForUpdate()
                ->first();
            $hours = round((float) ($existing->hours ?? 0) + (float) $data['hours'], 2);
            abort_if($hours < 0, 422, 'Study progress cannot be negative.');

            if ($existing) {
                DB::table('study_progress')->where('id', $existing->id)->update([
                    'hours' => $hours,
                    'updated_at' => now(),
                ]);
            } else {
                DB::table('study_progress')->insert([
                    'id' => 'study-'.substr(hash('sha256', $userId.'|'.$data['date']), 0, 40),
                    'user_id' => $userId,
                    'date' => $data['date'],
                    'hours' => $hours,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            }
        });

        return $this->success(null, 'Study progress updated.');
    }

    public function savedLibraries(Request $request): JsonResponse
    {
        return $this->success(DB::table('saved_libraries')
            ->where('user_id', $request->user()->id)
            ->orderBy('created_at')
            ->pluck('library_id')
            ->map(fn ($id) => (string) $id));
    }

    public function saveLibrary(Request $request): JsonResponse
    {
        $data = $request->validate(['library_id' => ['required', 'string', 'exists:libraries,id']]);
        $isPublic = DB::table('libraries')->where('id', $data['library_id'])->where('is_verified', true)->exists();
        abort_unless($isPublic, 404, 'Library not found.');

        DB::table('saved_libraries')->insertOrIgnore([
            'id' => (string) Str::uuid(),
            'user_id' => $request->user()->id,
            'library_id' => $data['library_id'],
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return $this->success((string) $data['library_id'], 'Library saved.');
    }

    public function removeSavedLibrary(Request $request, string $libraryId): JsonResponse
    {
        $deleted = DB::table('saved_libraries')
            ->where('user_id', $request->user()->id)
            ->where('library_id', $libraryId)
            ->delete();
        abort_if(! $deleted, 404, 'Saved library not found.');

        return $this->success(null, 'Library removed from saved list.');
    }

    public function conversations(Request $request): JsonResponse
    {
        return $this->success($request->user()->assistant_conversations ?? []);
    }

    public function saveConversations(Request $request): JsonResponse
    {
        $data = $request->validate([
            'conversations' => ['required', 'array', 'max:20'],
            'conversations.*.id' => ['required', 'string', 'max:100'],
            'conversations.*.title' => ['required', 'string', 'max:100'],
            'conversations.*.updatedAt' => ['required', 'date'],
            'conversations.*.messages' => ['required', 'array', 'max:100'],
            'conversations.*.messages.*.id' => ['required', 'string', 'max:100'],
            'conversations.*.messages.*.role' => ['required', 'in:user,assistant'],
            'conversations.*.messages.*.content' => ['required', 'string', 'max:20000'],
            'conversations.*.messages.*.createdAt' => ['required', 'date'],
            'conversations.*.messages.*.source' => ['sometimes', 'in:ai,demo,error'],
        ]);

        $request->user()->forceFill(['assistant_conversations' => $data['conversations']])->save();

        return $this->success($request->user()->fresh()->assistant_conversations ?? [], 'Chat history saved.');
    }
}
