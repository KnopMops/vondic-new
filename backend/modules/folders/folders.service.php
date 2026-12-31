<?php

function folders_service_list(string $token): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $q = orm_table("chat_folders");
    $q->where("username", $me);
    $q->orderBy("created_at", "ASC");
    $q->limit(25);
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
        "share_code" => "",
        "created_at" => now_ms()
    ]);
    return json_created([
        "id" => $fid,
        "username" => $me,
        "title" => $safeTitle,
        "chat_ids" => $safeIds,
        "share_code" => ""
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

function folders_service_share(string $token, string $folderId): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $q = orm_table("chat_folders");
    $q->where("id", $folderId);
    $q->where("username", $me);
    $q->limit(1);
    $row = pg_first_row($q->selectJson());
    if ($row["id"] === "") {
        return json_error("not_found", "Папка не найдена");
    }
    $code = $row["share_code"];
    if ($code === "") {
        $code = "vfold_" . substr(sha256_hex($folderId . ":" . to_string(now_ms())), 0, 12);
        $u = orm_table("chat_folders");
        $u->where("id", $folderId);
        $u->update(["share_code" => $code]);
    }
    return json_ok([
        "id" => $folderId,
        "share_code" => $code,
        "link" => "vondic://folder/" . $code
    ]);
}

function folders_service_import(string $token, string $codeRaw): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $code = sanitize_text(str_replace("vondic://folder/", "", trim($codeRaw)));
    if ($code === "") {
        return json_error("validation_error", "Укажите код папки");
    }
    $q = orm_table("chat_folders");
    $q->where("share_code", $code);
    $q->limit(1);
    $src = pg_first_row($q->selectJson());
    if ($src["id"] === "") {
        return json_error("not_found", "Общая папка не найдена");
    }
    $fid = gen_id("fld");
    $ins = orm_table("chat_folders");
    $ins->insert([
        "id" => $fid,
        "username" => $me,
        "title" => $src["title"],
        "chat_ids" => $src["chat_ids"],
        "share_code" => "",
        "created_at" => now_ms()
    ]);
    return json_created([
        "id" => $fid,
        "username" => $me,
        "title" => $src["title"],
        "chat_ids" => $src["chat_ids"],
        "imported" => "true"
    ]);
}
