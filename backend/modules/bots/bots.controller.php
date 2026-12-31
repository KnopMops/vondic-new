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
        $req->token(),
        trim($req->param("chat_id")),
        $req->param("text")
    );
}

function bots_controller_edit_message(Request $req): string {
    return bots_service_edit_message(
        $req->token(),
        trim($req->param("chat_id")),
        trim($req->param("message_id")),
        $req->param("text")
    );
}

function bots_controller_delete_message(Request $req): string {
    return bots_service_delete_message(
        $req->token(),
        trim($req->param("chat_id")),
        trim($req->param("message_id"))
    );
}

function bots_controller_answer_callback(Request $req): string {
    return bots_service_answer_callback(
        $req->token(),
        trim($req->param("chat_id")),
        trim($req->param("to_user")),
        $req->param("text"),
        $req->param("show_alert")
    );
}

function bots_controller_set_webhook(Request $req): string {
    return bots_service_set_webhook(
        $req->token(),
        $req->param("url"),
        $req->param("secret")
    );
}

function bots_controller_delete_webhook(Request $req): string {
    return bots_service_set_webhook($req->token(), "", "");
}

function bots_controller_get_webhook_info(Request $req): string {
    return bots_service_get_webhook_info($req->token());
}

function bots_controller_send_photo(Request $req): string {
    return bots_service_send_media($req->token(), trim($req->param("chat_id")), "photo", $req->param("photo_url"), $req->param("caption"), "");
}

function bots_controller_send_document(Request $req): string {
    return bots_service_send_media($req->token(), trim($req->param("chat_id")), "document", $req->param("document_url"), $req->param("caption"), $req->param("filename"));
}

function bots_controller_send_voice(Request $req): string {
    return bots_service_send_media($req->token(), trim($req->param("chat_id")), "voice", $req->param("voice_url"), $req->param("caption"), $req->param("duration"));
}

function bots_controller_send_poll(Request $req): string {
    return bots_service_send_poll(
        $req->token(),
        trim($req->param("chat_id")),
        $req->param("question"),
        $req->param("options_json"),
        $req->param("is_quiz"),
        $req->param("correct_idx")
    );
}

function bots_controller_send_channel_post(Request $req): string {
    return bots_service_send_channel_post(
        $req->token(),
        trim($req->param("channel_slug")),
        $req->param("text")
    );
}

function bots_controller_inline_query(Request $req): string {
    return bots_service_inline_query(
        $req->token(),
        trim($req->param("bot_username")),
        trim($req->param("chat_id")),
        $req->param("query")
    );
}

function bots_controller_answer_inline_query(Request $req): string {
    return bots_service_answer_inline_query(
        $req->token(),
        trim($req->param("query_id")),
        $req->param("results_json")
    );
}

function bots_controller_get_inline_results(Request $req): string {
    $qid = trim($req->param("query_id"));
    if ($qid === "") {
        $qid = trim($req->query("query_id"));
    }
    return bots_service_get_inline_results($req->token(), $qid);
}

function bots_controller_add_to_chat(Request $req): string {
    return bots_service_add_to_chat(
        $req->token(),
        trim($req->param("chat_id")),
        trim($req->param("bot_username")),
        $req->param("as_admin")
    );
}

function bots_controller_add_to_channel(Request $req): string {
    return bots_service_add_to_channel(
        $req->token(),
        trim($req->param("channel_slug")),
        trim($req->param("bot_username"))
    );
}

function bots_controller_kick_member(Request $req): string {
    return bots_service_kick_member(
        $req->token(),
        trim($req->param("chat_id")),
        trim($req->param("username"))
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
