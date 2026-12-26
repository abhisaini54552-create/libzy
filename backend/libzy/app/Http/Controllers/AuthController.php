<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rules\Password;

class AuthController extends ApiController
{
    public function register(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'email', 'max:255', 'unique:users,email'],
            'phone' => ['required', 'string', 'max:30'],
            'city' => ['required', 'string', 'max:100'],
            'password' => ['required', 'confirmed', Password::defaults()],
            'role' => ['sometimes', 'in:student,owner'],
        ]);

        $user = User::query()->create([
            'name' => $data['name'],
            'email' => $data['email'],
            'phone' => $data['phone'],
            'city' => $data['city'],
            'password' => $data['password'],
        ]);
        $user->forceFill(['role' => $data['role'] ?? 'student'])->save();

        return $this->sessionResponse($user, 'Account created.', 201);
    }

    public function login(Request $request): JsonResponse
    {
        $data = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
        ]);

        $user = User::query()->where('email', $data['email'])->first();
        if (! $user || ! $user->active || ! Hash::check($data['password'], $user->password)) {
            return response()->json(['message' => 'Invalid email or password.'], 401);
        }

        return $this->sessionResponse($user, 'Signed in.');
    }

    public function logout(Request $request): JsonResponse
    {
        $request->user()->currentAccessToken()?->delete();

        return $this->success(null, 'Signed out.');
    }

    public function updateProfile(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'phone' => ['nullable', 'string', 'max:30'],
            'city' => ['nullable', 'string', 'max:100'],
            'preferences' => ['sometimes', 'array'],
            'preferences.targetExam' => ['nullable', 'string', 'max:100'],
            'preferences.preferredSlot' => ['nullable', 'in:full-day,morning,afternoon,evening'],
        ]);

        $user = $request->user();
        $user->fill($data)->save();

        return $this->success($this->userPayload($user->fresh()), 'Profile updated.');
    }

    public function updatePassword(Request $request): JsonResponse
    {
        $data = $request->validate([
            'current_password' => ['required', 'current_password'],
            'password' => ['required', 'confirmed', Password::defaults()],
        ]);

        $request->user()->update(['password' => $data['password']]);

        return $this->success(null, 'Password updated.');
    }

    private function sessionResponse(User $user, string $message, int $status = 200): JsonResponse
    {
        $expiresAt = now()->addHours(12);
        $token = $user->createToken('web', ['*'], $expiresAt)->plainTextToken;

        return $this->success([
            'user' => $this->userPayload($user),
            'token' => $token,
            'expiresAt' => $expiresAt->toISOString(),
        ], $message, $status);
    }

    /**
     * @return array<string, mixed>
     */
    private function userPayload(User $user): array
    {
        return [
            'id' => (string) $user->id,
            'name' => $user->name,
            'email' => $user->email,
            'phone' => $user->phone ?? '',
            'city' => $user->city ?? '',
            'role' => $user->role,
            'avatarUrl' => $user->avatar,
            'preferences' => $user->preferences ?? [],
            'emailVerifiedAt' => $user->email_verified_at?->toISOString(),
            'active' => (bool) $user->active,
            'createdAt' => $user->created_at?->toISOString(),
        ];
    }
}
