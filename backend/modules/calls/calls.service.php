<?php

function calls_count_members(string $csv): int {
    $parts = explode(",", $csv);
    $cnt = 0;
    foreach ($parts as $p) {
        if (trim($p) !== "") {
            $cnt = $cnt + 1;
        }
    }
    return $cnt;
}

function calls_post_system_card(string $chatId, string $host, string $statusLabel, int $durationSec, bool $withVideo, string $roomId): void {
    if ($chatId === "") {
        return;
    }
    $vidFlag = $withVideo ? "1" : "0";
    $cardText = "[call_log:" . $statusLabel . "|" . to_string($durationSec) . "|" . $vidFlag . "|" . $roomId . "]";
    $mid = gen_id("msg");
    $now = now_ms();
    $stored = vproto_encrypt($cardText, vproto_key());
    $ins = orm_table("messages");
    $ins->insert([
        "id" => $mid,
        "chat_id" => $chatId,
        "author" => $host,
        "text" => $stored,
        "pinned" => "false",
        "read_by" => "," . $host . ",",
        "is_e2ee" => "false",
        "expires_at" => "0",
        "scheduled_at" => "0",
        "ts" => $now
    ]);
    cache_del("chat_msgs:" . $chatId);
    $json = json_encode([
        "id" => $mid,
        "chat_id" => $chatId,
        "author" => $host,
        "text" => $cardText,
        "reactions" => "",
        "pinned" => "false",
        "read_by" => "," . $host . ",",
        "ts" => $now
    ]);
    ws_broadcast("{\"event\":\"message.new\",\"data\":" . $json . "}");
}

function calls_service_create(
    string $token,
    string $title,
    string $isGroupRaw = "false",
    string $chatIdRaw = "",
    string $withVideoRaw = "false",
    string $e2eeRaw = "false"
): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $roomTitle = sanitize_text($title);
    if ($roomTitle === "") {
        $roomTitle = "Голосовой звонок";
    }
    $isGrp = ($isGroupRaw === "true" || $isGroupRaw === "1" || $isGroupRaw === "t") ? "true" : "false";
    $withVid = ($withVideoRaw === "true" || $withVideoRaw === "1" || $withVideoRaw === "t") ? "true" : "false";
    $e2eeOn = ($e2eeRaw === "true" || $e2eeRaw === "1" || $e2eeRaw === "t") ? "true" : "false";
    $chatId = trim($chatIdRaw);
    $rid = gen_id("call");
    $now = now_ms();
    $initMembers = "," . $me . ",";
    $ins = orm_table("call_rooms");
    $ins->insert([
        "id" => $rid,
        "title" => $roomTitle,
        "codec" => "opus-48khz-hd",
        "host" => $me,
        "participants" => "1",
        "status" => "calling",
        "is_group" => $isGrp,
        "active_members" => $initMembers,
        "chat_id" => $chatId,
        "invited_users" => $initMembers,
        "with_video" => $withVid,
        "e2ee_enabled" => $e2eeOn,
        "recording_active" => "false",
        "ended_at" => "0",
        "created_at" => $now
    ]);
    $json = json_created([
        "id" => $rid,
        "title" => $roomTitle,
        "codec" => "opus-48khz-hd",
        "host" => $me,
        "participants" => "1",
        "status" => "calling",
        "is_group" => $isGrp,
        "active_members" => $initMembers,
        "chat_id" => $chatId,
        "with_video" => $withVid,
        "e2ee_enabled" => $e2eeOn,
        "recording_active" => "false",
        "ended_at" => "0",
        "created_at" => $now
    ]);
    ws_broadcast("{\"event\":\"call.created\",\"data\":" . $json . "}");
    return $json;
}

