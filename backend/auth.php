<?php

function auth_handle_register(Request $req): string {
    $username = trim($req->param("username"));
    $password = $req->param("password");
    $display = trim($req->param("display_name"));

    if ($username === "" || $password === "") {
        return json_error("validation_error", "Укажите имя пользователя и пароль");
    }

    $users = new Store("users");
    if ($users->get($username) !== "") {
        return json_error("user_exists", "Это имя пользователя уже занято");
    }

    $uid = gen_id("usr");
    $hash = auth_hash_password($password);
    $userRecord = json_encode([
        "id" => $uid,
        "username" => $username,
        "display_name" => $display,
        "password_hash" => $hash
    ]);
    $users->set($username, $userRecord);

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

    $users = new Store("users");
    $raw = $users->get($username);
    if ($raw === "") {
        return json_error("invalid_credentials", "Пользователь не найден");
    }

    $user = json_decode($raw);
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
