<?php

function jwt_secret(): string {
    return env_get("JWT_SECRET");
}

function jwt_create(string $userId, string $username, int $ttlSec): string {
    $now = now_ms();
    $exp = $now + ($ttlSec * 1000);
    $payload = json_encode([
        "sub" => $userId,
        "username" => $username,
        "iat" => $now,
        "exp" => $exp
    ]);
    $token = jwt_sign($payload, jwt_secret());
    $th = sha256_hex($token);
    // Cache verified payload in sharded LRU+TTL cache keyed by SHA-256 hash
    cache_set("jwt:" . $th, $payload, $ttlSec);
    return $token;
}

function jwt_parse(string $token): array {
    if ($token === "" || jwt_secret() === "") {
        return [];
    }
    // [SEC-09] Always enforce revocation blacklist BEFORE cache or signature verification
    if (jwt_is_revoked($token)) {
        return [];
    }
    $th = sha256_hex($token);
    // 1. Check sharded LRU+TTL cache first
    $cached = cache_get("jwt:" . $th);
    if ($cached !== "") {
        $claims = json_decode($cached);
        if (isset($claims["exp"]) && intval($claims["exp"]) > 0 && now_ms() > intval($claims["exp"])) {
            cache_del("jwt:" . $th);
            return [];
        }
        return $claims;
    }
    // 2. Fallback to cryptographic HS256 verification (verifies signature + exp)
    $payload = jwt_verify($token, jwt_secret());
    if ($payload === "") {
        return [];
    }
    $claims = json_decode($payload);
    if (isset($claims["exp"]) && intval($claims["exp"]) > 0 && now_ms() > intval($claims["exp"])) {
        return [];
    }
    cache_set("jwt:" . $th, $payload, 300);
    return $claims;
}

function jwt_revoke_hash(string $tokenHash, int $ttlSeconds = 604800): void {
    if ($tokenHash === "") {
        return;
    }
    cache_del("jwt:" . $tokenHash);
    cache_set("jwt_blacklist:" . $tokenHash, "1", $ttlSeconds);
    if (env_get("REDIS_HOST") !== "") {
        redis_setex("jwt_blacklist:" . $tokenHash, $ttlSeconds, "1");
    }
}

function jwt_revoke(string $token): void {
    if ($token === "") {
        return;
    }
    jwt_revoke_hash(sha256_hex($token));
}

function jwt_is_revoked(string $token): bool {
    if ($token === "") {
        return false;
    }
    $th = sha256_hex($token);
    if (cache_get("jwt_blacklist:" . $th) === "1") {
        return true;
    }
    if (env_get("REDIS_HOST") !== "") {
        if (redis_get("jwt_blacklist:" . $th) === "1") {
            cache_set("jwt_blacklist:" . $th, "1", 3600);
            return true;
        }
    }
    return false;
}
