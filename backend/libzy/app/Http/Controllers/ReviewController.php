<?php

namespace App\Http\Controllers;

use App\Models\Review;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Str;

class ReviewController extends ApiController
{
    public function indexForLibrary(string $libraryId): JsonResponse
    {
        abort_unless(DB::table('libraries')->where('id', $libraryId)->exists(), 404, 'Library not found.');

        $reviews = DB::table('reviews as r')
            ->join('users as u', 'u.id', '=', 'r.user_id')
            ->where('r.library_id', $libraryId)
            ->where('r.status', 'published')
            ->orderByDesc('r.created_at')
            ->select('r.*', 'u.name as user_name')
            ->get()
            ->map(fn (object $review) => $this->reviewPayload($review))
            ->all();

        return $this->success($reviews);
    }

    public function testimonials(): JsonResponse
    {
        return $this->success(DB::table('testimonials')->orderBy('id')->get()->map(fn (object $row) => [
            'id' => (string) $row->id,
            'name' => $row->name,
            'role' => $row->role,
            'city' => $row->city,
            'rating' => (int) $row->rating,
            'quote' => $row->quote,
        ]));
    }

    public function helpful(Request $request, string $id): JsonResponse
    {
        $review = DB::table('reviews')->where('id', $id)->where('status', 'published')->first();
        abort_if(! $review, 404, 'Review not found.');

        DB::transaction(function () use ($request, $id): void {
            $review = DB::table('reviews')->where('id', $id)->lockForUpdate()->first();
            $inserted = DB::table('review_helpful_votes')->insertOrIgnore([
                'id' => (string) Str::uuid(),
                'review_id' => $id,
                'user_id' => $request->user()->id,
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            if ($inserted) {
                DB::table('reviews')->where('id', $id)->increment('helpful_count');
            }
        });

        return $this->success(null, 'Thank you for your feedback.');
    }

    public function create(Request $request, string $libraryId): JsonResponse
    {
        $data = $request->validate([
            'rating' => ['required', 'integer', 'between:1,5'],
            'title' => ['required', 'string', 'min:2', 'max:255'],
            'comment' => ['required', 'string', 'min:20', 'max:5000'],
        ]);
        $library = DB::table('libraries')->where('id', $libraryId)->first();
        abort_if(! $library, 404, 'Library not found.');

        $alreadyReviewed = DB::table('reviews')
            ->where('library_id', $libraryId)
            ->where('user_id', $request->user()->id)
            ->where('status', '!=', 'removed')
            ->exists();
        abort_if($alreadyReviewed, 422, 'You have already reviewed this library.');

        $id = (string) Str::uuid();
        DB::table('reviews')->insert([
            'id' => $id,
            'library_id' => $libraryId,
            'user_id' => $request->user()->id,
            'rating' => $data['rating'],
            'title' => $data['title'],
            'comment' => $data['comment'],
            'status' => 'pending',
            'helpful_count' => 0,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return $this->success($this->reviewById($id), 'Review submitted for moderation.');
    }

    public function reply(Request $request, string $id): JsonResponse
    {
        $data = $request->validate(['message' => ['required', 'string', 'min:1', 'max:5000']]);
        $review = Review::query()->find($id);
        abort_if(! $review, 404, 'Review not found.');
        Gate::authorize('reply', $review);

        DB::table('reviews')->where('id', $id)->update([
            'owner_reply' => $data['message'],
            'owner_replied_at' => now(),
            'updated_at' => now(),
        ]);

        return $this->success($this->reviewById($id), 'Reply published.');
    }

    /**
     * @return array<string, mixed>|null
     */
    private function reviewById(string $id): ?array
    {
        $review = DB::table('reviews as r')
            ->join('users as u', 'u.id', '=', 'r.user_id')
            ->where('r.id', $id)
            ->select('r.*', 'u.name as user_name')
            ->first();

        return $review ? $this->reviewPayload($review) : null;
    }

    /**
     * @return array<string, mixed>
     */
    private function reviewPayload(object $review): array
    {
        $reply = $review->owner_reply === null ? null : [
            'message' => $review->owner_reply,
            'createdAt' => $review->owner_replied_at,
        ];

        return [
            'id' => (string) $review->id,
            'libraryId' => (string) $review->library_id,
            'userId' => (string) $review->user_id,
            'userName' => $review->user_name,
            'rating' => (int) $review->rating,
            'title' => $review->title,
            'comment' => $review->comment,
            'createdAt' => $review->created_at,
            'helpfulCount' => (int) $review->helpful_count,
            'status' => $review->status,
            'ownerReply' => $reply,
        ];
    }
}
