<?php

function jwt_secret(): string {
    $s = env_get("JWT_SECRET");
    if ($s === "") {
        return "vondic_dev_secret_change_me";
    }
    return $s;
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
    if ($token === "") {
        return [];
    }
    $th = sha256_hex($token);
    // 1. Check sharded LRU+TTL cache first
    $cached = cache_get("jwt:" . $th);
    if ($cached !== "") {
        return json_decode($cached);
    }
    // 2. Fallback to cryptographic HS256 verification
    $payload = jwt_verify($token, jwt_secret());
    if ($payload === "") {
        return [];
    }
    cache_set("jwt:" . $th, $payload, 300);
    return json_decode($payload);
}

function jwt_revoke_hash(string $tokenHash): void {
    if ($tokenHash === "") {
        return;
    }
    cache_del("jwt:" . $tokenHash);
    cache_set("jwt_blacklist:" . $tokenHash, "1", 86400);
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
    return cache_get("jwt_blacklist:" . sha256_hex($token)) === "1";
}
