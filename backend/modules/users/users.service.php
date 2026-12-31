<?php

function users_service_get_profile(string $username, bool $includePrivate = false, string $viewer = ""): string {
    $cleanU = pg_ident(str_replace("@", "", trim($username)));
    $q = orm_table("users");
    $q->where("username", $cleanU);
    $q->limit(1);
    $u = pg_first_row($q->selectJson());
    if ($u["id"] === "") {
        return json_error("not_found", "Пользователь не найден");
    }
    $emailOut = $includePrivate ? $u["email"] : "";
    $avatarOut = $u["avatar_url"];
    if (!$includePrivate && $viewer !== $u["username"] && $u["privacy_avatar"] === "nobody") {
        $avatarOut = "";
    }

    $isSystem = ($u["username"] === "Vondic" || $u["username"] === "BotFather") ? "true" : "false";
    $isBot = ($isSystem === "true" || $u["password_hash"] === "bot_locked") ? "true" : "false";
    $isBanned = ($u["is_banned"] === "t" || $u["is_banned"] === "true") ? "true" : "false";
    $botOwner = "";
    $botCommands = "";
    $bioOut = $u["bio"];
    $displayOut = $u["display_name"];

    if ($isBot === "true" && $isSystem === "false") {
        $bq = orm_table("bots");
        $bq->where("username", $u["username"]);
        $bq->limit(1);
        $b = pg_first_row($bq->selectJson());
        if ($b["id"] !== "") {
            $botOwner = $b["owner"];
            $botCommands = $b["commands"];
            if ($b["is_banned"] === "t" || $b["is_banned"] === "true") {
                $isBanned = "true";
            }
            if ($b["description"] !== "") {
                $bioOut = $b["description"];
            }
            if ($b["display_name"] !== "") {
                $displayOut = $b["display_name"];
            }
            if ($b["avatar_url"] !== "") {
                $avatarOut = $b["avatar_url"];
            }
        }
    }

    if ($isBanned === "true") {
        $displayOut = "Удаленный аккаунт";
        $bioOut = "";
        $avatarOut = "";
    }

    $hasCloudPass = ($includePrivate && $u["cloud_password_hash"] !== "") ? "true" : "false";
    $hideOnline = ($isBanned === "true" || (!$includePrivate && !privacy_can_see_online($viewer, $u["username"]))) ? "true" : "false";
    $roleOut = ($u["role"] === "admin") ? "admin" : "user";

    $emojiStatus = ($isBanned === "true") ? "" : $u["emoji_status"];
    $emojiUntil = to_int($u["emoji_status_until"]);
    if ($emojiUntil > 0 && $emojiUntil < now_ms()) {
        $emojiStatus = "";
    }

    return json_ok([
        "id" => $u["id"],
        "username" => $u["username"],
        "display_name" => $displayOut,
        "bio" => $bioOut,
        "avatar_url" => $avatarOut,
        "email" => $emailOut,
        "role" => $roleOut,
        "is_banned" => $isBanned,
        "emoji_status" => $emojiStatus,
        "emoji_status_until" => to_string($emojiUntil),
        "inactivity_months" => ($u["inactivity_months"] !== "") ? $u["inactivity_months"] : "0",
        "theme" => $u["theme"],
        "accent_color" => $u["accent_color"],
        "two_fa_enabled" => $u["two_fa_enabled"],
        "has_cloud_password" => $hasCloudPass,
        "hide_online" => $hideOnline,
        "setup_complete" => $u["setup_complete"],
        "created_at" => $u["created_at"],
        "is_bot" => $isBot,
        "is_system" => $isSystem,
        "bot_owner" => $botOwner,
        "bot_commands" => $botCommands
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

function users_service_set_emoji_status(string $token, string $emojiRaw, int $ttlHours = 0): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $emoji = trim($emojiRaw);
    if (strlen($emoji) > 16) {
        $emoji = substr($emoji, 0, 16);
    }
    $until = ($emoji !== "" && $ttlHours > 0) ? (now_ms() + ($ttlHours * 3600000)) : 0;
    $u = orm_table("users");
    $u->where("username", $me);
    $u->update([
        "emoji_status" => $emoji,
        "emoji_status_until" => to_string($until)
    ]);
    $out = json_ok(["username" => $me, "emoji_status" => $emoji, "emoji_status_until" => to_string($until)]);
    ws_broadcast("{\"event\":\"user.status_updated\",\"data\":" . $out . "}");
    return $out;
}
