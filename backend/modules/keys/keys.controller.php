<?php

require_once "keys.service.php";

function keys_controller_publish(Request $req): string {
    return keys_service_publish(
        $req->param("token"),
        trim($req->param("identity_key")),
        trim($req->param("signed_prekey"))
    );
}

function keys_controller_get(Request $req): string {
    $uname = trim($req->pathTail("/api/keys/"));
    if ($uname === "") {
        return json_error("validation_error", "Укажите username");
    }
    return keys_service_get_bundle($uname);
}
