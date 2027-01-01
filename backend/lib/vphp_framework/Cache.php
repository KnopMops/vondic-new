<?php

// VPHP v2.4.0 Pooled Redis TLS Client + Single-RTT Pipelining with automatic LRU fallback
function vondic_redis_init(): bool {
    $host = trim(env_get("REDIS_HOST"));
    if ($host === "") {
        return false;
    }
    $port = env_int("REDIS_PORT");
    if ($port === 0) {
        $port = 6379;
    }
    $poolSize = env_int("REDIS_POOL_SIZE");
    if ($poolSize < 2) {
        $poolSize = 16;
    }
    redis_set_pool_size($poolSize);

    $tlsEnv = strtolower(trim(env_get("REDIS_TLS")));
    $useTls = ($tlsEnv === "true" || $tlsEnv === "1");
    $pass = env_get("REDIS_PASSWORD");
    $db = env_int("REDIS_DB");
    $ok = redis_connect($host, $port, $pass, $db, $useTls);
    if ($ok) {
        cache_set("__vondic_redis_ready", "1", 86400);
        log_info("Подключено к пулу Redis (" . $host . ":" . strval($port) . ", stats=" . redis_pool_stats() . ") — кэш, сессии и DoS/DDoS лимиты активны");
        return true;
    }
    cache_set("__vondic_redis_ready", "0", 60);
    log_warn("Redis недоступен (" . $host . ":" . strval($port) . "), используется встроенный LRU-кэш");
    return false;
}

function vondic_redis_ready(): bool {
    return cache_get("__vondic_redis_ready") === "1";
}

function rcache_set(string $key, string $value, int $ttlSec): void {
    cache_set($key, $value, $ttlSec);
    if (vondic_redis_ready()) {
        redis_set("vondic:" . $key, $value, $ttlSec);
    }
}

function rcache_get(string $key): string {
    $local = cache_get($key);
    if ($local !== "") {
        return $local;
    }
    if (vondic_redis_ready()) {
        $rv = redis_get("vondic:" . $key);
        if ($rv !== "") {
            cache_set($key, $rv, 60);
            return $rv;
        }
    }
    return "";
}

function rcache_mget(array $keys): array {
    if (count($keys) === 0) {
        return [];
    }
    if (vondic_redis_ready()) {
        $prefixed = [];
        foreach ($keys as $k) {
            $prefixed[] = "vondic:" . $k;
        }
        return redis_mget($prefixed);
    }
    $out = [];
    foreach ($keys as $k) {
        $out[] = cache_get($k);
    }
    return $out;
}

function rcache_del(string $key): void {
    cache_del($key);
    if (vondic_redis_ready()) {
        redis_del("vondic:" . $key);
    }
}

// Distributed Redis DoS/DDoS Rate Limiter (single-RTT pipelined INCR + EXPIRE NX) with in-memory fallback
function ddos_rate_limit(string $bucket, int $maxPerMin): bool {
    if (vondic_redis_ready()) {
        $cnt = redis_incr_expire("vondic:rl:" . $bucket, 60);
        if ($cnt > 0) {
            return $cnt <= $maxPerMin;
        }
    }
    return rate_limit_allow($bucket, $maxPerMin);
}

// Daily quota (24h window) in Redis (single-RTT pipelined INCR + EXPIRE NX) with in-memory fallback
function ddos_daily_quota(string $bucket, int $maxPerDay): bool {
    if (vondic_redis_ready()) {
        $cnt = redis_incr_expire("vondic:day:" . $bucket, 86400);
        if ($cnt > 0) {
            return $cnt <= $maxPerDay;
        }
    }
    return rate_limit_allow("day:" . $bucket, $maxPerDay);
}

class Cache {
    public string $prefix;
    public int $defaultTtl;

    public function __construct(string $prefix, int $defaultTtl) {
        $this->prefix = $prefix;
        $this->defaultTtl = $defaultTtl;
    }

    public function set(string $key, string $value, int $ttlSec): void {
        $full = $this->prefix . ":" . $key;
        if (cache_get("__vondic_redis_ready") === "1") {
            redis_set($full, $value, $ttlSec);
        }
        cache_set($full, $value, $ttlSec);
    }

    public function put(string $key, string $value): void {
        $full = $this->prefix . ":" . $key;
        if (cache_get("__vondic_redis_ready") === "1") {
            redis_set($full, $value, $this->defaultTtl);
        }
        cache_set($full, $value, $this->defaultTtl);
    }

    public function get(string $key): string {
        $full = $this->prefix . ":" . $key;
        if (cache_get("__vondic_redis_ready") === "1") {
            $val = redis_get($full);
            if ($val !== "") { return $val; }
        }
        return cache_get($full);
    }

    public function forget(string $key): void {
        $full = $this->prefix . ":" . $key;
        if (cache_get("__vondic_redis_ready") === "1") {
            redis_del($full);
        }
        cache_del($full);
    }
}
