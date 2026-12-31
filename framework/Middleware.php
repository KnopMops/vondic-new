<?php

// VPHP Framework v2.0 — Middleware, Rate Limiter, Service Container & Event Bus

function mw_rate_limit(string $bucketKey, int $maxPerMin = 60): bool {
    return rate_limit_allow($bucketKey, $maxPerMin);
}

function mw_rate_limit_response(string $bucketKey, int $maxPerMin = 60): string {
    if (!rate_limit_allow($bucketKey, $maxPerMin)) {
        return http_response(429, "application/json; charset=utf-8", json_encode([
            "error" => "too_many_requests",
            "message" => "Слишком много запросов. Повторите позже."
        ]));
    }
    return "";
}

function container_set(string $key, string $val): void {
    cache_set("vphp_di:" . $key, $val, 86400);
}

function container_get(string $key, string $defaultVal = ""): string {
    $v = cache_get("vphp_di:" . $key);
    return ($v !== "") ? $v : $defaultVal;
}

function event_emit(string $eventName, string $payloadJson = "{}"): void {
    metrics_inc("vphp_event_" . $eventName);
    cache_set("vphp_last_event:" . $eventName, $payloadJson, 3600);
}

function event_last(string $eventName): string {
    return cache_get("vphp_last_event:" . $eventName);
}
