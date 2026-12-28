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

function chats_service_create(
    string $token,
    string $title,
    string $isGroup,
    string $description = "",
    string $avatarUrl = "",
    string $initialMembers = ""
): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $safeTitle = sanitize_text($title);
    if ($safeTitle === "") {
        return json_error("validation_error", "Укажите название группы");
    }
    $cid = gen_id("chat");
    $grp = ($isGroup === "true" || $isGroup === "1") ? "true" : "false";
    $members = "," . $me . ",";

    if ($initialMembers !== "") {
        $list = explode(",", $initialMembers);
        foreach ($list as $rawU) {
            $u = pg_ident(str_replace("@", "", trim($rawU)));
            if ($u !== "" && $u !== $me && !str_contains($members, "," . $u . ",")) {
                $uq = orm_table("users");
                $uq->select("id");
                $uq->where("username", $u);
                $uq->limit(1);
                $uRow = pg_first_row($uq->selectJson());
                if ($uRow["id"] !== "") {
                    $members .= $u . ",";
                }
            }
        }
    }

    $safeDesc = sanitize_text($description);
    $safeAvatar = ($avatarUrl === "") ? "" : safe_url($avatarUrl);
    $ins = orm_table("chats");
    $ins->insert([
        "id" => $cid,
        "title" => $safeTitle,
        "description" => $safeDesc,
        "avatar_url" => $safeAvatar,
        "is_group" => $grp,
        "members" => $members,
        "created_by" => $me,
        "created_at" => now_ms()
    ]);
    $out = json_created([
        "id" => $cid,
        "title" => $safeTitle,
        "description" => $safeDesc,
        "avatar_url" => $safeAvatar,
        "wallpaper" => "default",
        "accent_color" => "",
        "pinned" => "false",
        "muted" => "false",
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
    $peer = pg_ident(str_replace("@", "", trim($peerRaw)));
    if ($peer === "" || $peer === $me) {
        return json_error("validation_error", "Укажите собеседника");
    }
    // Verify target user exists (works for BOTH contacts and non-contacts!)
    $uq = orm_table("users");
    $uq->select("id, username");
    $uq->where("username", $peer);
    $uq->limit(1);
    $uRow = pg_first_row($uq->selectJson());
    if ($uRow["id"] === "") {
        return json_error("not_found", "Пользователь @{$peer} не найден");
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
    $q->select("id, title, description, avatar_url, wallpaper, accent_color, pinned, muted, is_group, members, created_by, created_at");
    $q->whereLike("members", "," . $me . ",");
    $q->orderByRaw("pinned DESC, created_at DESC");
    $q->limit(50);
    return $q->selectJson();
}

function chats_service_update(
    string $token,
    string $chatId,
    string $title,
    string $description,
    string $avatarUrl,
    string $wallpaper,
    string $accentColor,
    string $pinned,
    string $muted
): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    if ($chatId === "") {
        return json_error("validation_error", "Укажите chat_id");
    }
    if (!chats_user_can_access($me, $chatId)) {
        log_security("IDOR: @{$me} попытался изменить чужой чат {$chatId}");
        return json_error("forbidden", "Нет доступа к этому чату");
    }

    // Ensure Saved Messages also has a persisted row for personalization!
    if ($chatId === "saved_" . $me) {
        $chk = orm_table("chats");
        $chk->select("id");
        $chk->where("id", $chatId);
        $chk->limit(1);
        $ex = pg_first_row($chk->selectJson());
        if ($ex["id"] === "") {
            $ins = orm_table("chats");
            $ins->insert([
                "id" => $chatId,
                "title" => "Избранное",
                "is_group" => "false",
                "members" => "," . $me . ",",
                "created_by" => $me,
                "created_at" => now_ms()
            ]);
        }
    }

    $q = orm_table("chats");
    $q->where("id", $chatId);
    $q->limit(1);
    $cur = pg_first_row($q->selectJson());
    if ($cur["id"] === "") {
        return json_error("not_found", "Чат не найден");
    }

    $newTitle = ($title !== "") ? sanitize_text($title) : $cur["title"];
    $newDesc = sanitize_text($description);
    $newAvatar = ($avatarUrl === "") ? "" : safe_url($avatarUrl);
    $newWall = ($wallpaper !== "") ? sanitize_text($wallpaper) : ($cur["wallpaper"] ?? "default");
    $newAccent = sanitize_text($accentColor);
    $newPinned = ($pinned === "true" || $pinned === "t" || $pinned === "1") ? "true" : "false";
    $newMuted = ($muted === "true" || $muted === "t" || $muted === "1") ? "true" : "false";

    $u = orm_table("chats");
    $u->where("id", $chatId);
    $u->update([
        "title" => $newTitle,
        "description" => $newDesc,
        "avatar_url" => $newAvatar,
        "wallpaper" => $newWall,
        "accent_color" => $newAccent,
        "pinned" => $newPinned,
        "muted" => $newMuted
    ]);

    $out = json_ok([
        "id" => $chatId,
        "title" => $newTitle,
        "description" => $newDesc,
        "avatar_url" => $newAvatar,
        "wallpaper" => $newWall,
        "accent_color" => $newAccent,
        "pinned" => $newPinned,
        "muted" => $newMuted,
        "is_group" => $cur["is_group"],
        "members" => $cur["members"],
        "created_by" => $cur["created_by"]
    ]);
    ws_broadcast("{\"event\":\"chat.updated\",\"data\":" . $out . "}");
    return $out;
}

function chats_service_add_member(string $token, string $chatId, string $memberRaw): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $member = pg_ident(str_replace("@", "", trim($memberRaw)));
    if ($chatId === "" || $member === "") {
        return json_error("validation_error", "Укажите chat_id и имя участника");
    }
    if (!chats_user_can_access($me, $chatId)) {
        return json_error("forbidden", "Нет доступа к чату");
    }
    $uq = orm_table("users");
    $uq->select("id, username");
    $uq->where("username", $member);
    $uq->limit(1);
    $uRow = pg_first_row($uq->selectJson());
    if ($uRow["id"] === "") {
        return json_error("not_found", "Пользователь @{$member} не найден");
    }

    $cq = orm_table("chats");
    $cq->where("id", $chatId);
    $cq->limit(1);
    $chat = pg_first_row($cq->selectJson());
    if ($chat["is_group"] !== "t" && $chat["is_group"] !== "true") {
        return json_error("validation_error", "Участников можно добавлять только в групповые чаты");
    }
    $members = $chat["members"];
    if (str_contains($members, "," . $member . ",")) {
        return json_ok(["id" => $chatId, "members" => $members, "added" => "false"]);
    }
    $nextMembers = $members . $member . ",";
    $u = orm_table("chats");
    $u->where("id", $chatId);
    $u->update(["members" => $nextMembers]);

    $out = json_ok([
        "id" => $chatId,
        "title" => $chat["title"],
        "description" => $chat["description"],
        "avatar_url" => $chat["avatar_url"],
        "wallpaper" => $chat["wallpaper"],
        "accent_color" => $chat["accent_color"],
        "pinned" => $chat["pinned"],
        "muted" => $chat["muted"],
        "is_group" => $chat["is_group"],
        "members" => $nextMembers,
        "created_by" => $chat["created_by"]
    ]);
    ws_broadcast("{\"event\":\"chat.new\",\"data\":" . $out . "}");
    ws_broadcast("{\"event\":\"chat.updated\",\"data\":" . $out . "}");
    return $out;
}

