<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class NotificationController extends ApiController
{
    public function index(Request $request): JsonResponse
    {
        return $this->success(DB::table('notifications')
            ->where('user_id', $request->user()->id)
            ->orderByDesc('created_at')
            ->get()
            ->map(fn (object $notification) => [
                'id' => (string) $notification->id,
                'userId' => (string) $notification->user_id,
                'type' => $notification->type,
                'title' => $notification->title,
                'message' => $notification->message,
                'link' => $notification->link,
                'createdAt' => date(DATE_ATOM, strtotime($notification->created_at)),
                'read' => (bool) $notification->is_read,
            ]));
    }

    public function read(Request $request, string $id): JsonResponse
    {
        $notification = DB::table('notifications')->where('id', $id)->first();
        abort_if(! $notification, 404, 'Notification not found.');
        abort_unless($notification->user_id === $request->user()->id, 403, 'You cannot update this notification.');
        DB::table('notifications')->where('id', $id)->update(['is_read' => true, 'updated_at' => now()]);

        return $this->success(null, 'Notification marked as read.');
    }

    public function readAll(Request $request): JsonResponse
    {
        DB::table('notifications')->where('user_id', $request->user()->id)
            ->where('is_read', false)->update(['is_read' => true, 'updated_at' => now()]);

        return $this->success(null, 'Notifications marked as read.');
    }

    public function delete(Request $request, string $id): JsonResponse
    {
        $notification = DB::table('notifications')->where('id', $id)->first();
        abort_if(! $notification, 404, 'Notification not found.');
        abort_unless($notification->user_id === $request->user()->id, 403, 'You cannot delete this notification.');
        DB::table('notifications')->where('id', $id)->delete();

        return $this->success(null, 'Notification deleted.');
    }
}
