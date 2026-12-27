<?php

function auth_handle_register(Request $req): string {
    $username = trim($req->param("username"));
    $password = $req->param("password");
    $display = trim($req->param("display_name"));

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
        "created_at" => now_ms()
    ]);

    $token = auth_issue_token($uid, $username);
    return json_created([
        "id" => $uid,
        "username" => $username,
        "token" => $token
    ]);
}

function auth_handle_login(Request $req): string {
    $username = trim($req->param("username"));
    $password = $req->param("password");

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
    return json_ok([
        "id" => $user["id"],
        "username" => $username,
        "token" => $token
    ]);
}

function auth_handle_me(Request $req): string {
    $token = $req->query("token");
    if ($token === "") {
        $token = $req->param("token");
    }
    $username = auth_get_user($token);
    if ($username === "") {
        return json_error("unauthorized", "Недействительный или просроченный JWT-токен");
    }
    return json_ok([
        "authenticated" => "true",
        "username" => $username
    ]);
}

function auth_handle_logout(Request $req): string {
    $token = $req->param("token");
    if ($token !== "") {
        auth_revoke_token($token);
    }
    return json_ok(["status" => "Выход выполнен успешно"]);
}
