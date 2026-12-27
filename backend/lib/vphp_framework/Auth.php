<?php

function auth_issue_token(string $username): string {
    $token = "vnd_" . $username . "_" . now_ms();
    kv_set("session:" . $token, $username);
    return $token;
}

function auth_get_user(string $token): string {
    return kv_get("session:" . $token);
}
