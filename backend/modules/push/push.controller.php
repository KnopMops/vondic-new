<?php

require_once "push.service.php";

function push_controller_vapid_key(Request $req): string {
    return push_service_vapid_key();
}

function push_controller_subscribe(Request $req): string {
    return push_service_subscribe(
        $req->token(),
        $req->param("endpoint"),
        $req->param("p256dh"),
        $req->param("auth")
    );
}

function push_controller_unsubscribe(Request $req): string {
    return push_service_unsubscribe(
        $req->token(),
        $req->param("endpoint")
    );
}

function push_controller_test(Request $req): string {
    return push_service_test($req->token());
}
