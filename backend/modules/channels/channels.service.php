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
    $cleanSlug = pg_ident($slug);
    $ins = orm_table("channels");
    $ins->insert([
        "slug" => $cleanSlug,
        "title" => $safeTitle,
        "description" => $safeDesc,
        "owner" => $me,
        "subscribers" => "1",
        "verified" => "false",
        "created_at" => now_ms()
    ]);
    $subIns = orm_table("channel_subscriptions");
    $subIns->insert([
        "id" => "sub_" . $cleanSlug . "_" . $me,
        "channel_slug" => $cleanSlug,
        "username" => $me,
        "created_at" => now_ms()
    ]);
    return json_created([
        "slug" => $cleanSlug,
        "title" => $safeTitle,
        "description" => $safeDesc,
        "avatar_url" => "",
        "owner" => $me,
        "subscribers" => "1"
    ]);
}

function channels_service_list(): string {
    $q = orm_table("channels");
    $q->select("slug, title, description, avatar_url, owner, subscribers, verified");
    $q->orderBy("subscribers", "DESC");
    $q->limit(50);
    return $q->selectJson();
}

function channels_service_my_subscriptions(string $token): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $q = orm_table("channel_subscriptions");
    $q->select("channel_slug");
    $q->where("username", $me);
    $q->limit(200);
    return $q->selectJson();
}

function channels_service_subscribe(string $token, string $slugRaw): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $slug = pg_ident($slugRaw);
    $cq = orm_table("channels");
    $cq->where("slug", $slug);
    $cq->limit(1);
    $ch = pg_first_row($cq->selectJson());
    if ($ch["slug"] === "") {
        return json_error("not_found", "Канал не найден");
    }
    $subId = "sub_" . $slug . "_" . $me;
    $sq = orm_table("channel_subscriptions");
    $sq->select("id");
    $sq->where("id", $subId);
    $sq->limit(1);
    $existing = pg_first_row($sq->selectJson());
    if ($existing["id"] !== "" || $ch["owner"] === $me) {
        return json_ok([
            "slug" => $slug,
            "subscribed" => "true",
            "already" => "true",
            "subscribers" => $ch["subscribers"]
        ]);
    }
    $ins = orm_table("channel_subscriptions");
    $ins->insert([
        "id" => $subId,
        "channel_slug" => $slug,
        "username" => $me,
        "created_at" => now_ms()
    ]);
    $q = orm_table("channels");
    $q->where("slug", $slug);
    $q->increment("subscribers", 1);
    $nextCount = to_int($ch["subscribers"]) + 1;
    return json_ok([
        "slug" => $slug,
        "subscribed" => "true",
        "already" => "false",
        "subscribers" => to_string($nextCount)
    ]);
}

function channels_service_unsubscribe(string $token, string $slugRaw): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $slug = pg_ident($slugRaw);
    $cq = orm_table("channels");
    $cq->where("slug", $slug);
    $cq->limit(1);
    $ch = pg_first_row($cq->selectJson());
    if ($ch["slug"] === "") {
        return json_error("not_found", "Канал не найден");
    }
    if ($ch["owner"] === $me) {
        return json_error("validation_error", "Владелец не может отписаться от собственного канала");
    }
    $subId = "sub_" . $slug . "_" . $me;
    $sq = orm_table("channel_subscriptions");
    $sq->select("id");
    $sq->where("id", $subId);
    $sq->limit(1);
    $existing = pg_first_row($sq->selectJson());
    if ($existing["id"] === "") {
        return json_ok([
            "slug" => $slug,
            "subscribed" => "false",
            "subscribers" => $ch["subscribers"]
        ]);
    }
    $del = orm_table("channel_subscriptions");
    $del->where("id", $subId);
    $del->delete();
    $q = orm_table("channels");
    $q->where("slug", $slug);
    $q->decrement("subscribers", 1);
    $nextCount = to_int($ch["subscribers"]) - 1;
    if ($nextCount < 0) {
        $nextCount = 0;
    }
    return json_ok([
        "slug" => $slug,
        "subscribed" => "false",
        "subscribers" => to_string($nextCount)
    ]);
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
    $now = now_ms();
    $ins = orm_table("channel_posts");
    $ins->insert([
        "id" => $pid,
        "channel_slug" => $slug,
        "author" => $me,
        "text" => $storedText,
        "views" => "1",
        "created_at" => $now
    ]);
    cache_del("ch_posts:" . $slug);
    $out = json_created([
        "id" => $pid,
        "channel_slug" => $slug,
        "channel_title" => $ch["title"],
        "author" => $me,
        "text" => $safeText,
        "views" => "1",
        "reactions" => "",
        "comments_count" => "0",
        "created_at" => $now
    ]);
    ws_broadcast("{\"event\":\"channel.post_new\",\"data\":" . $out . "}");
    kafka_publish("vondic.events", $slug, $out);
    return $out;
}

