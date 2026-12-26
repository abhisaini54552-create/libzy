<?php

namespace App\Policies;

use App\Models\Membership;
use App\Models\User;

class MembershipPolicy
{
    public function update(User $user, Membership $membership): bool
    {
        return (string) $membership->user_id === (string) $user->getKey();
    }
}
