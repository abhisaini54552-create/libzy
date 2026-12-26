# Libzy API

Laravel API for the Libzy frontend. The local API base URL is
`http://localhost:8000/api`; the Angular development origins
`http://localhost:4200`, `http://127.0.0.1:4200`, and
`http://localhost:7700` are allowed by CORS.
Set `FRONTEND_URL` in `.env` to a comma-separated list of the exact frontend
origins (including scheme and port) when using different hosts.

## Local setup

1. Create a MySQL database named `libzy` in MySQL or phpMyAdmin.
2. From this directory, install PHP dependencies and create your environment file:

   ```powershell
   composer install
   Copy-Item .env.example .env
   ```

3. Set `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, and `DB_PASSWORD` in
   `.env` to match your local MySQL setup. Keep `.env` private.
4. Generate the application key and apply database migrations:

   ```powershell
   php artisan key:generate
   php artisan migrate
   php artisan db:seed
   ```

5. Start the API:

   ```powershell
   php artisan serve --host=localhost --port=8000
   ```

6. In another terminal, run the queue worker for booking confirmation emails:

   ```powershell
   php artisan queue:work
   ```

7. Check `http://localhost:8000/api/health`. A successful response is:

   ```json
   {
     "data": {
       "status": "ok"
     },
     "message": "API is running."
   }
   ```

Sanctum bearer-token authentication is available through `auth:sanctum`.
Protected routes can require one or more roles with `role:owner` or
`role:owner,admin`; authenticated routes also reject deactivated accounts.
New users default to the `student` role; the role is not mass assignable.

The demo seeder imports fixtures from `..\..\src\assets\mock-data`, hashes
fixture passwords, and creates the relational records for libraries, plans,
seats, bookings, payments, memberships, reviews, notifications, testimonials,
and study plans/progress.

## API

The frontend-facing API routes are in `routes/api.php`. Authenticated requests
use `Authorization: Bearer <token>`. Public library search returns verified
listings and paginates with `currentPage`, `perPage`, `total`, and `lastPage`.
All endpoint responses use the `{ "data": ..., "message": "..." }` envelope,
except paginated lists, which use `{ "data": [...], "meta": {...} }`.

For Razorpay checkout, set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` in the
private `.env` file. Configure Razorpay webhooks to call
`/api/webhooks/razorpay` for `payment.captured`, `order.paid`, and
`payment.failed`, and set the dashboard's signing secret as
`RAZORPAY_WEBHOOK_SECRET`. Orders and refunds are created server-side; webhook
signatures, checkout signatures, and captured amounts are verified on the
server. Never put any Razorpay secret in the frontend.

Unpaid bookings expire after `BOOKING_EXPIRATION_MINUTES` (30 by default). The
Laravel scheduler runs the expiration command every five minutes; configure
your host scheduler to invoke `php artisan schedule:run` every minute. Membership
expiry and reminder processing runs daily at 02:00. Automatic renewal remains
disabled until recurring payment authorization is integrated.

Account recovery and email verification are available under `/auth`. Student
saved libraries and assistant conversation history are stored per account.
Admin moderation and management routes require an active admin account.
