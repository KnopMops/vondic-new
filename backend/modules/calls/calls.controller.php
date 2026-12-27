<?php

require_once "calls.service.php";

function calls_controller_create(Request $req): string {
    return calls_service_create($req->param("token"), trim($req->param("title")));
}

function calls_controller_join(Request $req): string {
    return calls_service_join($req->param("token"), trim($req->param("room_id")));
}

function calls_controller_leave(Request $req): string {
    return calls_service_leave($req->param("token"), trim($req->param("room_id")));
}

function calls_controller_list(Request $req): string {
    return calls_service_list();
}
