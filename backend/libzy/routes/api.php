<?php

use App\Http\Controllers\AccountRecoveryController;
use App\Http\Controllers\AdminController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\BookingController;
use App\Http\Controllers\EmailVerificationController;
use App\Http\Controllers\LibraryController;
use App\Http\Controllers\MembershipController;
use App\Http\Controllers\NotificationController;
use App\Http\Controllers\OwnerController;
use App\Http\Controllers\PaymentController;
use App\Http\Controllers\ReviewController;
use App\Http\Controllers\SeatController;
use App\Http\Controllers\StudentController;
use Illuminate\Support\Facades\Route;

Route::post('/webhooks/razorpay', [PaymentController::class, 'webhook'])->middleware('throttle:120,1');

Route::get('/health', function () {
    return response()->json([
        'data' => ['status' => 'ok'],
        'message' => 'API is running.',
    ]);
});

Route::middleware('throttle:10,1')->group(function () {
    Route::post('/auth/register', [AuthController::class, 'register']);
    Route::post('/auth/login', [AuthController::class, 'login']);
});

Route::middleware('throttle:5,1')->group(function () {
    Route::post('/auth/forgot-password', [AccountRecoveryController::class, 'forgotPassword']);
    Route::post('/auth/reset-password', [AccountRecoveryController::class, 'resetPassword']);
});

Route::get('/auth/email/verify/{id}/{hash}', [EmailVerificationController::class, 'verifySigned'])
    ->middleware('signed')
    ->name('verification.verify');

Route::get('/libraries', [LibraryController::class, 'index']);
Route::get('/libraries/areas', [LibraryController::class, 'areas']);
Route::get('/libraries/id/{id}', [LibraryController::class, 'showById']);
Route::get('/libraries/{id}/reviews', [ReviewController::class, 'indexForLibrary']);
Route::get('/libraries/{slug}', [LibraryController::class, 'showBySlug']);
Route::get('/reviews/testimonials', [ReviewController::class, 'testimonials']);

Route::get('/memberships/plans', [MembershipController::class, 'plans']);

Route::middleware(['auth:sanctum', 'active'])->group(function () {
    Route::post('/auth/logout', [AuthController::class, 'logout']);
    Route::put('/auth/me', [AuthController::class, 'updateProfile']);
    Route::put('/auth/password', [AuthController::class, 'updatePassword']);
    Route::post('/auth/email/verification-notification', [EmailVerificationController::class, 'send'])
        ->middleware('throttle:6,1');
    Route::post('/auth/email/verify', [EmailVerificationController::class, 'verify']);

    Route::post('/reviews/{id}/helpful', [ReviewController::class, 'helpful']);

    Route::get('/notifications', [NotificationController::class, 'index']);
    Route::patch('/notifications/{id}/read', [NotificationController::class, 'read']);
    Route::post('/notifications/read-all', [NotificationController::class, 'readAll']);
    Route::delete('/notifications/{id}', [NotificationController::class, 'delete']);
});

Route::middleware(['auth:sanctum', 'active', 'role:student'])->group(function () {
    Route::post('/libraries/{libraryId}/reviews', [ReviewController::class, 'create']);
    Route::get('/seats', [SeatController::class, 'available']);

    Route::get('/bookings', [BookingController::class, 'index']);
    Route::post('/bookings', [BookingController::class, 'create']);
    Route::get('/bookings/{id}', [BookingController::class, 'show']);
    Route::post('/bookings/{id}/cancel', [BookingController::class, 'cancel']);

    Route::get('/payments', [PaymentController::class, 'index']);
    Route::get('/payments/{id}', [PaymentController::class, 'show']);
    Route::post('/payments/orders', [PaymentController::class, 'createOrder']);
    Route::post('/payments/verify', [PaymentController::class, 'verify']);
    Route::post('/payments/failure', [PaymentController::class, 'failure']);

    Route::get('/memberships', [MembershipController::class, 'index']);
    Route::patch('/memberships/{id}', [MembershipController::class, 'update']);

    Route::get('/students/me/stats', [StudentController::class, 'stats']);
    Route::get('/students/me/study-plan', [StudentController::class, 'studyPlan']);
    Route::put('/students/me/study-plan', [StudentController::class, 'saveStudyPlan']);
    Route::get('/students/me/study-progress', [StudentController::class, 'studyProgress']);
    Route::post('/students/me/study-progress', [StudentController::class, 'addStudyProgress']);
    Route::get('/students/me/saved-libraries', [StudentController::class, 'savedLibraries']);
    Route::post('/students/me/saved-libraries', [StudentController::class, 'saveLibrary']);
    Route::delete('/students/me/saved-libraries/{libraryId}', [StudentController::class, 'removeSavedLibrary']);
    Route::get('/students/me/assistant/conversations', [StudentController::class, 'conversations']);
    Route::put('/students/me/assistant/conversations', [StudentController::class, 'saveConversations']);
});

Route::middleware(['auth:sanctum', 'active', 'role:owner'])->group(function () {
    Route::get('/seats/layout/status', [SeatController::class, 'status']);
    Route::get('/seats/layout', [SeatController::class, 'layout']);
    Route::put('/seats/layout', [SeatController::class, 'updateLayout']);

    Route::post('/reviews/{id}/reply', [ReviewController::class, 'reply']);

    Route::post('/memberships/plans', [MembershipController::class, 'createPlan']);
    Route::put('/memberships/plans/{id}', [MembershipController::class, 'updatePlan']);
    Route::delete('/memberships/plans/{id}', [MembershipController::class, 'deletePlan']);

    Route::get('/owners/me/stats', [OwnerController::class, 'stats']);
    Route::get('/owners/me/libraries', [OwnerController::class, 'libraries']);
    Route::post('/owners/me/libraries', [OwnerController::class, 'createLibrary']);
    Route::put('/owners/me/libraries/{id}', [OwnerController::class, 'updateLibrary']);
    Route::delete('/owners/me/libraries/{id}', [OwnerController::class, 'deleteLibrary']);
    Route::post('/owners/me/uploads', [OwnerController::class, 'upload']);
    Route::get('/owners/me/bookings', [OwnerController::class, 'bookings']);
    Route::get('/owners/me/payments', [OwnerController::class, 'payments']);
    Route::get('/owners/me/memberships', [OwnerController::class, 'memberships']);
    Route::get('/owners/me/students', [OwnerController::class, 'students']);
});

Route::middleware(['auth:sanctum', 'active', 'role:admin'])->group(function () {
    Route::get('/admin/seats/layout/status', [SeatController::class, 'status']);
    Route::get('/admin/seats/layout', [SeatController::class, 'layout']);
    Route::put('/admin/seats/layout', [SeatController::class, 'updateLayout']);

    Route::get('/admin/stats', [AdminController::class, 'stats']);
    Route::get('/admin/libraries', [AdminController::class, 'libraries']);
    Route::patch('/admin/libraries/{id}/approve', [AdminController::class, 'approveLibrary']);
    Route::patch('/admin/libraries/{id}/reject', [AdminController::class, 'rejectLibrary']);
    Route::get('/admin/users', [AdminController::class, 'users']);
    Route::patch('/admin/users/{id}', [AdminController::class, 'updateUser']);
    Route::get('/admin/reviews', [AdminController::class, 'reviews']);
    Route::patch('/admin/reviews/{id}', [AdminController::class, 'updateReview']);
    Route::get('/admin/bookings', [AdminController::class, 'bookings']);
    Route::get('/admin/payments', [AdminController::class, 'payments']);
    Route::get('/admin/reports', [AdminController::class, 'reports']);
});
