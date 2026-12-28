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

function bots_controller_webapp_init(Request $req): string {
    $me = auth_get_user($req->token());
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $botUser = pg_ident(str_replace("@", "", trim($req->param("bot_username"))));
    $authDate = now_ms() / 1000;
    $rawData = "auth_date=" . $authDate . "&bot=" . $botUser . "&user=" . $me;
    $sig = sha256_hex($rawData . ":" . jwt_secret());
    return json_ok([
        "init_data" => $rawData . "&hash=" . $sig,
        "username" => $me,
        "bot_username" => $botUser,
        "auth_date" => $authDate,
        "hash" => $sig
    ]);
}