function calls_service_join(string $token, string $roomId): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    if ($roomId === "") {
        return json_error("validation_error", "Укажите room_id");
    }
    $fq = orm_table("call_rooms");
    $fq->where("id", $roomId);
    $fq->limit(1);
    $room = pg_first_row($fq->selectJson());
    if ($room["id"] === "") {
        return json_error("not_found", "Звонок не найден");
    }
    if ($room["status"] === "closed") {
        return json_error("call_closed", "Звонок уже завершён и закрыт");
    }

    // Clear pending incoming call invite quietly on accept
    cache_del("incoming_call:" . $me);

    $members = $room["active_members"];
    if ($members === "") {
        $members = ",";
    }
    if (!str_contains($members, "," . $me . ",")) {
        $members = $members . $me . ",";
    }
    $cnt = calls_count_members($members);
    $nextStatus = ($cnt >= 2) ? "active" : $room["status"];
    if ($nextStatus === "") {
        $nextStatus = "calling";
    }

    $u = orm_table("call_rooms");
    $u->where("id", $roomId);
    $u->update([
        "active_members" => $members,
        "participants" => to_string($cnt),
        "status" => $nextStatus
    ]);

    $roomPayload = json_ok([
        "id" => $roomId,
        "room_id" => $roomId,
        "title" => $room["title"],
        "codec" => "opus-48khz-hd",
        "host" => $room["host"],
        "participants" => to_string($cnt),
        "status" => $nextStatus,
        "is_group" => $room["is_group"],
        "active_members" => $members,
        "joined" => "true"
    ]);
    ws_broadcast("{\"event\":\"call.updated\",\"data\":" . $roomPayload . "}");
    return $roomPayload;
}

function calls_service_leave(string $token, string $roomId): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $fq = orm_table("call_rooms");
    $fq->where("id", $roomId);
    $fq->limit(1);
    $room = pg_first_row($fq->selectJson());
    if ($room["id"] === "" || $room["status"] === "closed") {
        return json_ok(["room_id" => $roomId, "left" => "true", "status" => "closed", "participants" => "0"]);
    }

    $members = $room["active_members"];
    $nextMembers = str_replace("," . $me . ",", ",", $members);
    $cnt = calls_count_members($nextMembers);
    $curStatus = $room["status"];

    // Close rule:
    // - If 0 remain -> closed
    // - If 1 remains AND status is NOT 'calling' (i.e. call was already active) -> closed
    // - If >= 2 remain (group call) -> remains 'active', so anyone can rejoin until closed!
    $shouldClose = ($cnt <= 0) || ($cnt === 1 && $curStatus !== "calling");

    if ($shouldClose) {
        $ended = now_ms();
        $u = orm_table("call_rooms");
        $u->where("id", $roomId);
        $u->update([
            "active_members" => "",
            "participants" => "0",
            "status" => "closed",
            "recording_active" => "false",
            "ended_at" => $ended
        ]);
        $durSec = ($ended - to_int($room["created_at"])) / 1000;
        if ($durSec < 0) {
            $durSec = 0;
        }
        $wasActive = ($curStatus === "active");
        $cardStatus = $wasActive ? "ended" : "missed";
        $isVid = ($room["with_video"] === "t" || $room["with_video"] === "true");
        if ($room["chat_id"] !== "") {
            calls_post_system_card($room["chat_id"], $room["host"], $cardStatus, $durSec, $isVid, $roomId);
        }
        $closedPayload = json_ok([
            "id" => $roomId,
            "room_id" => $roomId,
            "title" => $room["title"],
            "codec" => $room["codec"],
            "host" => $room["host"],
            "participants" => "0",
            "status" => "closed",
            "is_group" => $room["is_group"],
            "active_members" => "",
            "ended_at" => $ended,
            "left" => "true"
        ]);
        ws_broadcast("{\"event\":\"call.updated\",\"data\":" . $closedPayload . "}");
        ws_broadcast("{\"event\":\"call.closed\",\"data\":" . $closedPayload . "}");
        return $closedPayload;
    }

    $nextStatus = ($cnt >= 2) ? "active" : "calling";
    $u = orm_table("call_rooms");
    $u->where("id", $roomId);
    $u->update([
        "active_members" => $nextMembers,
        "participants" => to_string($cnt),
        "status" => $nextStatus
    ]);
    $updPayload = json_ok([
        "id" => $roomId,
        "room_id" => $roomId,
        "title" => $room["title"],
        "codec" => $room["codec"],
        "host" => $room["host"],
        "participants" => to_string($cnt),
        "status" => $nextStatus,
        "is_group" => $room["is_group"],
        "active_members" => $nextMembers,
        "left" => "true"
    ]);
    ws_broadcast("{\"event\":\"call.updated\",\"data\":" . $updPayload . "}");
    return $updPayload;
}

function calls_service_list(): string {
    $q = orm_table("call_rooms");
    $q->select("id, title, codec, host, participants, status, is_group, active_members, ended_at, created_at");
    $q->orderBy("created_at", "DESC");
    $q->limit(30);
    return $q->selectJson();
}

