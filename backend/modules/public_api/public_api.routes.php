<?php

function public_api_profile_lookup(string $rawHandle): string {
    $handle = trim($rawHandle);
    if (str_starts_with($handle, "@")) {
        $handle = substr($handle, 1);
    }
    if ($handle === "" || strlen($handle) > 64) {
        return json_error("not_found", "Профиль или канал не найден");
    }

    // 1. Check user / bot in users table
    $uJson = pg_exec_params(
        "SELECT username, display_name, bio, avatar_url FROM users WHERE LOWER(username) = LOWER($1) LIMIT 1",
        [$handle]
    );
    $u = pg_first_row($uJson);
    if ($u["username"] !== "") {
        $bJson = pg_exec_params("SELECT username FROM bots WHERE LOWER(username) = LOWER($1) LIMIT 1", [$u["username"]]);
        $b = pg_first_row($bJson);
        $kind = ($b["username"] !== "") ? "bot" : "user";
        return json_encode([
            "kind" => $kind,
            "handle" => $u["username"],
            "title" => ($u["display_name"] !== "") ? $u["display_name"] : $u["username"],
            "description" => $u["bio"],
            "avatar_url" => $u["avatar_url"],
            "subscribers" => "0",
            "verified" => "false",
            "posts_json" => "[]"
        ]);
    }

    // 2. Check public channel by slug
    $cJson = pg_exec_params(
        "SELECT slug, title, description, subscribers, verified FROM channels WHERE LOWER(slug) = LOWER($1) LIMIT 1",
        [$handle]
    );
    $c = pg_first_row($cJson);
    if ($c["slug"] !== "") {
        $pJson = pg_exec_params(
            "SELECT id, author, text, views, created_at FROM channel_posts WHERE channel_slug = $1 ORDER BY created_at DESC LIMIT 5",
            [$c["slug"]]
        );
        return json_encode([
            "kind" => "channel",
            "handle" => $c["slug"],
            "title" => $c["title"],
            "description" => $c["description"],
            "avatar_url" => "",
            "subscribers" => ($c["subscribers"] !== "") ? $c["subscribers"] : "0",
            "verified" => ($c["verified"] === "t" || $c["verified"] === "true") ? "true" : "false",
            "posts_json" => $pJson
        ]);
    }

    return json_error("not_found", "Пользователь или канал @" . $handle . " не найден");
}

function public_api_status_info(): string {
    $t0 = now_ms();
    $dbRow = pg_first_row(pg_query_json("SELECT 1 AS ok"));
    $dbMs = now_ms() - $t0;
    $dbOk = ($dbRow["ok"] === "1");
    $onlineCnt = count(json_decode(ws_online_users()));
    $prom = metrics_export_prometheus();
    $uptimeSec = "0";
    $lines = explode("\n", $prom);
    foreach ($lines as $ln) {
        if (str_starts_with($ln, "vphp_uptime_seconds ")) {
            $uptimeSec = trim(substr($ln, 20));
            break;
        }
    }
    return "{\"status\":\"" . ($dbOk ? "operational" : "degraded") . "\","
        . "\"api\":\"ok\","
        . "\"db\":\"" . ($dbOk ? "ok" : "error") . "\","
        . "\"db_latency_ms\":" . strval($dbMs) . ","
        . "\"ws\":\"ok\","
        . "\"online_users\":" . strval($onlineCnt) . ","
        . "\"kafka\":" . kafka_status() . ","
        . "\"vphp\":\"1.6.0\","
        . "\"uptime_seconds\":" . $uptimeSec . ","
        . "\"server_ts\":" . strval(now_ms()) . "}";
}

function public_api_routes(Request $req): string {
    if (!str_starts_with($req->path, "/public/v1/")) {
        return "";
    }

    // Open public endpoints (no X-API-Key required): /@username web preview & /status page
    if (route_is($req, "GET", "/public/v1/status")) {
        return public_api_status_info();
    }
    if (route_is($req, "GET", "/public/v1/profile")) {
        return public_api_profile_lookup($req->param("u"));
    }

    $apiKey = $req->apiKey();
    if (!oauth_verify_api_key($apiKey)) {
        log_security("Public API отклонён: неверный X-API-Key на " . $req->path . " ip=" . req_client_ip());
        return json_error("invalid_api_key", "Требуется действительный X-API-Key (создайте OAuth-приложение в Настройках Vondic)");
    }

    // Auth verification for external websites
    if (route_is($req, "POST", "/public/v1/auth/me") || route_is($req, "GET", "/public/v1/auth/me")) {
        return oauth_service_userinfo($req->token());
    }

    // OAuth 2.0 endpoints
    if (route_is($req, "POST", "/public/v1/oauth/token")) {
        return oauth_controller_token($req);
    }
    if (route_is($req, "POST", "/public/v1/oauth/userinfo") || route_is($req, "GET", "/public/v1/oauth/userinfo")) {
        return oauth_controller_userinfo($req);
    }

    // Bot API endpoints via Public API Key
    if (route_is($req, "POST", "/public/v1/bot/getMe")) {
        return bots_controller_get_me($req);
    }
    if (route_is($req, "POST", "/public/v1/bot/getUpdates")) {
        return bots_controller_get_updates($req);
    }
    if (route_is($req, "POST", "/public/v1/bot/sendMessage")) {
        return bots_controller_send_message($req);
    }

    return json_not_found($req->method, $req->path);
}
