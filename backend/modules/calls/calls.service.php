<?php

function calls_service_create(string $token, string $title): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $roomTitle = $title;
    if ($roomTitle === "") {
        $roomTitle = "Голосовой звонок";
    }
    $rid = gen_id("call");
    $ins = orm_table("call_rooms");
    $ins->insert([
        "id" => $rid,
        "title" => $roomTitle,
        "codec" => "opus-48khz-hd",
        "host" => $me,
        "participants" => "1",
        "created_at" => now_ms()
    ]);
    $room = new CallRoomModel($rid, $roomTitle, 1);
    $json = $room->toJson();
    ws_broadcast("{\"event\":\"call.created\",\"data\":" . $json . "}");
    return $json;
}

function calls_service_join(string $token, string $roomId): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    // Clear pending incoming call invite quietly on accept (do NOT broadcast call.declined!)
    cache_del("incoming_call:" . $me);
    $q = orm_table("call_rooms");
    $q->where("id", $roomId);
    $q->increment("participants", 1);
    return json_ok(["room_id" => $roomId, "joined" => "true", "codec" => "opus-48khz-hd"]);
}

function calls_service_leave(string $token, string $roomId): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $q = orm_table("call_rooms");
    $q->where("id", $roomId);
    $q->decrement("participants", 1);
    return json_ok(["room_id" => $roomId, "left" => "true"]);
}

function calls_service_list(): string {
    $q = orm_table("call_rooms");
    $q->select("id, title, codec, host, participants, created_at");
    $q->whereGt("participants", 0);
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
    $payload = json_encode([
        "room_id" => $roomId,
        "title" => $title,
        "from" => $me,
        "to" => $peer,
        "with_video" => $withVideo,
        "ts" => now_ms()
    ]);
    // Persist invite for 60 seconds so it survives page reloads!
    cache_set("incoming_call:" . $peer, $payload, 60);
    ws_broadcast("{\"event\":\"call.invite\",\"data\":" . $payload . "}");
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
    $out = json_ok(["room_id" => $roomId, "by" => $me, "declined" => "true"]);
    ws_broadcast("{\"event\":\"call.declined\",\"data\":" . $out . "}");
    return $out;
}
