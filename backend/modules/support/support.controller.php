<?php

require_once "support.service.php";

function support_controller_create(Request $req): string {
    return support_service_create(
        $req->token(),
        trim($req->param("guest_key")),
        trim($req->param("category")),
        trim($req->param("username")),
        $req->param("message")
    );
}

function support_controller_list(Request $req): string {
    return support_service_list($req->token(), trim($req->param("guest_key")));
}

function support_controller_get(Request $req): string {
    return support_service_get_ticket(
        $req->token(),
        trim($req->param("guest_key")),
        trim($req->param("ticket_id"))
    );
}

function support_controller_reply(Request $req): string {
    return support_service_reply(
        $req->token(),
        trim($req->param("guest_key")),
        trim($req->param("ticket_id")),
        $req->param("text")
    );
}

function support_controller_bot_step(Request $req): string {
    return support_service_bot_step(
        $req->token(),
        trim($req->param("guest_key")),
        trim($req->param("ticket_id")),
        trim($req->param("action")),
        trim($req->param("username")),
        trim($req->param("email")),
        trim($req->param("code")),
        $req->param("new_password"),
        $req->param("new_cloud_password")
    );
}

function support_controller_admin_action(Request $req): string {
    return support_service_admin_action(
        $req->token(),
        trim($req->param("ticket_id")),
        trim($req->param("action")),
        trim($req->param("value")),
        trim($req->param("value2"))
    );
}
