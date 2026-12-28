<?php

function friends_service_request(string $token, string $friendRaw): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $friendName = str_replace("@", "", trim($friendRaw));
    if ($friendName === "" || $friendName === $me) {
        return json_error("validation_error", "Некорректный пользователь для добавления в друзья");
    }

    $uq = orm_table("users");
    $uq->where("username", $friendName);
    $uq->limit(1);
    $target = pg_first_row($uq->selectJson());
    if ($target["id"] === "") {
        return json_error("not_found", "Пользователь не найден");
    }

    $rid = gen_id("fr");
    $ins = orm_table("friendships");
    $ins->insert([
        "id" => $rid,
        "user_name" => $me,
        "friend_name" => $friendName,
        "status" => "pending",
        "created_at" => now_ms()
    ]);

    $out = json_created([
        "id" => $rid,
        "user_name" => $me,
        "friend_name" => $friendName,
        "status" => "pending"
    ]);
    ws_broadcast("{\"event\":\"friend.update\",\"data\":" . $out . "}");
    return $out;
}

function friends_service_accept(string $token, string $requestId): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $q = orm_table("friendships");
    $q->where("id", $requestId);
    $q->where("friend_name", $me);
    $q->update(["status" => "accepted"]);
    $out = json_ok([
        "id" => $requestId,
        "status" => "accepted"
    ]);
    ws_broadcast("{\"event\":\"friend.update\",\"data\":" . $out . "}");
    return $out;
}

function friends_service_list(string $token): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $q = orm_table("friendships");
    $q->select("id, user_name, friend_name, status, created_at");
    $q->where("user_name", $me);
    $q->orWhere("friend_name", $me);
    $q->orderBy("created_at", "DESC");
    return $q->selectJson();
}
