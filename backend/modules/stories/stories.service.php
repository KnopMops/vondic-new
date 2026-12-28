<?php

function stories_service_create(string $token, string $caption, string $mediaUrl, string $bgColor): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $safeCaption = sanitize_text($caption);
    $safeMedia = ($mediaUrl === "") ? "" : sanitize_text($mediaUrl);
    if ($safeCaption === "" && $safeMedia === "") {
        return json_error("validation_error", "Добавьте текст или фото для истории");
    }
    $safeBg = ($bgColor !== "") ? sanitize_text($bgColor) : "#0077FF";
    $sid = gen_id("story");
    $now = now_ms();
    $exp = $now + 86400000; // 24 hours
    $ins = orm_table("stories");
    $ins->insert([
        "id" => $sid,
        "author" => $me,
        "media_url" => $safeMedia,
        "caption" => $safeCaption,
        "bg_color" => $safeBg,
        "views" => "1",
        "created_at" => $now,
        "expires_at" => $exp
    ]);
    $out = json_created([
        "id" => $sid,
        "author" => $me,
        "media_url" => $safeMedia,
        "caption" => $safeCaption,
        "bg_color" => $safeBg,
        "views" => "1",
        "created_at" => $now,
        "expires_at" => $exp
    ]);
    ws_broadcast("{\"event\":\"story.new\",\"data\":" . $out . "}");
    return $out;
}

function stories_service_list(string $token): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $q = orm_table("stories");
    $q->whereGt("expires_at", now_ms());
    $q->orderBy("created_at", "DESC");
    $q->limit(50);
    return $q->selectJson();
}

function stories_service_view(string $token, string $storyId): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $ck = "story_view:" . $storyId . ":" . $me;
    if (cache_get($ck) === "") {
        cache_set($ck, "1", 86400);
        $q = orm_table("stories");
        $q->where("id", $storyId);
        $q->increment("views", 1);
    }
    return json_ok(["id" => $storyId, "viewed" => "true"]);
}

function stories_service_delete(string $token, string $storyId): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $d = orm_table("stories");
    $d->where("id", $storyId);
    $d->where("author", $me);
    $d->delete();
    return json_ok(["id" => $storyId, "deleted" => "true"]);
}
