<?php

function folders_service_list(string $token): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $q = orm_table("chat_folders");
    $q->where("username", $me);
    $q->orderBy("created_at", "ASC");
    $q->limit(20);
    return $q->selectJson();
}

function folders_service_create(string $token, string $title, string $chatIds): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $safeTitle = sanitize_text($title);
    if ($safeTitle === "") {
        return json_error("validation_error", "Укажите название папки");
    }
    $fid = gen_id("fld");
    $safeIds = sanitize_text($chatIds);
    $ins = orm_table("chat_folders");
    $ins->insert([
        "id" => $fid,
        "username" => $me,
        "title" => $safeTitle,
        "chat_ids" => $safeIds,
        "created_at" => now_ms()
    ]);
    return json_created([
        "id" => $fid,
        "username" => $me,
        "title" => $safeTitle,
        "chat_ids" => $safeIds
    ]);
}

function folders_service_delete(string $token, string $folderId): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $d = orm_table("chat_folders");
    $d->where("id", $folderId);
    $d->where("username", $me);
    $d->delete();
    return json_ok(["id" => $folderId, "deleted" => "true"]);
}
