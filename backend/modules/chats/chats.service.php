<?php

function chats_user_can_access(string $me, string $chatId): bool {
    if ($chatId === "saved_" . $me) {
        return true;
    }
    if (str_starts_with($chatId, "saved_")) {
        return false;
    }
    $cq = orm_table("chats");
    $cq->select("id, members");
    $cq->where("id", $chatId);
    $cq->limit(1);
    $row = pg_first_row($cq->selectJson());
    if ($row["id"] === "") {
        return false;
    }
    return str_contains($row["members"], "," . $me . ",");
}

function chats_service_create(string $token, string $title, string $isGroup): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $safeTitle = sanitize_text($title);
    if ($safeTitle === "") {
        return json_error("validation_error", "Укажите название чата");
    }
    $cid = gen_id("chat");
    $grp = ($isGroup === "true" || $isGroup === "1") ? "true" : "false";
    $members = "," . $me . ",";
    $ins = orm_table("chats");
    $ins->insert([
        "id" => $cid,
        "title" => $safeTitle,
        "is_group" => $grp,
        "members" => $members,
        "created_by" => $me,
        "created_at" => now_ms()
    ]);
    $out = json_created([
        "id" => $cid,
        "title" => $safeTitle,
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
    if (!chats_user_can_access($me, $chatId)) {
        log_security("IDOR: @{$me} попытался отправить сообщение в чужой чат {$chatId}");
        return json_error("forbidden", "Нет доступа к этому чату");
    }
    $safeText = sanitize_text($text);
    $mid = gen_id("msg");
    $ts = now_ms();
    $storedText = vproto_encrypt($safeText, vproto_key());
    $ins = orm_table("messages");
    $ins->insert([
        "id" => $mid,
        "chat_id" => $chatId,
        "author" => $me,
        "text" => $storedText,
        "ts" => $ts
    ]);
    cache_del("chat_msgs:" . $chatId);
    $m = new MessageModel($mid, $chatId, $me, $safeText, $ts);
    $json = $m->toJson();
    ws_broadcast("{\"event\":\"message.new\",\"data\":" . $json . "}");

    // Dispatch to @BotFather or any user-created bot in this DM chat
    if (str_contains($chatId, "BotFather") && $me !== "BotFather") {
        bots_handle_botfather($chatId, $me, $safeText);
    } elseif (str_starts_with($chatId, "dm_")) {
        $cq = orm_table("chats");
        $cq->where("id", $chatId);
        $cq->limit(1);
        $chatRow = pg_first_row($cq->selectJson());
        $members = $chatRow["members"];
        $peer = str_replace("," . $me . ",", ",", $members);
        $peer = str_replace(",", "", $peer);
        if ($peer !== "" && $peer !== $me) {
            $bq = orm_table("bots");
            $bq->where("username", $peer);
            $bq->limit(1);
            $botRow = pg_first_row($bq->selectJson());
            if ($botRow["id"] !== "") {
                bots_enqueue_update($peer, "message", $chatId, $me, $safeText);
            }
        }
    }

    return $json;
}

function chats_service_get_messages(string $token, string $chatId): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    if ($chatId === "") {
        return json_error("validation_error", "Укажите chat_id");
    }
    if (!chats_user_can_access($me, $chatId)) {
        log_security("IDOR: @{$me} попытался прочитать чужой чат {$chatId}");
        return json_error("forbidden", "Нет доступа к этому чату");
    }
    $cacheKey = "chat_msgs:" . $chatId;
    $raw = cache_get($cacheKey);
    if ($raw === "") {
        $q = orm_table("messages");
        $q->where("chat_id", $chatId);
        $q->orderBy("ts", "ASC");
        $q->limit(150);
        $raw = $q->selectJson();
        cache_set($cacheKey, $raw, 60);
    }
    return vproto_decrypt_json($raw, vproto_key());
}

function chats_service_edit_message(string $token, string $msgId, string $newText): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    if ($msgId === "" || $newText === "") {
        return json_error("validation_error", "Укажите message_id и новый текст");
    }
    $fq = orm_table("messages");
    $fq->where("id", $msgId);
    $fq->limit(1);
    $existing = pg_first_row($fq->selectJson());

    $safeNew = sanitize_text($newText);
    $stored = vproto_encrypt($safeNew, vproto_key());
    $q = orm_table("messages");
    $q->where("id", $msgId);
    $q->where("author", $me);
    $q->update(["text" => $stored]);

    if ($existing["chat_id"] !== "") {
        cache_del("chat_msgs:" . $existing["chat_id"]);
    }
    $out = json_ok(["id" => $msgId, "text" => $safeNew, "edited" => "true"]);
    ws_broadcast("{\"event\":\"message.edited\",\"data\":" . $out . "}");
    return $out;
}

function chats_service_delete_message(string $token, string $msgId): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $fq = orm_table("messages");
    $fq->where("id", $msgId);
    $fq->limit(1);
    $existing = pg_first_row($fq->selectJson());

    $q = orm_table("messages");
    $q->where("id", $msgId);
    $q->where("author", $me);
    $q->delete();

    if ($existing["chat_id"] !== "") {
        cache_del("chat_msgs:" . $existing["chat_id"]);
    }
    $out = json_ok(["id" => $msgId, "deleted" => "true"]);
    ws_broadcast("{\"event\":\"message.deleted\",\"data\":" . $out . "}");
    return $out;
}

function chats_service_react_message(string $token, string $msgId, string $emoji): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    if ($msgId === "" || $emoji === "") {
        return json_error("validation_error", "Укажите message_id и emoji");
    }
    $q = orm_table("messages");
    $q->where("id", $msgId);
    $q->limit(1);
    $row = pg_first_row($q->selectJson());
    if ($row["id"] === "") {
        return json_error("not_found", "Сообщение не найдено");
    }
    $cur = $row["reactions"];
    $next = $cur;
    if ($next === "") {
        $next = $emoji;
    } else {
        $next = $next . " " . $emoji;
    }
    $u = orm_table("messages");
    $u->where("id", $msgId);
    $u->update(["reactions" => $next]);

    if ($row["chat_id"] !== "") {
        cache_del("chat_msgs:" . $row["chat_id"]);
    }
    $out = json_ok(["id" => $msgId, "reactions" => $next]);
    ws_broadcast("{\"event\":\"message.reacted\",\"data\":" . $out . "}");
    return $out;
}
