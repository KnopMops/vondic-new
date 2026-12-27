<?php

function auth_service_register(string $username, string $password, string $display): string {
    if ($username === "" || $password === "") {
        return json_error("validation_error", "Укажите имя пользователя и пароль");
    }

    $q = orm_table("users");
    $q->where("username", $username);
    $q->limit(1);
    $existing = pg_first_row($q->selectJson());
    if ($existing["id"] !== "") {
        return json_error("user_exists", "Это имя пользователя уже занято");
    }

    $uid = gen_id("usr");
    $hash = auth_hash_password($password);
    $ins = orm_table("users");
    $ins->insert([
        "id" => $uid,
        "username" => $username,
        "display_name" => $display,
        "password_hash" => $hash,
        "setup_complete" => "false",
        "created_at" => now_ms()
    ]);

    $token = auth_issue_token($uid, $username);
    return json_created([
        "id" => $uid,
        "username" => $username,
        "token" => $token,
        "setup_complete" => "false"
    ]);
}

function auth_service_login(string $username, string $password): string {
    $q = orm_table("users");
    $q->where("username", $username);
    $q->limit(1);
    $user = pg_first_row($q->selectJson());
    if ($user["id"] === "") {
        return json_error("invalid_credentials", "Пользователь не найден");
    }

    if (!auth_verify_password($password, $user["password_hash"])) {
        return json_error("invalid_credentials", "Неверный пароль");
    }

    $token = auth_issue_token($user["id"], $username);
    $done = "false";
    if ($user["setup_complete"] === "t" || $user["setup_complete"] === "true") {
        $done = "true";
    }
    return json_ok([
        "id" => $user["id"],
        "username" => $username,
        "token" => $token,
        "setup_complete" => $done
    ]);
}

function auth_service_2fa_send(string $token, string $email): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    if ($email === "" || !str_contains($email, "@")) {
        return json_error("validation_error", "Укажите корректный email");
    }
    $code = gen_code_6();
    cache_set("2fa:" . $me, $code . "|" . $email, 300);
    mail_send($email, "Vondic 2FA: код подтверждения", "Ваш код подтверждения: " . $code . " (действует 5 минут)");
    return json_ok([
        "sent" => "true",
        "email" => $email
    ]);
}

function auth_service_2fa_verify(string $token, string $code): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $stored = cache_get("2fa:" . $me);
    if ($stored === "") {
        return json_error("expired", "Код истёк или не запрашивался");
    }
    if (!str_starts_with($stored, $code . "|")) {
        return json_error("invalid_code", "Неверный 6-значный код");
    }
    $email = str_after($stored, $code . "|");
    cache_del("2fa:" . $me);

    $q = orm_table("users");
    $q->where("username", $me);
    $q->update([
        "email" => $email,
        "two_fa_enabled" => "true"
    ]);
    return json_ok([
        "two_fa_enabled" => "true",
        "email" => $email
    ]);
}
