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

    // Prevent duplicate requests in either direction
    $chk1 = orm_table("friendships");
    $chk1->where("user_name", $me);
    $chk1->where("friend_name", $friendName);
    $chk1->limit(1);
    $ex1 = pg_first_row($chk1->selectJson());
    if ($ex1["id"] !== "") {
        return json_error("already_exists", "Заявка уже отправлена или вы уже друзья");
    }

    $chk2 = orm_table("friendships");
    $chk2->where("user_name", $friendName);
    $chk2->where("friend_name", $me);
    $chk2->limit(1);
    $ex2 = pg_first_row($chk2->selectJson());
    if ($ex2["id"] !== "") {
        return json_error("already_exists", "Этот пользователь уже отправил вам заявку или уже в друзьях");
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
    $fq = orm_table("friendships");
    $fq->where("id", $requestId);
    $fq->limit(1);
    $row = pg_first_row($fq->selectJson());

    $q = orm_table("friendships");
    $q->where("id", $requestId);
    $q->where("friend_name", $me);
    $q->update(["status" => "accepted"]);
    $out = json_ok([
        "id" => $requestId,
        "user_name" => $row["user_name"],
        "friend_name" => $me,
        "status" => "accepted"
    ]);
    ws_broadcast("{\"event\":\"friend.update\",\"data\":" . $out . "}");
    return $out;
}

function friends_service_remove(string $token, string $requestId): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $fq = orm_table("friendships");
    $fq->where("id", $requestId);
    $fq->limit(1);
    $row = pg_first_row($fq->selectJson());

    $q = orm_table("friendships");
    $q->where("id", $requestId);
    $q->delete();
    $out = json_ok([
        "id" => $requestId,
        "user_name" => $row["user_name"],
        "friend_name" => $row["friend_name"],
        "removed" => "true"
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
