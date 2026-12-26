<?php

namespace App\Providers;

use App\Models\Booking;
use App\Models\Library;
use App\Models\Membership;
use App\Models\Payment;
use App\Models\Review;
use App\Models\User;
use App\Policies\BookingPolicy;
use App\Policies\LibraryPolicy;
use App\Policies\MembershipPolicy;
use App\Policies\PaymentPolicy;
use App\Policies\ReviewPolicy;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        Gate::policy(Booking::class, BookingPolicy::class);
        Gate::policy(Library::class, LibraryPolicy::class);
        Gate::policy(Membership::class, MembershipPolicy::class);
        Gate::policy(Payment::class, PaymentPolicy::class);
        Gate::policy(Review::class, ReviewPolicy::class);

        ResetPassword::createUrlUsing(
            fn (User $user, string $token): string => rtrim((string) config('app.frontend_url'), '/')
                .'/auth/reset-password?'.http_build_query(['email' => $user->email, 'token' => $token]),
        );
    }
}
