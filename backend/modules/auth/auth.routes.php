<?php

require_once "auth.controller.php";

function auth_routes(Request $req): string {
    if (route_is($req, "POST", "/api/auth/register")) {
        return auth_controller_register($req);
    }
    if (route_is($req, "POST", "/api/auth/login")) {
        return auth_controller_login($req);
    }
    if (route_is($req, "POST", "/api/auth/me") || route_is($req, "GET", "/api/auth/me")) {
        return auth_controller_me($req);
    }
    if (route_is($req, "POST", "/api/auth/logout")) {
        return auth_controller_logout($req);
    }
    if (route_is($req, "POST", "/api/auth/2fa/send")) {
        return auth_controller_2fa_send($req);
    }
    if (route_is($req, "POST", "/api/auth/2fa/verify")) {
        return auth_controller_2fa_verify($req);
    }
    if (route_is($req, "POST", "/api/auth/2fa/disable")) {
        return auth_controller_2fa_disable($req);
    }
    if (route_is($req, "POST", "/api/auth/sessions") || route_is($req, "GET", "/api/auth/sessions")) {
        return auth_controller_sessions($req);
    }
    if (route_is($req, "POST", "/api/auth/sessions/revoke")) {
        return auth_controller_revoke_session($req);
    }
    return "";
}
