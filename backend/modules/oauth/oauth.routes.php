<?php

require_once "oauth.controller.php";

function oauth_routes(Request $req): string {
    if (route_is($req, "POST", "/oauth/clients")) {
        return oauth_controller_register_client($req);
    }
    if (route_is($req, "POST", "/oauth/authorize")) {
        return oauth_controller_authorize($req);
    }
    if (route_is($req, "POST", "/oauth/token")) {
        return oauth_controller_token($req);
    }
    if (route_is($req, "POST", "/oauth/userinfo") || route_is($req, "GET", "/oauth/userinfo")) {
        return oauth_controller_userinfo($req);
    }
    return "";
}
