<?php

require_once "users.service.php";

function users_controller_me(Request $req): string {
    $username = auth_get_user($req->query("token"));
    if ($username === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    return users_service_get_profile($username);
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
    return users_service_get_profile($uname);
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
