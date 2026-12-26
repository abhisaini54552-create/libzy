<?php

namespace App\Http\Controllers;

use Illuminate\Contracts\Support\Arrayable;
use Illuminate\Database\Query\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

abstract class ApiController extends Controller
{
    protected function success(mixed $data, string $message = 'Request successful.', int $status = 200): JsonResponse
    {
        return response()->json([
            'data' => $this->camelize($data),
            'message' => $message,
        ], $status);
    }

    protected function page(Builder $query, int $perPage = 15): JsonResponse
    {
        $paginator = $query->paginate($perPage);

        return response()->json([
            'data' => $this->camelize($paginator->items()),
            'meta' => [
                'currentPage' => $paginator->currentPage(),
                'perPage' => $paginator->perPage(),
                'total' => $paginator->total(),
                'lastPage' => $paginator->lastPage(),
            ],
        ]);
    }

    /**
     * @param  array<int, mixed>  $items
     */
    protected function pageItems(array $items, Request $request, int $maximumPerPage = 100): JsonResponse
    {
        $page = max(1, (int) $request->query('page', 1));
        $perPage = min($maximumPerPage, max(1, (int) $request->query('per_page', 15)));
        $total = count($items);

        return response()->json([
            'data' => array_slice($items, ($page - 1) * $perPage, $perPage),
            'meta' => [
                'currentPage' => $page,
                'perPage' => $perPage,
                'total' => $total,
                'lastPage' => max(1, (int) ceil($total / $perPage)),
            ],
        ]);
    }

    protected function camelize(mixed $value): mixed
    {
        if ($value instanceof Arrayable) {
            $value = $value->toArray();
        }

        if (is_object($value)) {
            $value = (array) $value;
        }

        if (! is_array($value)) {
            return $value;
        }

        $result = [];
        foreach ($value as $key => $item) {
            $result[is_string($key) ? Str::camel($key) : $key] = $this->camelize($item);
        }

        return $result;
    }
}
