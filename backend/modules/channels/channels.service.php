<?php

function channels_service_create(string $token, string $slug, string $title, string $description): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    if ($slug === "" || $title === "") {
        return json_error("validation_error", "Укажите slug и название канала");
    }
    $ins = orm_table("channels");
    $ins->insert([
        "slug" => $slug,
        "title" => $title,
        "description" => $description,
        "owner" => $me,
        "subscribers" => "1",
        "verified" => "false",
        "created_at" => now_ms()
    ]);
    return json_created([
        "slug" => $slug,
        "title" => $title,
        "owner" => $me,
        "subscribers" => "1"
    ]);
}

function channels_service_list(): string {
    return pg_sql("SELECT slug, title, description, owner, subscribers, verified FROM channels ORDER BY subscribers DESC LIMIT 50");
}

function channels_service_subscribe(string $token, string $slug): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $safe = pg_escape($slug);
    pg_sql("UPDATE channels SET subscribers = subscribers + 1 WHERE slug = '" . $safe . "'");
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
    $pid = gen_id("post");
    $ins = orm_table("channel_posts");
    $ins->insert([
        "id" => $pid,
        "channel_slug" => $slug,
        "author" => $me,
        "text" => $text,
        "views" => "1",
        "created_at" => now_ms()
    ]);
    return json_created([
        "id" => $pid,
        "channel_slug" => $slug,
        "author" => $me,
        "text" => $text
    ]);
}

function channels_service_posts(string $slug): string {
    $q = orm_table("channel_posts");
    $q->where("channel_slug", $slug);
    $q->orderBy("created_at", "DESC");
    $q->limit(50);
    return $q->selectJson();
}
