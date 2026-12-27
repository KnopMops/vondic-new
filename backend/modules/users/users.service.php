<?php

function users_service_get_profile(string $username): string {
    $q = orm_table("users");
    $q->where("username", $username);
    $q->limit(1);
    $u = pg_first_row($q->selectJson());
    if ($u["id"] === "") {
        return json_error("not_found", "Пользователь не найден");
    }
    return json_ok([
        "id" => $u["id"],
        "username" => $u["username"],
        "display_name" => $u["display_name"],
        "bio" => $u["bio"],
        "avatar_url" => $u["avatar_url"]
    ]);
}

function users_service_update_me(string $token, string $displayName, string $bio, string $avatarUrl): string {
    $username = auth_get_user($token);
    if ($username === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $q = orm_table("users");
    $q->where("username", $username);
    $q->update([
        "display_name" => $displayName,
        "bio" => $bio,
        "avatar_url" => $avatarUrl
    ]);
    return users_service_get_profile($username);
}

function users_service_complete_setup(
    string $token,
    string $displayName,
    string $bio,
    string $avatarUrl,
    string $theme,
    string $accentColor
): string {
    $username = auth_get_user($token);
    if ($username === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $q = orm_table("users");
    $q->where("username", $username);
    $q->update([
        "display_name" => $displayName,
        "bio" => $bio,
        "avatar_url" => $avatarUrl,
        "theme" => $theme,
        "accent_color" => $accentColor,
        "setup_complete" => "true"
    ]);
    return json_ok([
        "username" => $username,
        "setup_complete" => "true",
        "theme" => $theme,
        "accent_color" => $accentColor
    ]);
}
