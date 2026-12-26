<?php

namespace App\Policies;

use App\Models\Library;
use App\Models\Review;
use App\Models\User;

class ReviewPolicy
{
    public function reply(User $user, Review $review): bool
    {
        return Library::query()
            ->where('id', $review->library_id)
            ->where('owner_id', $user->getKey())
            ->exists();
    }
}
