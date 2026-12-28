<?php

require_once "bots.service.php";

function bots_controller_get_me(Request $req): string {
    return bots_service_get_me($req->token());
}

function bots_controller_get_updates(Request $req): string {
    $off = $req->param("offset");
    if ($off === "") {
        $off = $req->query("offset");
    }
    return bots_service_get_updates($req->token(), to_int($off));
}

function bots_controller_send_message(Request $req): string {
    return bots_service_send_message(
        $req->param("token"),
        trim($req->param("chat_id")),
        $req->param("text")
    );
}

function bots_controller_callback(Request $req): string {
    return bots_service_user_callback(
        $req->param("token"),
        trim($req->param("bot_username")),
        trim($req->param("chat_id")),
        $req->param("data")
    );
}

function bots_controller_modal_submit(Request $req): string {
    return bots_service_user_modal_submit(
        $req->param("token"),
        trim($req->param("bot_username")),
        trim($req->param("chat_id")),
        $req->param("payload")
    );
}
