<?php

require_once "keys.service.php";

function keys_controller_publish(Request $req): string {
    return keys_service_publish(
        $req->token(),
        trim($req->param("identity_key")),
        trim($req->param("signed_prekey")),
        trim($req->param("one_time_prekeys")),
        trim($req->param("key_fingerprint"))
    );
}

function keys_controller_get(Request $req): string {
    $uname = trim($req->param("username"));
    if ($uname === "") {
        $uname = trim($req->query("username"));
    }
    if ($uname === "") {
        $uname = trim($req->pathTail("/api/keys/"));
    }
    if ($uname === "" || $uname === "get") {
        return json_error("validation_error", "Укажите username");
    }
    return keys_service_get_bundle($uname);
}
