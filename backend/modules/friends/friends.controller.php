<?php

require_once "friends.service.php";

function friends_controller_request(Request $req): string {
    return friends_service_request($req->param("token"), trim($req->param("friend_username")));
}

function friends_controller_accept(Request $req): string {
    return friends_service_accept($req->param("token"), trim($req->param("request_id")));
}

function friends_controller_remove(Request $req): string {
    return friends_service_remove($req->param("token"), trim($req->param("request_id")));
}

function friends_controller_list(Request $req): string {
    return friends_service_list($req->query("token"));
}
