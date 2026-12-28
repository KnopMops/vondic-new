<?php

require_once "tracker.service.php";

function tracker_controller_visit(Request $req): string {
    $token = $req->param("token");
    if ($token === "") {
        $token = $req->query("token");
    }
    $page = trim($req->param("page"));
    if ($page === "") {
        $page = "/web";
    }
    return tracker_service_visit($token, $page);
}
