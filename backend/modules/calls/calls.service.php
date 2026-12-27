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
    $safe = pg_escape($roomId);
    pg_sql("UPDATE call_rooms SET participants = participants + 1 WHERE id = '" . $safe . "'");
    return json_ok(["room_id" => $roomId, "joined" => "true", "codec" => "opus-48khz-hd"]);
}

function calls_service_leave(string $token, string $roomId): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $safe = pg_escape($roomId);
    pg_sql("UPDATE call_rooms SET participants = GREATEST(participants - 1, 0) WHERE id = '" . $safe . "'");
    return json_ok(["room_id" => $roomId, "left" => "true"]);
}

function calls_service_list(): string {
    return pg_sql("SELECT id, title, codec, host, participants, created_at FROM call_rooms WHERE participants > 0 ORDER BY created_at DESC LIMIT 30");
}
