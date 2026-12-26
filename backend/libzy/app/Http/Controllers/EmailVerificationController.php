<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Auth\Events\Verified;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

class EmailVerificationController extends ApiController
{
    public function send(Request $request): JsonResponse
    {
        $user = $request->user();
        if ($user->hasVerifiedEmail()) {
            return $this->success(null, 'Email address is already verified.');
        }

        $user->sendEmailVerificationNotification();

        return $this->success(null, 'Verification email sent.');
    }

    public function verify(Request $request): JsonResponse
    {
        $data = $request->validate([
            'id' => ['required', 'string'],
            'hash' => ['required', 'string'],
        ]);
        $user = $request->user();
        abort_unless((string) $user->id === $data['id'], 403, 'This verification link belongs to another account.');
        abort_unless(hash_equals(sha1($user->getEmailForVerification()), $data['hash']), 403, 'This verification link is invalid.');

        $this->markVerified($user);

        return $this->success(null, 'Email address verified.');
    }

    public function verifySigned(Request $request, string $id, string $hash): RedirectResponse
    {
        abort_unless($request->hasValidSignature(), 403, 'This verification link is invalid or has expired.');
        $user = User::query()->findOrFail($id);
        abort_unless(hash_equals(sha1($user->getEmailForVerification()), $hash), 403, 'This verification link is invalid.');
        $this->markVerified($user);

        return redirect(rtrim((string) config('app.frontend_url'), '/').'/verify-email/'.rawurlencode($id).'/'.rawurlencode($hash));
    }

    private function markVerified(User $user): void
    {
        if (! $user->hasVerifiedEmail()) {
            $user->markEmailAsVerified();
            event(new Verified($user));
        }
    }
}
