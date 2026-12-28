<?php

function channels_service_create(string $token, string $slug, string $title, string $description): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $safeTitle = sanitize_text($title);
    $safeDesc = sanitize_text($description);
    if ($slug === "" || $safeTitle === "") {
        return json_error("validation_error", "Укажите slug и название канала");
    }
    $ins = orm_table("channels");
    $ins->insert([
        "slug" => pg_ident($slug),
        "title" => $safeTitle,
        "description" => $safeDesc,
        "owner" => $me,
        "subscribers" => "1",
        "verified" => "false",
        "created_at" => now_ms()
    ]);
    return json_created([
        "slug" => pg_ident($slug),
        "title" => $safeTitle,
        "owner" => $me,
        "subscribers" => "1"
    ]);
}

function channels_service_list(): string {
    $q = orm_table("channels");
    $q->select("slug, title, description, owner, subscribers, verified");
    $q->orderBy("subscribers", "DESC");
    $q->limit(50);
    return $q->selectJson();
}

function channels_service_subscribe(string $token, string $slug): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $q = orm_table("channels");
    $q->where("slug", $slug);
    $q->increment("subscribers", 1);
    return json_ok(["slug" => $slug, "subscribed" => "true"]);
}

function channels_service_publish(string $token, string $slug, string $text): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    if ($slug === "" || $text === "") {
        return json_error("validation_error", "Укажите slug канала и текст поста");
    }
    $cq = orm_table("channels");
    $cq->where("slug", $slug);
    $cq->limit(1);
    $ch = pg_first_row($cq->selectJson());
    if ($ch["slug"] === "") {
        return json_error("not_found", "Канал не найден");
    }
    if ($ch["owner"] !== "" && $ch["owner"] !== $me) {
        return json_error("forbidden", "Публиковать посты может только владелец канала");
    }
    $safeText = sanitize_text($text);
    $pid = gen_id("post");
    $storedText = vproto_encrypt($safeText, vproto_key());
    $ins = orm_table("channel_posts");
    $ins->insert([
        "id" => $pid,
        "channel_slug" => $slug,
        "author" => $me,
        "text" => $storedText,
        "views" => "1",
        "created_at" => now_ms()
    ]);
    cache_del("ch_posts:" . $slug);
    return json_created([
        "id" => $pid,
        "channel_slug" => $slug,
        "author" => $me,
        "text" => $safeText
    ]);
}

function channels_service_posts(string $slug): string {
    $cacheKey = "ch_posts:" . $slug;
    $raw = cache_get($cacheKey);
    if ($raw === "") {
        $q = orm_table("channel_posts");
        $q->where("channel_slug", $slug);
        $q->orderBy("created_at", "DESC");
        $q->limit(50);
        $raw = $q->selectJson();
        cache_set($cacheKey, $raw, 60);
    }
    return vproto_decrypt_json($raw, vproto_key());
}

function channels_service_update(string $token, string $slug, string $title, string $description): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $cq = orm_table("channels");
    $cq->where("slug", $slug);
    $cq->limit(1);
    $ch = pg_first_row($cq->selectJson());
    if ($ch["slug"] === "") {
        return json_error("not_found", "Канал не найден");
    }
    if ($ch["owner"] !== "" && $ch["owner"] !== $me) {
        return json_error("forbidden", "Редактировать канал может только его владелец");
    }
    $newTitle = ($title !== "") ? sanitize_text($title) : $ch["title"];
    $newDesc = sanitize_text($description);
    $u = orm_table("channels");
    $u->where("slug", $slug);
    $u->update([
        "title" => $newTitle,
        "description" => $newDesc
    ]);
    return json_ok([
        "slug" => $slug,
        "title" => $newTitle,
        "description" => $newDesc,
        "owner" => $ch["owner"],
        "subscribers" => $ch["subscribers"]
    ]);
}
