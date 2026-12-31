<?php

require_once "search.controller.php";

function search_routes(Request $req): string {
    if (route_is($req, "GET", "/api/search")) {
        return search_controller_global($req);
    }
    if (route_is($req, "POST", "/api/search/messages")) {
        return search_controller_messages($req);
    }
    return "";
}
