<?php

require_once "calls.controller.php";

function calls_routes(Request $req): string {
    if (route_is($req, "POST", "/api/calls/create")) {
        return calls_controller_create($req);
    }
    if (route_is($req, "POST", "/api/calls/join")) {
        return calls_controller_join($req);
    }
    if (route_is($req, "POST", "/api/calls/leave")) {
        return calls_controller_leave($req);
    }
    if (route_is($req, "GET", "/api/calls")) {
        return calls_controller_list($req);
    }
    if (route_is($req, "POST", "/api/calls/invite")) {
        return calls_controller_invite($req);
    }
    if (route_is($req, "POST", "/api/calls/incoming") || route_is($req, "GET", "/api/calls/incoming")) {
        return calls_controller_incoming($req);
    }
    if (route_is($req, "POST", "/api/calls/decline")) {
        return calls_controller_decline($req);
    }
    if (route_is($req, "POST", "/api/calls/sfu-token")) {
        return calls_controller_sfu_token($req);
    }
    return "";
}
