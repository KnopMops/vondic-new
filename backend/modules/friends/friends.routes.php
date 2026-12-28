<?php

require_once "friends.controller.php";

function friends_routes(Request $req): string {
    if (route_is($req, "POST", "/api/friends/request")) {
        return friends_controller_request($req);
    }
    if (route_is($req, "POST", "/api/friends/accept")) {
        return friends_controller_accept($req);
    }
    if (route_is($req, "POST", "/api/friends/remove")) {
        return friends_controller_remove($req);
    }
    if (route_is($req, "POST", "/api/friends/list") || route_is($req, "GET", "/api/friends")) {
        return friends_controller_list($req);
    }
    return "";
}
