<?php

require_once "keys.controller.php";

function keys_routes(Request $req): string {
    if (route_is($req, "POST", "/api/keys/publish")) {
        return keys_controller_publish($req);
    }
    if (route_is($req, "POST", "/api/keys/get") || route_is($req, "GET", "/api/keys/get")) {
        return keys_controller_get($req);
    }
    if (route_prefix($req, "GET", "/api/keys/")) {
        return keys_controller_get($req);
    }
    return "";
}
