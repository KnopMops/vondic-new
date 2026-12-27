<?php

function json_ok(array $data): string {
    return json_encode($data);
}

function json_error(string $code, string $message): string {
    return json_encode([
        "error" => $code,
        "message" => $message
    ]);
}

function json_not_found(string $method, string $path): string {
    return json_encode([
        "error" => "not_found",
        "method" => $method,
        "path" => $path
    ]);
}
