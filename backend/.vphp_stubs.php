<?php
/**
 * VPHP v1.0.0 Native Runtime Stubs for IDE (VS Code / Intelephense / PHPStorm).
 *
 * NOTE: This file is NEVER required by backend/index.php and is NOT compiled by vphpc.
 * It exists solely so PHP IDE static analyzers recognize all native VPHP C++20 builtins
 * with full parameter/return types and autocomplete (zero false-positive red errors).
 */

if (false) {
    // --- Core / Strings / Conversion ---
    function to_int(string|int|float $val): int { return 0; }
    function to_string(mixed $val): string { return ""; }
    function str_after(string $str, string $prefix): string { return ""; }
    function path_clean(string $path): string { return ""; }
    function query_get(string $path, string $key): string { return ""; }
    function now_ms(): int { return 0; }
    function gen_id(string $prefix = "id"): string { return ""; }
    function gen_code_6(): string { return ""; }
    function hash_str(string $input): string { return ""; }
    function sanitize_text(string $text): string { return ""; }
    function safe_url(string $url): string { return ""; }

    // --- Config & Environment ---
    function cfg(string $key): string { return ""; }
    function env_load(string $path): bool { return true; }
    function env_get(string $key): string { return ""; }
    function env_int(string $key): int { return 0; }

    // --- Structured Logger ---
    function log_debug(string $msg): void {}
    function log_info(string $msg): void {}
    function log_warn(string $msg): void {}
    function log_error(string $msg): void {}
    function log_security(string $msg): void {}

    // --- JSON ---
    function json_get_path(string $json, string $path): string { return ""; }
    function json_raw_list(array $items): string { return "[]"; }

    // --- Crypto, JWT, Argon2id, VProto AEAD ---
    function sha256_hex(string $data): string { return ""; }
    function base64url_encode(string $data): string { return ""; }
    function base64url_decode(string $data): string { return ""; }
    function jwt_sign(string $payloadJson, string $secret): string { return ""; }
    function jwt_verify(string $token, string $secret): string { return ""; }
    function argon2_hash(string $password, string $salt = ""): string { return ""; }
    function argon2id_native_hash(string $password, string $salt = ""): string { return ""; }
    function password_verify_hash(string $password, string $storedHash): bool { return false; }
    function vproto_encrypt(string $plaintext, string $key): string { return ""; }
    function vproto_decrypt(string $ciphertext, string $key): string { return ""; }
    function vproto_decrypt_json(string $json, string $key): string { return ""; }

    // --- Sharded LRU Cache ---
    function cache_set(string $key, string $val, int $ttlSec = 60): void {}
    function cache_get(string $key): string { return ""; }
    function cache_del(string $key): void {}

    // --- PostgreSQL Native Wire Protocol Pool (v2.4.0: TLS SSLRequest + 2..64 Pool) ---
    function pg_connect(string $host, int $port, string $user, string $pass, string $db): bool { return true; }
    function pg_set_pool_size(int $size): void {}
    function pg_set_sslmode(string $mode, string $rootCert = ""): void {}
    function pg_pool_stats(): string { return "{}"; }
    function pg_last_error(): string { return ""; }
    function pg_ident(string $ident): string { return ""; }
    function pg_escape(string $val): string { return ""; }
    function pg_query_json(string $sql): string { return "[]"; }
    function pg_exec_params(string $sql, array $params): string { return "[]"; }

    // --- Native HTTP (epoll/WSAPoll + TLS 1.2/1.3 + HTTP/2 ALPN + Auto-TLS ACME v2) & WebSocket (ws/wss) ---
    function vphp_http_serve(int $port, string $handlerFn): void {}
    function vphp_http_serve_tls(int $port, string $handlerFn, string $certPath, string $keyPath): void {}
    function http_enable_tls(string $certPath, string $keyPath): void {}
    function http_enable_auto_tls(string $domain, string $email = "", string $directoryUrl = ""): void {}
    function http_generate_self_signed_cert(string $domain, string $certPath, string $keyPath): bool { return false; }
    function acme_set_challenge(string $token, string $keyAuth): void {}
    function acme_get_challenge(string $token): string { return ""; }
    function acme_del_challenge(string $token): void {}
    function ws_start(int $port): void {}
    function ws_start_tls(int $port, string $certPath = "", string $keyPath = ""): void {}
    function ws_broadcast(string $jsonPayload): void {}
    function ws_online_users(): string { return "[]"; }

    // --- Thread-Safe Request Context & Tracker ---
    function req_client_ip(): string { return ""; }
    function req_user_agent(): string { return ""; }
    function req_api_key(): string { return ""; }
    function req_auth_token(): string { return ""; }
    function req_device(): string { return ""; }
    function req_browser(): string { return ""; }
    function is_private_ip(string $ip): bool { return false; }
    function geoip_lookup(string $ip): string { return "{}"; }

    // --- Network, Mail, Kafka Broker, Link Preview, KV Store ---
    function mail_send(string $to, string $subject, string $body): bool { return true; }
    function kafka_publish(string $topic, string $key, string $payload): bool { return true; }
    function kafka_status(): string { return "{}"; }
    function http_get(string $url): string { return ""; }
    function http_post_json(string $url, string $jsonBody): string { return ""; }
    function link_preview_fetch(string $url): string { return "{}"; }
    function kv_set(string $key, string $val): void {}
    function kv_get(string $key): string { return ""; }
    function kv_push(string $listKey, string $item): void {}
    function kv_list(string $listKey): array { return []; }
    function kv_del(string $key): void {}
    function kv_keys(string $prefix): array { return []; }
    function kv_search(string $prefix, string $query): array { return []; }
    function kv_save(string $filepath): bool { return true; }
    function kv_load(string $filepath): bool { return true; }

    // --- VPHP v1.2.0 KPHP-Grade Core, Async Futures, Request Arena & Binary Crypto ---
    function ord(string $char): int { return 0; }
    function chr(int $code): string { return ""; }
    function bin2hex(string $bin): string { return ""; }
    function hex2bin(string $hex): string { return ""; }
    function base64_encode(string $data): string { return ""; }
    function base64_decode(string $data): string { return ""; }
    function sha1_hex(string $data): string { return ""; }
    function hmac_sha1_hex(string $data, string $key): string { return ""; }
    function json_parse(string $json): mixed { return null; }
    function json_stringify(mixed $val): string { return ""; }
    function val_get(mixed $val, string $key): mixed { return null; }
    function val_str(mixed $val): string { return ""; }
    function val_int(mixed $val): int { return 0; }
    function fork(callable $fn): int { return 0; }
    function wait(int $futureId): string { return ""; }
    function wait_all(array $futureIds): array { return []; }
    function http_get_async(string $url): int { return 0; }
    function http_post_json_async(string $url, string $jsonBody): int { return 0; }
    function arena_reset(): void {}
    function arena_used_bytes(): int { return 0; }
    function arena_peak_bytes(): int { return 0; }
    function arena_alloc_str(string $s): string { return ""; }
    function php_backtrace(): string { return ""; }
    function shutdown_requested(): bool { return false; }

    // --- VPHP v1.3.0: Higher-Order Array, Regex & Test Assertion Stdlib ---
    function array_map(callable $fn, array $arr): array { return []; }
    function array_filter(array $arr, callable $fn): array { return []; }
    function array_reduce(array $arr, callable $fn, mixed $initial): mixed { return $initial; }
    function array_key_exists(string $key, array $arr): bool { return false; }
    function preg_match(string $pattern, string $subject): int { return 0; }
    function preg_replace(string $pattern, string $replacement, string $subject): string { return ""; }
    function assert_eq(mixed $actual, mixed $expected, string $msg = ""): void {}
    function assert_true(bool $cond, string $msg = ""): void {}

    // --- VPHP v2.4.0: Pooled Redis TLS Client, Universal HTTP Client & Native SQLite3/PG PDO ---
    function redis_set_pool_size(int $size): void {}
    function redis_connect(string $host = "127.0.0.1", int $port = 6379, string $password = "", int $db = 0, bool $useTls = false): bool { return false; }
    function redis_close(): void {}
    function redis_ping(): bool { return false; }
    function redis_pool_stats(): string { return "{}"; }
    function redis_cmd(array $args): string { return ""; }
    function redis_pipeline(array $commands): array { return []; }
    function redis_incr_expire(string $key, int $ttlSec): int { return 0; }
    function redis_mget(array $keys): array { return []; }
    function redis_get(string $key): string { return ""; }
    function redis_set(string $key, string $val, int $ttlSec = 0): bool { return false; }
    function redis_del(string $key): int { return 0; }
    function redis_exists(string $key): bool { return false; }
    function redis_incr(string $key): int { return 0; }
    function redis_expire(string $key, int $ttlSec): bool { return false; }
    function redis_hget(string $key, string $field): string { return ""; }
    function redis_hset(string $key, string $field, string $val): int { return 0; }
    function redis_lpush(string $key, string $val): int { return 0; }
    function redis_rpop(string $key): string { return ""; }
    function redis_publish(string $channel, string $message): int { return 0; }
    function redis_resp_roundtrip_test(string $rawResp): string { return ""; }
    function http_request(string $method, string $url, array $headers = [], string $body = "", int $timeoutMs = 15000): array { return []; }
    function http_request_async(string $method, string $url, array $headers = [], string $body = "", int $timeoutMs = 15000): int { return 0; }
    function pdo_connect(string $dsn, string $user = "", string $pass = ""): string { return ""; }
    function pdo_exec(string $connId, string $sql, array $params = []): int { return 0; }
    function pdo_query(string $connId, string $sql, array $params = []): string { return "[]"; }
    function pdo_query_one(string $connId, string $sql, array $params = []): array { return []; }
    function pdo_begin(string $connId): bool { return false; }
    function pdo_commit(string $connId): bool { return false; }
    function pdo_rollback(string $connId): bool { return false; }
    function pdo_last_insert_id(string $connId): int { return 0; }
    function pdo_error(string $connId): string { return ""; }
    function pdo_driver(string $connId): string { return ""; }
    function pdo_close(string $connId): void {}
    function file_exists(string $path): bool { return false; }
    function is_dir(string $path): bool { return false; }
    function mkdir_p(string $path): bool { return false; }
    function unlink(string $path): bool { return false; }
    function file_get_contents(string $path): string { return ""; }
    function file_put_contents(string $path, string $data): int { return 0; }

    // --- VPHP v1.5.0: Gzip Compression, SSE/Streaming, Custom HTTP Responses & Prometheus Metrics ---
    function gzip_compress(string $data): string { return ""; }
    function gzip_decompress(string $gz): string { return ""; }
    function http_set_gzip(bool $enabled): void {}
    function http_enable_metrics(bool $enabled = true): void {}
    function metrics_inc(string $name, int $delta = 1): void {}
    function metrics_gauge(string $name, float $value): void {}
    function metrics_observe_ms(string $name, float $ms): void {}
    function metrics_export_prometheus(): string { return ""; }
    function sse_event(string $event, string $data, string $id = ""): string { return ""; }
    function sse_response(string $eventsPayload): string { return ""; }
    function stream_response(array $chunks, string $contentType = "text/plain; charset=utf-8"): string { return ""; }
    function http_response(int $statusCode, string $contentType, string $body): string { return ""; }
    function strval(mixed $v): string { return ""; }
    function intval(mixed $v): int { return 0; }
    function floatval(mixed $v): float { return 0.0; }
    function boolval(mixed $v): bool { return false; }
    function intdiv(int $a, int $b): int { return 0; }
}