function chats_service_remove_member(string $token, string $chatId, string $memberRaw): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $member = pg_ident(str_replace("@", "", trim($memberRaw)));
    if ($chatId === "" || $member === "") {
        return json_error("validation_error", "Укажите chat_id и участника");
    }
    $cq = orm_table("chats");
    $cq->where("id", $chatId);
    $cq->limit(1);
    $chat = pg_first_row($cq->selectJson());
    if ($chat["id"] === "") {
        return json_error("not_found", "Чат не найден");
    }
    if ($member !== $me && $chat["created_by"] !== $me) {
        return json_error("forbidden", "Удалять других участников может только создатель группы");
    }
    $nextMembers = str_replace("," . $member . ",", ",", $chat["members"]);
    $u = orm_table("chats");
    $u->where("id", $chatId);
    $u->update(["members" => $nextMembers]);

    $out = json_ok([
        "id" => $chatId,
        "members" => $nextMembers,
        "removed" => $member
    ]);
    ws_broadcast("{\"event\":\"chat.updated\",\"data\":" . $out . "}");
    return $out;
}

function chats_service_delete(string $token, string $chatId): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    if (!chats_user_can_access($me, $chatId)) {
        return json_error("forbidden", "Нет доступа к чату");
    }
    $dm = orm_table("messages");
    $dm->where("chat_id", $chatId);
    $dm->delete();
    cache_del("chat_msgs:" . $chatId);

    if ($chatId !== "saved_" . $me) {
        $dc = orm_table("chats");
        $dc->where("id", $chatId);
        $dc->delete();
    }
    $out = json_ok(["id" => $chatId, "deleted" => "true"]);
    ws_broadcast("{\"event\":\"chat.deleted\",\"data\":" . $out . "}");
    return $out;
}

