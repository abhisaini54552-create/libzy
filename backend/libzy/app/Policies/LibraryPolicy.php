<?php

namespace App\Policies;

use App\Models\Library;
use App\Models\User;

class LibraryPolicy
{
    public function manage(User $user, Library $library): bool
    {
        return (string) $library->owner_id === (string) $user->getKey();
    }
}
