<?php

function json_ok(array $data): string {
    return json_encode($data);
}

function json_created(array $data): string {
    return json_encode($data);
}

function json_list(array $rawJsonItems): string {
    return json_raw_list($rawJsonItems);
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
        "message" => "Маршрут не найден",
        "method" => $method,
        "path" => $path
    ]);
}

function html_page(string $title, string $bodyHtml): string {
    return "<!DOCTYPE html><html lang='ru'><head><meta charset='UTF-8'><title>"
        . $title
        . "</title></head><body>"
        . $bodyHtml
        . "</body></html>";
}
