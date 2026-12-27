<?php

function auth_hash_password(string $password): string {
    return argon2_hash($password, "vondic_a2_salt");
}

function auth_verify_password(string $password, string $storedHash): bool {
    return auth_hash_password($password) === $storedHash;
}

function auth_issue_token(string $userId, string $username): string {
    // 10-year persistent session (Telegram-style, valid until explicit logout)
    $token = jwt_create($userId, $username, 315360000);
    $ins = orm_table("sessions");
    $ins->insert([
        "token" => $token,
        "user_id" => $userId,
        "username" => $username,
        "device" => "Vondic Web",
        "created_at" => now_ms()
    ]);
    return $token;
}

function auth_get_user(string $token): string {
    if (jwt_is_revoked($token)) {
        return "";
    }
    $claims = jwt_parse($token);
    return $claims["username"];
}

function auth_revoke_token(string $token): void {
    jwt_revoke($token);
    $q = orm_table("sessions");
    $q->where("token", $token);
    $q->delete();
}