function channels_service_posts(string $slug, int $beforeTs = 0, int $limit = 25): string {
    $lim = ($limit > 0 && $limit <= 100) ? $limit : 25;
    if ($beforeTs > 0) {
        $q = orm_table("channel_posts");
        $q->where("channel_slug", $slug);
        $q->whereLt("created_at", $beforeTs);
        $q->orderBy("created_at", "DESC");
        $q->limit($lim);
        return vproto_decrypt_json($q->selectJson(), vproto_key());
    }
    $cacheKey = "ch_posts:" . $slug;
    $raw = cache_get($cacheKey);
    if ($raw === "") {
        $q = orm_table("channel_posts");
        $q->where("channel_slug", $slug);
        $q->orderBy("created_at", "DESC");
        $q->limit($lim);
        $raw = $q->selectJson();
        cache_set($cacheKey, $raw, 60);
    }
    return vproto_decrypt_json($raw, vproto_key());
}

function channels_service_news_feed(string $token, int $beforeTs = 0, int $limit = 20): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $lim = ($limit > 0 && $limit <= 60) ? $limit : 20;
    $q = orm_table("channel_posts");
    if ($beforeTs > 0) {
        $q->whereLt("created_at", $beforeTs);
    }
    $q->orderBy("created_at", "DESC");
    $q->limit($lim);
    return vproto_decrypt_json($q->selectJson(), vproto_key());
}

function channels_service_update(
    string $token,
    string $slug,
    string $title,
    string $description,
    string $avatarUrl = ""
): string {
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
    $newAvatar = ($avatarUrl === "") ? "" : safe_url($avatarUrl);
    $u = orm_table("channels");
    $u->where("slug", $slug);
    $u->update([
        "title" => $newTitle,
        "description" => $newDesc,
        "avatar_url" => $newAvatar
    ]);
    $out = json_ok([
        "slug" => $slug,
        "title" => $newTitle,
        "description" => $newDesc,
        "avatar_url" => $newAvatar,
        "owner" => $ch["owner"],
        "subscribers" => $ch["subscribers"]
    ]);
    ws_broadcast("{\"event\":\"channel.updated\",\"data\":" . $out . "}");
    return $out;
}

function channels_service_delete(string $token, string $slug): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    if ($slug === "") {
        return json_error("validation_error", "Укажите slug канала");
    }
    $cq = orm_table("channels");
    $cq->where("slug", $slug);
    $cq->limit(1);
    $ch = pg_first_row($cq->selectJson());
    if ($ch["slug"] === "") {
        return json_error("not_found", "Канал не найден");
    }
    if ($ch["owner"] !== "" && $ch["owner"] !== $me) {
        return json_error("forbidden", "Удалить канал может только его владелец");
    }

    $dc = orm_table("channel_comments");
    $dc->where("channel_slug", $slug);
    $dc->delete();

    $dp = orm_table("channel_posts");
    $dp->where("channel_slug", $slug);
    $dp->delete();

    $ds = orm_table("channel_subscriptions");
    $ds->where("channel_slug", $slug);
    $ds->delete();

    $dpl = orm_table("polls");
    $dpl->where("target_id", $slug);
    $dpl->delete();

    $dch = orm_table("channels");
    $dch->where("slug", $slug);
    $dch->delete();

    cache_del("ch_posts:" . $slug);

    $out = json_ok([
        "slug" => $slug,
        "deleted" => "true"
    ]);
    ws_broadcast("{\"event\":\"channel.deleted\",\"data\":" . $out . "}");
    return $out;
}

function channels_build_reactions_summary(string $postId): string {
    $q = orm_table("user_reactions");
    $q->select("username, emoji");
    $q->where("target_type", "post");
    $q->where("target_id", $postId);
    $q->orderBy("created_at", "ASC");
    $q->limit(200);
    $rowsJson = $q->selectJson();

    $summary = "";
    $pos = 0;
    while (true) {
        $objStart = strpos($rowsJson, "{", $pos);
        if ($objStart < 0) {
            break;
        }
        $objEnd = strpos($rowsJson, "}", $objStart);
        if ($objEnd < 0) {
            break;
        }
        $chunk = substr($rowsJson, $objStart, $objEnd - $objStart + 1);
        $em = json_get_path($chunk, "emoji");
        $un = json_get_path($chunk, "username");
        if ($em !== "" && $un !== "") {
            $tokenPair = $em . "|" . $un;
            $summary = ($summary === "") ? $tokenPair : ($summary . " " . $tokenPair);
        }
        $pos = $objEnd + 1;
    }
    return $summary;
}

