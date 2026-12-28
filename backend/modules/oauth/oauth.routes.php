<?php

require_once "oauth.controller.php";

function oauth_routes(Request $req): string {
    if (route_is($req, "POST", "/oauth/clients")) {
        return oauth_controller_register_client($req);
    }
    if (route_is($req, "POST", "/api/oauth/apps/create")) {
        return oauth_controller_create_app($req);
    }
    if (route_is($req, "POST", "/api/oauth/apps/list")) {
        return oauth_controller_list_apps($req);
    }
    if (route_is($req, "DELETE", "/api/oauth/apps")) {
        return oauth_controller_delete_app($req);
    }
    if (route_is($req, "POST", "/api/oauth/api-key")) {
        return oauth_controller_get_api_key($req);
    }
    if (route_is($req, "POST", "/api/oauth/api-key/regenerate")) {
        return oauth_controller_regenerate_api_key($req);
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