function chats_service_send_message(
    string $token,
    string $chatId,
    string $text,
    string $replyToId = "",
    string $replyAuthor = "",
    string $replyPreview = "",
    string $forwardedFrom = ""
): string {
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
    $safeReplyId = sanitize_text($replyToId);
    $safeReplyAuthor = sanitize_text($replyAuthor);
    $safeReplyPreview = sanitize_text($replyPreview);
    $safeForwarded = sanitize_text($forwardedFrom);
    $mid = gen_id("msg");
    $ts = now_ms();
    $storedText = vproto_encrypt($safeText, vproto_key());
    $ins = orm_table("messages");
    $ins->insert([
        "id" => $mid,
        "chat_id" => $chatId,
        "author" => $me,
        "text" => $storedText,
        "reply_to_id" => $safeReplyId,
        "reply_author" => $safeReplyAuthor,
        "reply_preview" => $safeReplyPreview,
        "forwarded_from" => $safeForwarded,
        "pinned" => "false",
        "read_by" => "," . $me . ",",
        "ts" => $ts
    ]);
    cache_del("chat_msgs:" . $chatId);
    $json = json_encode([
        "id" => $mid,
        "chat_id" => $chatId,
        "author" => $me,
        "text" => $safeText,
        "reactions" => "",
        "reply_to_id" => $safeReplyId,
        "reply_author" => $safeReplyAuthor,
        "reply_preview" => $safeReplyPreview,
        "forwarded_from" => $safeForwarded,
        "pinned" => "false",
        "read_by" => "," . $me . ",",
        "ts" => $ts
    ]);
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

function chats_service_get_messages(string $token, string $chatId, int $beforeTs = 0, int $limitVal = 50): string {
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
    $lim = ($limitVal > 0 && $limitVal <= 150) ? $limitVal : 50;
    if ($beforeTs <= 0 && $lim === 50) {
        $cacheKey = "chat_msgs:" . $chatId;
        $raw = cache_get($cacheKey);
        if ($raw === "") {
            $q = orm_table("messages");
            $q->where("chat_id", $chatId);
            $q->orderBy("ts", "DESC");
            $q->limit(50);
            $raw = $q->selectJson();
            cache_set($cacheKey, $raw, 60);
        }
        return vproto_decrypt_json($raw, vproto_key());
    }
    $q = orm_table("messages");
    $q->where("chat_id", $chatId);
    if ($beforeTs > 0) {
        $q->whereLt("ts", $beforeTs);
    }
    $q->orderBy("ts", "DESC");
    $q->limit($lim);
    return vproto_decrypt_json($q->selectJson(), vproto_key());
}

function chats_service_pin_message(string $token, string $msgId, string $pinnedVal): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    if ($msgId === "") {
        return json_error("validation_error", "Укажите message_id");
    }
    $fq = orm_table("messages");
    $fq->where("id", $msgId);
    $fq->limit(1);
    $row = pg_first_row($fq->selectJson());
    if ($row["id"] === "") {
        return json_error("not_found", "Сообщение не найдено");
    }
    if (!chats_user_can_access($me, $row["chat_id"])) {
        return json_error("forbidden", "Нет доступа к чату");
    }
    $isPin = ($pinnedVal === "false" || $pinnedVal === "0") ? "false" : "true";
    $u = orm_table("messages");
    $u->where("id", $msgId);
    $u->update(["pinned" => $isPin]);
    cache_del("chat_msgs:" . $row["chat_id"]);

    $out = json_ok([
        "id" => $msgId,
        "chat_id" => $row["chat_id"],
        "pinned" => $isPin
    ]);
    ws_broadcast("{\"event\":\"message.pinned\",\"data\":" . $out . "}");
    return $out;
}

