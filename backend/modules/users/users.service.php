<?php

function users_service_get_profile(string $username, bool $includePrivate = false): string {
    $q = orm_table("users");
    $q->where("username", $username);
    $q->limit(1);
    $u = pg_first_row($q->selectJson());
    if ($u["id"] === "") {
        return json_error("not_found", "Пользователь не найден");
    }
    $emailOut = $includePrivate ? $u["email"] : "";
    return json_ok([
        "id" => $u["id"],
        "username" => $u["username"],
        "display_name" => $u["display_name"],
        "bio" => $u["bio"],
        "avatar_url" => $u["avatar_url"],
        "email" => $emailOut,
        "theme" => $u["theme"],
        "accent_color" => $u["accent_color"],
        "two_fa_enabled" => $u["two_fa_enabled"],
        "setup_complete" => $u["setup_complete"]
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
        "display_name" => sanitize_text($displayName),
        "bio" => sanitize_text($bio),
        "avatar_url" => safe_url($avatarUrl)
    ]);
    return users_service_get_profile($username, true);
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
    $finalName = sanitize_text($displayName) ?? $username;
    $finalTheme = sanitize_text($theme) ?? "dark";
    $finalAccent = sanitize_text($accentColor) ?? "#0077FF";
    $q = orm_table("users");
    $q->where("username", $username);
    $q->update([
        "display_name" => $finalName,
        "bio" => sanitize_text($bio),
        "avatar_url" => safe_url($avatarUrl),
        "theme" => $finalTheme,
        "accent_color" => $finalAccent,
        "setup_complete" => "true"
    ]);
    return users_service_get_profile($username, true);
}
