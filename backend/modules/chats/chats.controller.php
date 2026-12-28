<?php

require_once "chats.service.php";

function chats_controller_create(Request $req): string {
    return chats_service_create($req->param("token"), trim($req->param("title")), $req->param("is_group"));
}

function chats_controller_direct(Request $req): string {
    return chats_service_direct($req->param("token"), $req->param("peer_username"));
}

function chats_controller_list(Request $req): string {
    return chats_service_list($req->token());
}

function chats_controller_send_message(Request $req): string {
    return chats_service_send_message($req->param("token"), trim($req->param("chat_id")), trim($req->param("text")));
}

function chats_controller_get_messages(Request $req): string {
    $cid = trim($req->param("chat_id"));
    if ($cid === "") {
        $cid = $req->query("chat_id");
    }
    return chats_service_get_messages($req->token(), $cid);
}

function chats_controller_edit_message(Request $req): string {
    return chats_service_edit_message($req->param("token"), trim($req->param("message_id")), trim($req->param("text")));
}

function chats_controller_delete_message(Request $req): string {
    return chats_service_delete_message($req->param("token"), trim($req->param("message_id")));
}

function chats_controller_react_message(Request $req): string {
    return chats_service_react_message($req->param("token"), trim($req->param("message_id")), trim($req->param("emoji")));
}
