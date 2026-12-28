<?php

function public_api_routes(Request $req): string {
    if (!str_starts_with($req->path, "/public/v1/")) {
        return "";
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