function calls_service_invite(string $token, string $peerRaw, string $roomId, string $title, string $withVideo): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $peer = str_replace("@", "", trim($peerRaw));
    if ($peer === "" || $roomId === "") {
        return json_error("validation_error", "Укажите собеседника и room_id");
    }
    $privErr = privacy_can_interact($me, $peer, "call");
    if ($privErr !== "") {
        return json_error("forbidden", $privErr);
    }
    // Track invited user + auto-resolve DM chat_id for call history and system cards
    $rq = orm_table("call_rooms");
    $rq->select("id, invited_users, chat_id, is_group");
    $rq->where("id", $roomId);
    $rq->limit(1);
    $rRow = pg_first_row($rq->selectJson());
    if ($rRow["id"] !== "") {
        $inv = $rRow["invited_users"];
        if ($inv === "") {
            $inv = "," . $me . ",";
        }
        if (!str_contains($inv, "," . $peer . ",")) {
            $inv = $inv . $peer . ",";
        }
        $cid = $rRow["chat_id"];
        if ($cid === "" && $rRow["is_group"] !== "t" && $rRow["is_group"] !== "true") {
            $a = $me;
            $b = $peer;
            if ($a > $b) {
                $a = $peer;
                $b = $me;
            }
            $cid = "dm_" . $a . "_" . $b;
        }
        $ru = orm_table("call_rooms");
        $ru->where("id", $roomId);
        $ru->update([
            "invited_users" => $inv,
            "chat_id" => $cid,
            "with_video" => ($withVideo === "true" || $withVideo === "1") ? "true" : "false"
        ]);
    }
    $payload = json_encode([
        "room_id" => $roomId,
        "title" => $title,
        "from" => $me,
        "to" => $peer,
        "with_video" => $withVideo,
        "ts" => now_ms()
    ]);
    cache_set("incoming_call:" . $peer, $payload, 60);
    ws_broadcast("{\"event\":\"call.invite\",\"data\":" . $payload . "}");
    $callKind = ($withVideo === "true" || $withVideo === "1") ? "видеозвонок" : "звонок";
    push_notify_user($peer, "Входящий " . $callKind . " · Vondic", "Звонит @" . $me . " — откройте Vondic, чтобы ответить", "/web", "vondic-call-" . $roomId);
    return $payload;
}

function calls_service_incoming(string $token): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $raw = cache_get("incoming_call:" . $me);
    if ($raw === "") {
        return json_ok(["active" => "false"]);
    }
    return $raw;
}

function calls_service_decline(string $token, string $roomId, string $peerRaw): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    cache_del("incoming_call:" . $me);
    $peer = str_replace("@", "", trim($peerRaw));
    if ($peer !== "") {
        cache_del("incoming_call:" . $peer);
    }
    if ($roomId !== "") {
        $fq = orm_table("call_rooms");
        $fq->where("id", $roomId);
        $fq->limit(1);
        $room = pg_first_row($fq->selectJson());
        $isGrp = ($room["is_group"] === "t" || $room["is_group"] === "true");
        if ($room["id"] !== "" && !$isGrp && $room["status"] === "calling") {
            $ended = now_ms();
            $u = orm_table("call_rooms");
            $u->where("id", $roomId);
            $u->update([
                "status" => "closed",
                "participants" => "0",
                "active_members" => "",
                "ended_at" => $ended
            ]);
            $closed = json_ok([
                "id" => $roomId,
                "room_id" => $roomId,
                "status" => "closed",
                "participants" => "0",
                "active_members" => ""
            ]);
            ws_broadcast("{\"event\":\"call.updated\",\"data\":" . $closed . "}");
            ws_broadcast("{\"event\":\"call.closed\",\"data\":" . $closed . "}");
        }
    }
    $out = json_ok(["room_id" => $roomId, "by" => $me, "declined" => "true"]);
    ws_broadcast("{\"event\":\"call.declined\",\"data\":" . $out . "}");
    return $out;
}

