<?php

require_once "privacy.service.php";

function privacy_routes(Request $req): string {
    if (route_is($req, "POST", "/api/privacy/get")) {
        return privacy_service_get($req->token());
    }
    if (route_is($req, "PUT", "/api/privacy/update")) {
        return privacy_service_update(
            $req->token(),
            trim($req->param("privacy_last_seen")),
            trim($req->param("privacy_messages")),
            trim($req->param("privacy_calls")),
            trim($req->param("privacy_avatar")),
            trim($req->param("notif_sound")),
            trim($req->param("notif_mute_until")),
            trim($req->param("privacy_forward")),
            trim($req->param("privacy_exceptions_json")),
            trim($req->param("inactivity_months"))
        );
    }
    if (route_is($req, "POST", "/api/privacy/block")) {
        return privacy_service_block($req->token(), trim($req->param("username")));
    }
    if (route_is($req, "POST", "/api/privacy/unblock")) {
        return privacy_service_unblock($req->token(), trim($req->param("username")));
    }
    return "";
}
