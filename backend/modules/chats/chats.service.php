<?php

function chats_service_create(string $token, string $title, string $isGroup): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    if ($title === "") {
        return json_error("validation_error", "Укажите название чата");
    }
    $cid = gen_id("chat");
    $grp = "false";
    if ($isGroup === "true" || $isGroup === "1") {
        $grp = "true";
    }
    $members = "," . $me . ",";
    $ins = orm_table("chats");
    $ins->insert([
        "id" => $cid,
        "title" => $title,
        "is_group" => $grp,
        "members" => $members,
        "created_by" => $me,
        "created_at" => now_ms()
    ]);
    $out = json_created([
        "id" => $cid,
        "title" => $title,
        "is_group" => $grp,
        "members" => $members,
        "created_by" => $me
    ]);
    ws_broadcast("{\"event\":\"chat.new\",\"data\":" . $out . "}");
    return $out;
}

function chats_service_direct(string $token, string $peerRaw): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $peer = str_replace("@", "", trim($peerRaw));
    if ($peer === "" || $peer === $me) {
        return json_error("validation_error", "Укажите собеседника");
    }

    $a = $me;
    $b = $peer;
    if ($a > $b) {
        $a = $peer;
        $b = $me;
    }
    $cid = "dm_" . $a . "_" . $b;

    $q = orm_table("chats");
    $q->where("id", $cid);
    $q->limit(1);
    $existing = pg_first_row($q->selectJson());
    if ($existing["id"] !== "") {
        return json_ok([
            "id" => $existing["id"],
            "title" => $peer,
            "is_group" => "false",
            "members" => $existing["members"]
        ]);
    }

    $members = "," . $me . "," . $peer . ",";
    $ins = orm_table("chats");
    $ins->insert([
        "id" => $cid,
        "title" => $peer,
        "is_group" => "false",
        "members" => $members,
        "created_by" => $me,
        "created_at" => now_ms()
    ]);
    $out = json_created([
        "id" => $cid,
        "title" => $peer,
        "is_group" => "false",
        "members" => $members,
        "created_by" => $me
    ]);
    ws_broadcast("{\"event\":\"chat.new\",\"data\":" . $out . "}");
    return $out;
}

function chats_service_list(string $token): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $q = orm_table("chats");
    $q->select("id, title, is_group, members, created_by, created_at");
    $q->whereLike("members", "," . $me . ",");
    $q->orderBy("created_at", "DESC");
    $q->limit(50);
    return $q->selectJson();
}

function chats_service_send_message(string $token, string $chatId, string $text): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    if ($chatId === "" || $text === "") {
        return json_error("validation_error", "Укажите chat_id и текст сообщения");
    }
    $mid = gen_id("msg");
    $ts = now_ms();
    $secret = env_get("VPROTO_MASTER_KEY");
    $storedText = vproto_encrypt($text, $secret);
    $ins = orm_table("messages");
    $ins->insert([
        "id" => $mid,
        "chat_id" => $chatId,
        "author" => $me,
        "text" => $storedText,
        "ts" => $ts
    ]);
    $m = new MessageModel($mid, $chatId, $me, $text, $ts);
    $json = $m->toJson();
    ws_broadcast("{\"event\":\"message.new\",\"data\":" . $json . "}");
    return $json;
}

function chats_service_get_messages(string $chatId): string {
    if ($chatId === "") {
        return json_error("validation_error", "Укажите chat_id");
    }
    $q = orm_table("messages");
    $q->where("chat_id", $chatId);
    $q->orderBy("ts", "ASC");
    $q->limit(100);
    $raw = $q->selectJson();
    return vproto_decrypt_json($raw, env_get("VPROTO_MASTER_KEY"));
}
