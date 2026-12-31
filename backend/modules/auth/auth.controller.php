<?php

require_once "auth.service.php";
require_once "auth_security_v2.service.php";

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

function auth_controller_totp_setup(Request $req): string {
    return auth_service_totp_setup($req->token());
}

function auth_controller_totp_enable(Request $req): string {
    return auth_service_totp_enable($req->token(), trim($req->param("code")));
}

function auth_controller_totp_disable(Request $req): string {
    return auth_service_totp_disable($req->token(), trim($req->param("code")));
}

function auth_controller_totp_status(Request $req): string {
    return auth_service_totp_status($req->token());
}

function auth_controller_passkey_reg_options(Request $req): string {
    return auth_service_passkey_reg_options($req->token());
}

function auth_controller_passkey_reg_verify(Request $req): string {
    return auth_service_passkey_reg_verify(
        $req->token(),
        $req->param("credential_id"),
        $req->param("public_key"),
        $req->param("client_data_json"),
        $req->param("device_name")
    );
}

function auth_controller_passkey_list(Request $req): string {
    return auth_service_passkey_list($req->token());
}

function auth_controller_passkey_delete(Request $req): string {
    return auth_service_passkey_delete($req->token(), trim($req->param("id")));
}

function auth_controller_passkey_login_options(Request $req): string {
    return auth_service_passkey_login_options($req->param("username"));
}

function auth_controller_passkey_login_verify(Request $req): string {
    return auth_service_passkey_login_verify(
        $req->param("challenge_id"),
        $req->param("credential_id"),
        $req->param("client_data_json")
    );
}

function auth_controller_qr_create(Request $req): string {
    return auth_service_qr_create();
}

function auth_controller_qr_status(Request $req): string {
    $qid = trim($req->param("qr_id"));
    if ($qid === "") {
        $qid = trim($req->query("qr_id"));
    }
    $sec = trim($req->param("secret"));
    if ($sec === "") {
        $sec = trim($req->query("secret"));
    }
    return auth_service_qr_status($qid, $sec);
}

function auth_controller_qr_approve(Request $req): string {
    return auth_service_qr_approve($req->token(), $req->param("qr_code"));
}
