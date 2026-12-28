<?php

require_once "tracker.controller.php";

function tracker_routes(Request $req): string {
    if (route_is($req, "POST", "/api/tracker/visit")) {
        return tracker_controller_visit($req);
    }
    return "";
}
