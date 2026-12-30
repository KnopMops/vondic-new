<?php

require_once "push.controller.php";

function push_routes(Request $req): string {
    if (route_is($req, "GET", "/api/push/vapid-key")) {
        return push_controller_vapid_key($req);
    }
    if (route_is($req, "POST", "/api/push/subscribe")) {
        return push_controller_subscribe($req);
    }
    if (route_is($req, "POST", "/api/push/unsubscribe")) {
        return push_controller_unsubscribe($req);
    }
    if (route_is($req, "POST", "/api/push/test")) {
        return push_controller_test($req);
    }
    return "";
}