function calls_service_sfu_token(string $token, string $roomId): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $lkUrl = env_get("LIVEKIT_URL");
    $lkKey = env_get("LIVEKIT_API_KEY");
    $lkSec = env_get("LIVEKIT_API_SECRET");
    $turnUrl = env_get("TURN_URL");
    $turnUser = env_get("TURN_USER");
    $turnPass = env_get("TURN_PASS");

        if ($lkUrl !== "" && $lkKey !== "" && $lkSec !== "") {
        $nowSec = now_ms() / 1000;
        $exp = $nowSec + 3600;
        $claims = "{\"iss\":\"" . $lkKey . "\",\"sub\":\"" . $me . "\",\"nbf\":" . to_string($nowSec) . ",\"exp\":" . to_string($exp) . ",\"video\":{\"roomJoin\":true,\"room\":\"" . pg_ident($roomId) . "\",\"canPublish\":true,\"canSubscribe\":true}}";
        $sfuJwt = jwt_sign($claims, $lkSec);
        $e2eeKey = substr(sha256_hex("sframe:" . $roomId . ":" . jwt_secret()), 0, 32);
        return json_ok([
            "mode" => "sfu",
            "livekit_url" => $lkUrl,
            "sfu_token" => $sfuJwt,
            "e2ee_passphrase" => $e2eeKey,
            "stun_url" => "stun:lk.vondic.ru:3478",
            "turn_url" => $turnUrl,
            "turn_user" => $turnUser,
            "turn_pass" => $turnPass
        ]);
    }
    return json_ok([
        "mode" => "p2p",
        "livekit_url" => "",
        "sfu_token" => "",
        "e2ee_passphrase" => "",
        "turn_url" => $turnUrl,
        "turn_user" => $turnUser,
        "turn_pass" => $turnPass
    ]);
}

function calls_service_history(string $token): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $like = "%," . $me . ",%";
    return pg_exec_params(
        "SELECT id, title, host, status, is_group, chat_id, invited_users, active_members, with_video, e2ee_enabled, recording_active, created_at, ended_at "
        . "FROM call_rooms "
        . "WHERE host = $1 OR invited_users LIKE $2 OR active_members LIKE $2 "
        . "ORDER BY created_at DESC LIMIT 60",
        [$me, $like]
    );
}

function calls_service_recording(string $token, string $roomId, bool $active): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    if ($roomId === "") {
        return json_error("validation_error", "Укажите room_id");
    }
    $flag = $active ? "true" : "false";
    $u = orm_table("call_rooms");
    $u->where("id", $roomId);
    $u->update(["recording_active" => $flag]);
    $out = json_ok([
        "room_id" => $roomId,
        "recording_active" => $flag,
        "by" => $me,
        "ts" => to_string(now_ms())
    ]);
    ws_broadcast("{\"event\":\"call.recording\",\"data\":" . $out . "}");
    return $out;
}

function calls_service_save_recording(
    string $token,
    string $roomId,
    string $mediaUrlRaw,
    string $isVideoRaw,
    int $durationSec
): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $mediaUrl = trim($mediaUrlRaw);
    if ($mediaUrl === "") {
        return json_error("validation_error", "Укажите media_url");
    }
    $hostUser = $me;
    $roomTitle = "Звонок";
    if ($roomId !== "") {
        $fq = orm_table("call_rooms");
        $fq->where("id", $roomId);
        $fq->limit(1);
        $room = pg_first_row($fq->selectJson());
        if ($room["id"] !== "") {
            if ($room["host"] !== "") {
                $hostUser = $room["host"];
            }
            if ($room["title"] !== "") {
                $roomTitle = $room["title"];
            }
        }
    }

    $isVid = ($isVideoRaw === "true" || $isVideoRaw === "1");
    $durStr = ($durationSec > 0) ? (" · " . to_string($durationSec) . " сек.") : "";
    $caption = "Запись звонка «" . sanitize_text($roomTitle) . "»" . $durStr;
    $msgText = $isVid
        ? ("[video:" . $mediaUrl . "|" . $caption . "]")
        : ("[audio:" . $mediaUrl . "]");

    $savedChatId = "saved_" . $hostUser;
    $mid = gen_id("msg");
    $now = now_ms();
    $ins = orm_table("messages");
    $ins->insert([
        "id" => $mid,
        "chat_id" => $savedChatId,
        "author" => $hostUser,
        "text" => vproto_encrypt($msgText, vproto_key()),
        "pinned" => "false",
        "silent" => "false",
        "read_by" => ",",
        "is_e2ee" => "false",
        "expires_at" => "0",
        "scheduled_at" => "0",
        "ts" => $now
    ]);
    cache_del("chat_msgs:" . $savedChatId);

    $msgPayload = json_encode([
        "id" => $mid,
        "chat_id" => $savedChatId,
        "author" => $hostUser,
        "text" => $msgText,
        "reactions" => "",
        "pinned" => "false",
        "read_by" => ",",
        "ts" => $now
    ]);
    ws_broadcast("{\"event\":\"message.new\",\"data\":" . $msgPayload . "}");

    return json_ok([
        "saved" => "true",
        "host" => $hostUser,
        "chat_id" => $savedChatId,
        "message_id" => $mid
    ]);
}