function channels_service_react_post(string $token, string $postId, string $emoji): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $cleanEmoji = trim($emoji);
    if ($postId === "" || $cleanEmoji === "") {
        return json_error("validation_error", "Укажите post_id и emoji");
    }
    $q = orm_table("channel_posts");
    $q->where("id", $postId);
    $q->limit(1);
    $row = pg_first_row($q->selectJson());
    if ($row["id"] === "") {
        return json_error("not_found", "Пост не найден");
    }

    $rid = "rx_" . sha256_hex("post|" . $postId . "|" . $me . "|" . $cleanEmoji);
    $rq = orm_table("user_reactions");
    $rq->where("id", $rid);
    $rq->limit(1);
    $existing = pg_first_row($rq->selectJson());
    $action = "added";
    if ($existing["id"] !== "") {
        $del = orm_table("user_reactions");
        $del->where("id", $rid);
        $del->delete();
        $action = "removed";
    } else {
        $ins = orm_table("user_reactions");
        $ins->insert([
            "id" => $rid,
            "target_type" => "post",
            "target_id" => $postId,
            "username" => $me,
            "emoji" => $cleanEmoji,
            "created_at" => now_ms()
        ]);
    }

    $next = channels_build_reactions_summary($postId);
    $u = orm_table("channel_posts");
    $u->where("id", $postId);
    $u->update(["reactions" => $next]);
    cache_del("ch_posts:" . $row["channel_slug"]);
    $out = json_ok([
        "id" => $postId,
        "channel_slug" => $row["channel_slug"],
        "reactions" => $next,
        "action" => $action,
        "emoji" => $cleanEmoji,
        "username" => $me
    ]);
    ws_broadcast("{\"event\":\"channel.post_reacted\",\"data\":" . $out . "}");
    return $out;
}

function channels_service_view_post(string $token, string $postId): string {
    $me = auth_get_user($token);
    if ($me === "" || $postId === "") {
        return json_ok(["viewed" => "false"]);
    }
    $ck = "post_view:" . $postId . ":" . $me;
    if (cache_get($ck) === "") {
        cache_set($ck, "1", 86400);
        $q = orm_table("channel_posts");
        $q->where("id", $postId);
        $q->increment("views", 1);
        $fq = orm_table("channel_posts");
        $fq->select("channel_slug");
        $fq->where("id", $postId);
        $fq->limit(1);
        $row = pg_first_row($fq->selectJson());
        if ($row["channel_slug"] !== "") {
            cache_del("ch_posts:" . $row["channel_slug"]);
        }
    }
    return json_ok(["id" => $postId, "viewed" => "true"]);
}

function channels_service_add_comment(string $token, string $postId, string $slug, string $text): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $safeText = sanitize_text($text);
    if ($postId === "" || $safeText === "") {
        return json_error("validation_error", "Укажите post_id и текст комментария");
    }
    $cid = gen_id("cmt");
    $now = now_ms();
    $ins = orm_table("channel_comments");
    $ins->insert([
        "id" => $cid,
        "post_id" => $postId,
        "channel_slug" => $slug,
        "author" => $me,
        "text" => $safeText,
        "created_at" => $now
    ]);
    $pq = orm_table("channel_posts");
    $pq->where("id", $postId);
    $pq->increment("comments_count", 1);
    if ($slug !== "") {
        cache_del("ch_posts:" . $slug);
    }
    $out = json_created([
        "id" => $cid,
        "post_id" => $postId,
        "channel_slug" => $slug,
        "author" => $me,
        "text" => $safeText,
        "created_at" => $now
    ]);
    ws_broadcast("{\"event\":\"channel.comment\",\"data\":" . $out . "}");
    return $out;
}

function channels_service_list_comments(string $postId): string {
    if ($postId === "") {
        return "[]";
    }
    $q = orm_table("channel_comments");
    $q->where("post_id", $postId);
    $q->orderBy("created_at", "ASC");
    $q->limit(100);
    return $q->selectJson();
}
