<?php

require_once "calls.service.php";

function calls_controller_create(Request $req): string {
    return calls_service_create(
        $req->token(),
        trim($req->param("title")),
        trim($req->param("is_group")),
        trim($req->param("chat_id")),
        trim($req->param("with_video")),
        trim($req->param("e2ee_enabled"))
    );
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

function calls_controller_invite(Request $req): string {
    return calls_service_invite(
        $req->param("token"),
        $req->param("peer_username"),
        trim($req->param("room_id")),
        trim($req->param("title")),
        $req->param("with_video")
    );
}

function calls_controller_incoming(Request $req): string {
    return calls_service_incoming($req->token());
}

function calls_controller_decline(Request $req): string {
    return calls_service_decline($req->param("token"), trim($req->param("room_id")), $req->param("peer_username"));
}

function calls_controller_sfu_token(Request $req): string {
    return calls_service_sfu_token($req->token(), trim($req->param("room_id")));
}

function calls_controller_history(Request $req): string {
    return calls_service_history($req->token());
}

function calls_controller_record_start(Request $req): string {
    return calls_service_recording($req->token(), trim($req->param("room_id")), true);
}

function calls_controller_record_stop(Request $req): string {
    return calls_service_recording($req->token(), trim($req->param("room_id")), false);
}

function calls_controller_record_save(Request $req): string {
    return calls_service_save_recording(
        $req->token(),
        trim($req->param("room_id")),
        trim($req->param("media_url")),
        trim($req->param("is_video")),
        to_int($req->param("duration_sec"))
    );
}
