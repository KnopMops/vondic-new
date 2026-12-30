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

function calls_service_create(string $token, string $title, string $isGroupRaw = "false"): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $roomTitle = sanitize_text($title);
    if ($roomTitle === "") {
        $roomTitle = "Голосовой звонок";
    }
    $isGrp = ($isGroupRaw === "true" || $isGroupRaw === "1" || $isGroupRaw === "t") ? "true" : "false";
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
            "ended_at" => $ended
        ]);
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
        return json_ok([
            "mode" => "sfu",
            "livekit_url" => $lkUrl,
            "sfu_token" => $sfuJwt,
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
        "turn_url" => $turnUrl,
        "turn_user" => $turnUser,
        "turn_pass" => $turnPass
    ]);
}
