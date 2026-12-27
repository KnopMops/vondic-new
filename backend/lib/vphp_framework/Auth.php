<?php

function auth_hash_password(string $password): string {
    return hash_str("vondic_salt_" . $password);
}

function auth_verify_password(string $password, string $storedHash): bool {
    return auth_hash_password($password) === $storedHash;
}

function auth_issue_token(string $username): string {
    $token = gen_id("vnd");
    kv_set("session:" . $token, $username);
    return $token;
}

function auth_get_user(string $token): string {
    return kv_get("session:" . $token);
}

function auth_revoke_token(string $token): void {
    kv_del("session:" . $token);
}
