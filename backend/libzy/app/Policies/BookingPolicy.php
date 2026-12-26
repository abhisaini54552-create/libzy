<?php

namespace App\Policies;

use App\Models\Booking;
use App\Models\User;

class BookingPolicy
{
    public function view(User $user, Booking $booking): bool
    {
        return (string) $booking->user_id === (string) $user->getKey();
    }

    public function cancel(User $user, Booking $booking): bool
    {
        return $this->view($user, $booking);
    }
}
