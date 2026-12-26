<?php

namespace App\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class BookingConfirmedNotification extends Notification implements ShouldQueue
{
    use Queueable;

    public function __construct(
        private readonly string $bookingId,
        private readonly string $bookingCode,
        private readonly string $libraryName,
        private readonly string $seatLabel,
    ) {
        $this->afterCommit();
    }

    /**
     * @return array<int, string>
     */
    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        return (new MailMessage)
            ->subject("Booking {$this->bookingCode} confirmed")
            ->greeting('Your library seat is confirmed.')
            ->line("{$this->seatLabel} at {$this->libraryName} is reserved.")
            ->action('View booking', rtrim((string) config('app.frontend_url'), '/').'/student/bookings/'.$this->bookingId)
            ->line('Keep your booking code handy when you arrive.');
    }
}