function chats_service_mark_read(string $token, string $chatId): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    if ($chatId === "" || !chats_user_can_access($me, $chatId)) {
        return json_error("forbidden", "Нет доступа к чату");
    }
    $q = orm_table("messages");
    $q->select("id, author, read_by");
    $q->where("chat_id", $chatId);
    $q->whereNeq("author", $me);
    $q->orderBy("ts", "DESC");
    $q->limit(80);
    $rowsJson = $q->selectJson();

    // Update unread messages safely via ORM
    $needle = "," . $me . ",";
    $updated = 0;
    $pos = 0;
    while (true) {
        $idPos = strpos($rowsJson, "\"id\":\"", $pos);
        if ($idPos < 0) {
            break;
        }
        $idStart = $idPos + 6;
        $idEnd = strpos($rowsJson, "\"", $idStart);
        if ($idEnd < 0) {
            break;
        }
        $mid = substr($rowsJson, $idStart, $idEnd - $idStart);

        $rbPos = strpos($rowsJson, "\"read_by\":\"", $idEnd);
        $objEnd = strpos($rowsJson, "}", $idEnd);
        $curRb = "";
        if ($rbPos >= 0 && ($objEnd < 0 || $rbPos < $objEnd)) {
            $rbStart = $rbPos + 11;
            $rbEnd = strpos($rowsJson, "\"", $rbStart);
            if ($rbEnd >= 0) {
                $curRb = substr($rowsJson, $rbStart, $rbEnd - $rbStart);
            }
        }
        if (!str_contains($curRb, $needle)) {
            $nextRb = ($curRb === "") ? $needle : ($curRb . $me . ",");
            $u = orm_table("messages");
            $u->where("id", $mid);
            $u->update(["read_by" => $nextRb]);
            $updated = $updated + 1;
        }
        $pos = ($objEnd >= 0) ? ($objEnd + 1) : ($idEnd + 1);
    }

    if ($updated > 0) {
        cache_del("chat_msgs:" . $chatId);
        $ev = json_ok(["chat_id" => $chatId, "reader" => $me, "updated" => $updated]);
        ws_broadcast("{\"event\":\"message.read\",\"data\":" . $ev . "}");
    }
    return json_ok(["chat_id" => $chatId, "reader" => $me, "updated" => $updated]);
}

function chats_service_typing(string $token, string $chatId, string $action): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    if ($chatId === "" || !chats_user_can_access($me, $chatId)) {
        return json_error("forbidden", "Нет доступа к чату");
    }
    $act = sanitize_text($action);
    if ($act === "") {
        $act = "typing";
    }
    $out = json_ok([
        "chat_id" => $chatId,
        "username" => $me,
        "action" => $act
    ]);
    ws_broadcast("{\"event\":\"chat.typing\",\"data\":" . $out . "}");
    return $out;
}

function chats_service_link_preview(string $token, string $url): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $safe = safe_url($url);
    if ($safe === "") {
        return json_error("validation_error", "Некорректная ссылка");
    }
    return link_preview_fetch($safe);
}

function chats_service_unread_counts(string $token): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $cq = orm_table("chats");
    $cq->select("id");
    $cq->whereLike("members", "," . $me . ",");
    $cq->limit(50);
    $chatsJson = $cq->selectJson();

    $needle = "," . $me . ",";
    $counts = [];
    $pos = 0;
    while (true) {
        $idPos = strpos($chatsJson, "\"id\":\"", $pos);
        if ($idPos < 0) {
            break;
        }
        $idStart = $idPos + 6;
        $idEnd = strpos($chatsJson, "\"", $idStart);
        if ($idEnd < 0) {
            break;
        }
        $cid = substr($chatsJson, $idStart, $idEnd - $idStart);
        $pos = $idEnd + 1;

        $mq = orm_table("messages");
        $mq->select("id, read_by");
        $mq->where("chat_id", $cid);
        $mq->whereNeq("author", $me);
        $mq->orderBy("ts", "DESC");
        $mq->limit(50);
        $mJson = $mq->selectJson();

        $cnt = 0;
        $mpos = 0;
        while (true) {
            $rbPos = strpos($mJson, "\"read_by\":\"", $mpos);
            if ($rbPos < 0) {
                break;
            }
            $rbStart = $rbPos + 11;
            $rbEnd = strpos($mJson, "\"", $rbStart);
            if ($rbEnd < 0) {
                break;
            }
            $rb = substr($mJson, $rbStart, $rbEnd - $rbStart);
            if (!str_contains($rb, $needle)) {
                $cnt = $cnt + 1;
            }
            $mpos = $rbEnd + 1;
        }
        if ($cnt > 0) {
            $counts[$cid] = $cnt;
        }
    }
    return json_encode($counts);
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
