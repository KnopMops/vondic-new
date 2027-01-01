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

function xss_clean(string $s): string {
    $out = str_replace("&", "&amp;", $s);
    $out = str_replace("<", "&lt;", $out);
    $out = str_replace(">", "&gt;", $out);
    $out = str_replace("\"", "&quot;", $out);
    return str_replace("'", "&#39;", $out);
}

function html_page(string $title, string $bodyHtml): string {
    return "<!DOCTYPE html><html lang='ru'><head><meta charset='UTF-8'><title>"
        . xss_clean($title)
        . "</title></head><body>"
        . $bodyHtml
        . "</body></html>";
}

// VPHP Framework v2.0 — HTTP Status-Aware Response Helpers (Laravel/Symfony style)
function res_json(int $status, array $data): string {
    return http_response($status, "application/json; charset=utf-8", json_encode($data));
}

function res_ok(array $data): string {
    return res_json(200, $data);
}

function res_created(array $data): string {
    return res_json(201, $data);
}

function res_no_content(): string {
    return http_response(204, "text/plain; charset=utf-8", "");
}

function res_bad_request(string $message): string {
    return res_json(400, ["error" => "bad_request", "message" => $message]);
}

function res_unauthorized(string $message = "Требуется авторизация"): string {
    return res_json(401, ["error" => "unauthorized", "message" => $message]);
}

function res_forbidden(string $message = "Доступ запрещён"): string {
    return res_json(403, ["error" => "forbidden", "message" => $message]);
}

function res_not_found(string $message = "Не найдено"): string {
    return res_json(404, ["error" => "not_found", "message" => $message]);
}

function res_unprocessable(string $message): string {
    return res_json(422, ["error" => "validation_failed", "message" => $message]);
}

function res_html(string $html, int $status = 200): string {
    return http_response($status, "text/html; charset=utf-8", $html);
}

function res_text(string $text, int $status = 200): string {
    return http_response($status, "text/plain; charset=utf-8", $text);
}

function res_sse(string $eventsPayload): string {
    return sse_response($eventsPayload);
}

function res_stream(array $chunks, string $contentType = "text/plain; charset=utf-8"): string {
    return stream_response($chunks, $contentType);
}
