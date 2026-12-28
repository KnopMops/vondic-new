<?php

require_once "search.controller.php";

function search_routes(Request $req): string {
    if (route_is($req, "GET", "/api/search")) {
        return search_controller_global($req);
    }
    return "";
}
