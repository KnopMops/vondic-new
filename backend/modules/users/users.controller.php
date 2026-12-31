<?php

require_once "users.service.php";

function users_controller_me(Request $req): string {
    $username = auth_get_user($req->token());
    if ($username === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    return users_service_get_profile($username, true);
}

function users_controller_update_me(Request $req): string {
    return users_service_update_me(
        $req->param("token"),
        trim($req->param("display_name")),
        trim($req->param("bio")),
        trim($req->param("avatar_url"))
    );
}

function users_controller_by_username(Request $req): string {
    $uname = trim($req->pathTail("/api/users/"));
    if ($uname === "") {
        return json_error("validation_error", "Укажите username");
    }
    $viewer = auth_get_user($req->token());
    return users_service_get_profile($uname, false, $viewer);
}

function users_controller_setup(Request $req): string {
    return users_service_complete_setup(
        $req->param("token"),
        trim($req->param("display_name")),
        trim($req->param("bio")),
        trim($req->param("avatar_url")),
        trim($req->param("theme")),
        trim($req->param("accent_color"))
    );
}

function users_controller_set_status(Request $req): string {
    return users_service_set_emoji_status(
        $req->token(),
        trim($req->param("emoji_status")),
        to_int($req->param("ttl_hours"))
    );
}
