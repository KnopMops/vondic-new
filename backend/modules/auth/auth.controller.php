<?php

require_once "auth.service.php";

function auth_controller_register(Request $req): string {
    return auth_service_register(
        trim($req->param("username")),
        $req->param("password"),
        trim($req->param("display_name"))
    );
}

function auth_controller_login(Request $req): string {
    return auth_service_login(
        trim($req->param("username")),
        $req->param("password"),
        trim($req->param("code")),
        $req->param("cloud_password")
    );
}

function auth_controller_set_cloud_password(Request $req): string {
    return auth_service_set_cloud_password(
        $req->token(),
        $req->param("cloud_password")
    );
}

function auth_controller_recovery_start(Request $req): string {
    return auth_service_recovery_start(
        trim($req->param("username")),
        trim($req->param("email"))
    );
}

function auth_controller_recovery_complete(Request $req): string {
    return auth_service_recovery_complete(
        trim($req->param("username")),
        trim($req->param("code")),
        $req->param("new_password"),
        $req->param("new_cloud_password"),
        trim($req->param("new_email"))
    );
}

function auth_controller_me(Request $req): string {
    $token = $req->token();
    $username = auth_get_user($token);
    if ($username === "") {
        return json_error("unauthorized", "Недействительный или просроченный JWT-токен");
    }
    $role = auth_is_admin($username) ? "admin" : "user";
    return json_ok([
        "authenticated" => "true",
        "username" => $username,
        "role" => $role
    ]);
}

function auth_controller_logout(Request $req): string {
    $token = $req->token();
    if ($token !== "") {
        auth_revoke_token($token);
    }
    return json_ok(["status" => "Выход выполнен успешно"]);
}

function auth_controller_2fa_send(Request $req): string {
    return auth_service_2fa_send($req->token(), trim($req->param("email")));
}

function auth_controller_2fa_verify(Request $req): string {
    return auth_service_2fa_verify($req->token(), trim($req->param("code")));
}

function auth_controller_2fa_disable(Request $req): string {
    return auth_service_2fa_disable($req->token());
}

function auth_controller_sessions(Request $req): string {
    return auth_service_sessions($req->token());
}

function auth_controller_revoke_session(Request $req): string {
    $targetHash = trim($req->param("session_hash"));
    if ($targetHash === "") {
        $targetHash = trim($req->param("session_token"));
    }
    return auth_service_revoke_session($req->token(), $targetHash);
}
