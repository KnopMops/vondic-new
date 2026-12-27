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
