<?php

require_once "users.controller.php";

function users_routes(Request $req): string {
    if (route_is($req, "POST", "/api/users/me") || route_is($req, "GET", "/api/users/me")) {
        return users_controller_me($req);
    }
    if (route_is($req, "PUT", "/api/users/me")) {
        return users_controller_update_me($req);
    }
    if (route_is($req, "PUT", "/api/users/setup")) {
        return users_controller_setup($req);
    }
    if (route_is($req, "PUT", "/api/users/status") || route_is($req, "POST", "/api/users/status")) {
        return users_controller_set_status($req);
    }
    if (route_prefix($req, "GET", "/api/users/")) {
        return users_controller_by_username($req);
    }
    return "";
}
