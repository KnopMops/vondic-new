<?php

function channels_service_create(string $token, string $slug, string $title, string $description, string $isPrivate = "false"): string {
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
    $priv = ($isPrivate === "true" || $isPrivate === "1" || $isPrivate === "t") ? "true" : "false";
    $ins = orm_table("channels");
    $ins->insert([
        "slug" => $cleanSlug,
        "title" => $safeTitle,
        "description" => $safeDesc,
        "owner" => $me,
        "subscribers" => "1",
        "verified" => "false",
        "is_private" => $priv,
        "created_at" => now_ms()
    ]);
    $subIns = orm_table("channel_subscriptions");
    $subIns->insert([
        "id" => "sub_" . $cleanSlug . "_" . $me,
        "channel_slug" => $cleanSlug,
        "username" => $me,
        "created_at" => now_ms()
    ]);
    $out = json_created([
        "slug" => $cleanSlug,
        "title" => $safeTitle,
        "description" => $safeDesc,
        "avatar_url" => "",
        "owner" => $me,
        "subscribers" => "1",
        "is_private" => $priv
    ]);
    ws_broadcast("{\"event\":\"channel.created\",\"data\":" . $out . "}");
    return $out;
}

function channels_service_list(): string {
    $q = orm_table("channels");
    $q->select("slug, title, description, avatar_url, owner, subscribers, verified, is_private, is_banned, discussion_chat_id");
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
    $q->select("channel_slug, archived");
    $q->where("username", $me);
    $q->limit(200);
    return $q->selectJson();
}

function channels_service_archive(string $token, string $slugRaw, string $archivedRaw): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $slug = pg_ident($slugRaw);
    if ($slug === "") {
        return json_error("validation_error", "Укажите slug канала");
    }
    $flag = ($archivedRaw === "true" || $archivedRaw === "1") ? "true" : "false";
    $subId = "sub_" . $slug . "_" . $me;
    $sq = orm_table("channel_subscriptions");
    $sq->select("id");
    $sq->where("id", $subId);
    $sq->limit(1);
    $existing = pg_first_row($sq->selectJson());
    if ($existing["id"] !== "") {
        $u = orm_table("channel_subscriptions");
        $u->where("id", $subId);
        $u->update(["archived" => $flag]);
    } else {
        $ins = orm_table("channel_subscriptions");
        $ins->insert([
            "id" => $subId,
            "channel_slug" => $slug,
            "username" => $me,
            "archived" => $flag,
            "created_at" => now_ms()
        ]);
    }
    return json_ok(["slug" => $slug, "archived" => $flag]);
}

function channels_service_my_requests(string $token): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $q = orm_table("channel_join_requests");
    $q->select("id, channel_slug, status, created_at");
    $q->where("username", $me);
    $q->where("status", "pending");
    $q->limit(200);
    return $q->selectJson();
}

function channels_service_cancel_request(string $token, string $slugRaw): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $slug = pg_ident($slugRaw);
    $reqId = "req_" . $slug . "_" . $me;
    $d = orm_table("channel_join_requests");
    $d->where("id", $reqId);
    $d->where("username", $me);
    $d->delete();
    ws_broadcast("{\"event\":\"channel.request_updated\",\"data\":" . json_ok([
        "slug" => $slug,
        "username" => $me,
        "status" => "canceled"
    ]) . "}");
    return json_ok(["slug" => $slug, "canceled" => "true"]);
}

function channels_user_can_read(string $slug, string $me): bool {
    $cq = orm_table("channels");
    $cq->select("slug, owner, is_private, is_banned");
    $cq->where("slug", $slug);
    $cq->limit(1);
    $ch = pg_first_row($cq->selectJson());
    if ($ch["slug"] === "") {
        return false;
    }
    if ($ch["is_banned"] === "t" || $ch["is_banned"] === "true") {
        return false;
    }
    $isPriv = ($ch["is_private"] === "t" || $ch["is_private"] === "true");
    if (!$isPriv) {
        return true;
    }
    if ($me === "") {
        return false;
    }
    if ($ch["owner"] === $me) {
        return true;
    }
    $sq = orm_table("channel_subscriptions");
    $sq->select("id");
    $sq->where("id", "sub_" . $slug . "_" . $me);
    $sq->limit(1);
    $sub = pg_first_row($sq->selectJson());
    return $sub["id"] !== "";
}

function channels_service_handle_request_decision(string $owner, string $reqId, bool $approve): string {
    $rq = orm_table("channel_join_requests");
    $rq->where("id", $reqId);
    $rq->limit(1);
    $reqRow = pg_first_row($rq->selectJson());
    if ($reqRow["id"] === "") {
        return "Заявка не найдена или была отозвана пользователем.";
    }
    $slug = $reqRow["channel_slug"];
    $applicant = $reqRow["username"];

    $cq = orm_table("channels");
    $cq->where("slug", $slug);
    $cq->limit(1);
    $ch = pg_first_row($cq->selectJson());
    if ($ch["slug"] === "") {
        return "Канал больше не существует.";
    }
    if ($ch["owner"] !== $owner) {
        return "Только владелец канала может обрабатывать заявки.";
    }
    if ($reqRow["status"] !== "pending") {
        return "Эта заявка (@" . $applicant . " в «" . $ch["title"] . "») уже обработана.";
    }

    if ($approve) {
        $ru = orm_table("channel_join_requests");
        $ru->where("id", $reqId);
        $ru->update(["status" => "approved"]);

        $subId = "sub_" . $slug . "_" . $applicant;
        $sq = orm_table("channel_subscriptions");
        $sq->select("id");
        $sq->where("id", $subId);
        $sq->limit(1);
        $exSub = pg_first_row($sq->selectJson());
        $nextCount = to_int($ch["subscribers"]);
        if ($exSub["id"] === "") {
            $ins = orm_table("channel_subscriptions");
            $ins->insert([
                "id" => $subId,
                "channel_slug" => $slug,
                "username" => $applicant,
                "created_at" => now_ms()
            ]);
            $cu = orm_table("channels");
            $cu->where("slug", $slug);
            $cu->increment("subscribers", 1);
            $nextCount = $nextCount + 1;
        }

        vondic_bot_notify(
            $applicant,
            "✅ Ваша заявка на вступление в приватный канал «" . $ch["title"] . "» (@" . $slug . ") одобрена! Теперь вы можете читать канал.",
            "Заявка в канал «" . $ch["title"] . "» одобрена"
        );
        ws_broadcast("{\"event\":\"channel.request_updated\",\"data\":" . json_ok([
            "slug" => $slug,
            "title" => $ch["title"],
            "description" => $ch["description"],
            "avatar_url" => $ch["avatar_url"],
            "owner" => $ch["owner"],
            "is_private" => $ch["is_private"],
            "username" => $applicant,
            "status" => "approved",
            "subscribers" => to_string($nextCount)
        ]) . "}");
        return "✅ Заявка @" . $applicant . " в канал «" . $ch["title"] . "» (@" . $slug . ") принята.";
    }

    $ru = orm_table("channel_join_requests");
    $ru->where("id", $reqId);
    $ru->update(["status" => "rejected"]);

    vondic_bot_notify(
        $applicant,
        "❌ Ваша заявка на вступление в приватный канал «" . $ch["title"] . "» (@" . $slug . ") отклонена владельцем.",
        "Заявка в канал «" . $ch["title"] . "» отклонена"
    );
    ws_broadcast("{\"event\":\"channel.request_updated\",\"data\":" . json_ok([
        "slug" => $slug,
        "username" => $applicant,
        "status" => "rejected",
        "subscribers" => $ch["subscribers"]
    ]) . "}");
    return "❌ Заявка @" . $applicant . " в канал «" . $ch["title"] . "» (@" . $slug . ") отклонена.";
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
    if ($ch["is_banned"] === "t" || $ch["is_banned"] === "true") {
        return json_error("account_deleted", "Удаленный аккаунт — канал заблокирован");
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
            "requested" => "false",
            "already" => "true",
            "subscribers" => $ch["subscribers"]
        ]);
    }

    // Private channel: create join request & notify owner via system bot Vondic with Approve/Reject inline buttons
    $isPriv = ($ch["is_private"] === "t" || $ch["is_private"] === "true");
    if ($isPriv && $ch["owner"] !== "") {
        $reqId = "req_" . $slug . "_" . $me;
        $rq = orm_table("channel_join_requests");
        $rq->where("id", $reqId);
        $rq->limit(1);
        $exReq = pg_first_row($rq->selectJson());
        if ($exReq["id"] !== "" && $exReq["status"] === "pending") {
            return json_ok([
                "slug" => $slug,
                "subscribed" => "false",
                "requested" => "true",
                "already" => "true",
                "status" => "pending",
                "subscribers" => $ch["subscribers"]
            ]);
        }
        if ($exReq["id"] !== "") {
            $ru = orm_table("channel_join_requests");
            $ru->where("id", $reqId);
            $ru->update(["status" => "pending", "created_at" => now_ms()]);
        } else {
            $ri = orm_table("channel_join_requests");
            $ri->insert([
                "id" => $reqId,
                "channel_slug" => $slug,
                "username" => $me,
                "status" => "pending",
                "created_at" => now_ms()
            ]);
        }

        $ownerMsg = "📩 Новая заявка на вступление в приватный канал «" . $ch["title"] . "» (@" . $slug . ")\n\n"
            . "Пользователь: @" . $me . "\n\n"
            . "[bot_ui:{\"inline\":[[{\"text\":\"Принять\",\"callback_data\":\"chan_req_approve:" . $reqId . "\",\"style\":\"success\"},{\"text\":\"Отклонить\",\"callback_data\":\"chan_req_reject:" . $reqId . "\",\"style\":\"danger\"}]]}]";
        vondic_bot_notify($ch["owner"], $ownerMsg, "Заявка @" . $me . " в канал «" . $ch["title"] . "»");

        ws_broadcast("{\"event\":\"channel.request_created\",\"data\":" . json_ok([
            "slug" => $slug,
            "title" => $ch["title"],
            "description" => $ch["description"],
            "avatar_url" => $ch["avatar_url"],
            "owner" => $ch["owner"],
            "is_private" => "true",
            "username" => $me,
            "status" => "pending",
            "subscribers" => $ch["subscribers"]
        ]) . "}");

        return json_ok([
            "slug" => $slug,
            "subscribed" => "false",
            "requested" => "true",
            "already" => "false",
            "status" => "pending",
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
    channels_stats_bump($slug, "new_subs");
    $nextCount = to_int($ch["subscribers"]) + 1;
    $subOut = json_ok([
        "slug" => $slug,
        "username" => $me,
        "subscribed" => "true",
        "requested" => "false",
        "already" => "false",
        "subscribers" => to_string($nextCount)
    ]);
    ws_broadcast("{\"event\":\"channel.subscribed\",\"data\":" . $subOut . "}");
    return $subOut;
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
    channels_stats_bump($slug, "unsubs");
    $nextCount = to_int($ch["subscribers"]) - 1;
    if ($nextCount < 0) {
        $nextCount = 0;
    }
    $unsubOut = json_ok([
        "slug" => $slug,
        "username" => $me,
        "subscribed" => "false",
        "subscribers" => to_string($nextCount)
    ]);
    ws_broadcast("{\"event\":\"channel.subscribed\",\"data\":" . $unsubOut . "}");
    return $unsubOut;
}

function channels_service_publish(string $token, string $slug, string $text, int $scheduledAt = 0): string {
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
    if ($ch["is_banned"] === "t" || $ch["is_banned"] === "true") {
        return json_error("account_deleted", "Удаленный аккаунт — канал заблокирован");
    }
    if ($ch["owner"] !== "" && $ch["owner"] !== $me) {
        return json_error("forbidden", "Публиковать посты может только владелец канала");
    }
    $safeText = sanitize_text($text);
    $pid = gen_id("post");
    $storedText = vproto_encrypt($safeText, vproto_key());
    $now = now_ms();
    $effSched = ($scheduledAt > $now) ? $scheduledAt : 0;
    $effTs = ($effSched > 0) ? $effSched : $now;
    $ins = orm_table("channel_posts");
    $ins->insert([
        "id" => $pid,
        "channel_slug" => $slug,
        "author" => $me,
        "text" => $storedText,
        "views" => "1",
        "scheduled_at" => $effSched,
        "created_at" => $effTs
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
        "scheduled_at" => $effSched,
        "created_at" => $effTs
    ]);
    if ($effSched === 0) {
        channels_stats_bump($slug, "views");
        ws_broadcast("{\"event\":\"channel.post_new\",\"data\":" . $out . "}");
        kafka_publish("vondic.events", $slug, $out);
    }
    return $out;
}

function channels_service_posts(string $slug, int $beforeTs = 0, int $limit = 25, string $token = ""): string {
    $me = ($token !== "") ? auth_get_user($token) : "";
    $bcq = orm_table("channels");
    $bcq->select("slug, is_banned");
    $bcq->where("slug", $slug);
    $bcq->limit(1);
    $bch = pg_first_row($bcq->selectJson());
    if ($bch["slug"] !== "" && ($bch["is_banned"] === "t" || $bch["is_banned"] === "true")) {
        return json_error("account_deleted", "Удаленный аккаунт — канал заблокирован");
    }
    if (!channels_user_can_read($slug, $me)) {
        return json_error("private_channel", "Это приватный канал. Подайте заявку на вступление, чтобы читать посты.");
    }
    $now = now_ms();
    $lim = ($limit > 0 && $limit <= 100) ? $limit : 25;
    $q = orm_table("channel_posts");
    $q->where("channel_slug", $slug);
    $q->whereLte("scheduled_at", $now);
    if ($beforeTs > 0) {
        $q->whereLt("created_at", $beforeTs);
    }
    $q->orderBy("created_at", "DESC");
    $q->limit($lim);
    return vproto_decrypt_json($q->selectJson(), vproto_key());
}

function channels_service_news_feed(string $token, int $beforeTs = 0, int $limit = 20): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $lim = ($limit > 0 && $limit <= 60) ? $limit : 20;
    $q = orm_table("channel_posts");
    $q->whereLte("scheduled_at", now_ms());
    if ($beforeTs > 0) {
        $q->whereLt("created_at", $beforeTs);
    }
    $q->orderBy("created_at", "DESC");
    $q->limit($lim);
    $raw = vproto_decrypt_json($q->selectJson(), vproto_key());

    // Filter out posts from private channels the user is not subscribed to
    $out = "[";
    $first = true;
    $pos = 0;
    while (true) {
        $objStart = strpos($raw, "{", $pos);
        if ($objStart < 0) {
            break;
        }
        $depth = 0;
        $inStr = false;
        $esc = false;
        $objEnd = -1;
        $len = strlen($raw);
        for ($i = $objStart; $i < $len; $i++) {
            $ch = substr($raw, $i, 1);
            if ($esc) {
                $esc = false;
                continue;
            }
            if ($ch === "\\") {
                $esc = true;
                continue;
            }
            if ($ch === "\"") {
                $inStr = !$inStr;
                continue;
            }
            if (!$inStr) {
                if ($ch === "{") {
                    $depth = $depth + 1;
                } elseif ($ch === "}") {
                    $depth = $depth - 1;
                    if ($depth === 0) {
                        $objEnd = $i;
                        break;
                    }
                }
            }
        }
        if ($objEnd < 0) {
            break;
        }
        $chunk = substr($raw, $objStart, $objEnd - $objStart + 1);
        $cSlug = json_get_path($chunk, "channel_slug");
        if ($cSlug === "" || channels_user_can_read($cSlug, $me)) {
            if (!$first) {
                $out .= ",";
            }
            $out .= $chunk;
            $first = false;
        }
        $pos = $objEnd + 1;
    }
    $out .= "]";
    return $out;
}

function channels_service_update(
    string $token,
    string $slug,
    string $title,
    string $description,
    string $avatarUrl = "",
    string $isPrivate = ""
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
    if ($ch["is_banned"] === "t" || $ch["is_banned"] === "true") {
        return json_error("account_deleted", "Удаленный аккаунт — канал заблокирован");
    }
    if ($ch["owner"] !== "" && $ch["owner"] !== $me) {
        return json_error("forbidden", "Редактировать канал может только его владелец");
    }
    $newTitle = ($title !== "") ? sanitize_text($title) : $ch["title"];
    $newDesc = sanitize_text($description);
    $newAvatar = ($avatarUrl === "") ? "" : safe_url($avatarUrl);
    $curPriv = ($ch["is_private"] === "t" || $ch["is_private"] === "true") ? "true" : "false";
    $newPriv = ($isPrivate === "") ? $curPriv : (($isPrivate === "true" || $isPrivate === "1" || $isPrivate === "t") ? "true" : "false");
    $u = orm_table("channels");
    $u->where("slug", $slug);
    $u->update([
        "title" => $newTitle,
        "description" => $newDesc,
        "avatar_url" => $newAvatar,
        "is_private" => $newPriv
    ]);
    $out = json_ok([
        "slug" => $slug,
        "title" => $newTitle,
        "description" => $newDesc,
        "avatar_url" => $newAvatar,
        "owner" => $ch["owner"],
        "subscribers" => $ch["subscribers"],
        "is_private" => $newPriv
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
    if ($ch["is_banned"] === "t" || $ch["is_banned"] === "true") {
        return json_error("account_deleted", "Удаленный аккаунт — канал заблокирован");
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

    $dr = orm_table("channel_join_requests");
    $dr->where("channel_slug", $slug);
    $dr->delete();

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

function channels_service_delete_post(string $token, string $postId): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    if ($postId === "") {
        return json_error("validation_error", "Укажите post_id");
    }
    $pq = orm_table("channel_posts");
    $pq->where("id", $postId);
    $pq->limit(1);
    $post = pg_first_row($pq->selectJson());
    if ($post["id"] === "") {
        return json_error("not_found", "Пост не найден");
    }
    $slug = $post["channel_slug"];
    $cq = orm_table("channels");
    $cq->select("owner");
    $cq->where("slug", $slug);
    $cq->limit(1);
    $ch = pg_first_row($cq->selectJson());

    if ($post["author"] !== $me && $ch["owner"] !== $me) {
        return json_error("forbidden", "Удалить пост может только автор или владелец канала");
    }

    $dc = orm_table("channel_comments");
    $dc->where("post_id", $postId);
    $dc->delete();

    $dr = orm_table("user_reactions");
    $dr->where("target_type", "post");
    $dr->where("target_id", $postId);
    $dr->delete();

    $dp = orm_table("channel_posts");
    $dp->where("id", $postId);
    $dp->delete();

    cache_del("ch_posts:" . $slug);

    $out = json_ok([
        "id" => $postId,
        "channel_slug" => $slug,
        "deleted" => "true"
    ]);
    ws_broadcast("{\"event\":\"channel.post_deleted\",\"data\":" . $out . "}");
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
    if ($slug !== "") {
        $bcq = orm_table("channels");
        $bcq->select("is_banned");
        $bcq->where("slug", $slug);
        $bcq->limit(1);
        $bch = pg_first_row($bcq->selectJson());
        if ($bch["is_banned"] === "t" || $bch["is_banned"] === "true") {
            return json_error("account_deleted", "Удаленный аккаунт — канал заблокирован");
        }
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
        channels_stats_bump($slug, "comments");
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

function channels_stats_bump(string $slugRaw, string $field): void {
    $slug = pg_ident($slugRaw);
    if ($slug === "") {
        return;
    }
    $dayNum = now_ms() / 86400000;
    $dayKey = "d_" . to_string($dayNum);
    $rowId = "st_" . $slug . "_" . $dayKey;
    $q = orm_table("channel_stats_daily");
    $q->select("id");
    $q->where("id", $rowId);
    $q->limit(1);
    $ex = pg_first_row($q->selectJson());
    if ($ex["id"] === "") {
        $ins = orm_table("channel_stats_daily");
        $ins->insert([
            "id" => $rowId,
            "channel_slug" => $slug,
            "day_key" => $dayKey,
            "views" => "0",
            "new_subs" => "0",
            "unsubs" => "0",
            "reactions" => "0",
            "comments" => "0"
        ]);
    }
    $col = pg_ident($field);
    if ($col === "views" || $col === "new_subs" || $col === "unsubs" || $col === "reactions" || $col === "comments") {
        $u = orm_table("channel_stats_daily");
        $u->where("id", $rowId);
        $u->increment($col, 1);
    }
}

function channels_service_scheduled_posts(string $token, string $slugRaw): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $slug = pg_ident($slugRaw);
    $cq = orm_table("channels");
    $cq->select("owner");
    $cq->where("slug", $slug);
    $cq->limit(1);
    $ch = pg_first_row($cq->selectJson());
    if ($ch["owner"] !== $me) {
        return json_error("forbidden", "Отложенные посты доступны только владельцу канала");
    }
    $q = orm_table("channel_posts");
    $q->where("channel_slug", $slug);
    $q->whereGt("scheduled_at", now_ms());
    $q->orderBy("scheduled_at", "ASC");
    $q->limit(50);
    return vproto_decrypt_json($q->selectJson(), vproto_key());
}

function channels_service_publish_now(string $token, string $postId): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $pq = orm_table("channel_posts");
    $pq->where("id", $postId);
    $pq->limit(1);
    $post = pg_first_row($pq->selectJson());
    if ($post["id"] === "") {
        return json_error("not_found", "Пост не найден");
    }
    $cq = orm_table("channels");
    $cq->select("owner, title");
    $cq->where("slug", $post["channel_slug"]);
    $cq->limit(1);
    $ch = pg_first_row($cq->selectJson());
    if ($ch["owner"] !== $me) {
        return json_error("forbidden", "Нет прав");
    }
    $now = now_ms();
    $u = orm_table("channel_posts");
    $u->where("id", $postId);
    $u->update(["scheduled_at" => "0", "created_at" => $now]);
    cache_del("ch_posts:" . $post["channel_slug"]);
    $plain = vproto_decrypt($post["text"], vproto_key());
    $out = json_ok([
        "id" => $postId,
        "channel_slug" => $post["channel_slug"],
        "channel_title" => $ch["title"],
        "author" => $post["author"],
        "text" => $plain,
        "views" => $post["views"],
        "scheduled_at" => "0",
        "created_at" => $now
    ]);
    ws_broadcast("{\"event\":\"channel.post_new\",\"data\":" . $out . "}");
    return $out;
}

function channels_service_analytics(string $token, string $slugRaw): string {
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
    if ($ch["owner"] !== $me) {
        return json_error("forbidden", "Аналитика доступна только владельцу канала");
    }
    $agg = pg_first_row(pg_exec_params(
        "SELECT COUNT(*) AS total_posts, COALESCE(SUM(views),0) AS total_views, COALESCE(SUM(comments_count),0) AS total_comments FROM channel_posts WHERE channel_slug = $1 AND scheduled_at <= " . to_string(now_ms()),
        [$slug]
    ));
    $schedAgg = pg_first_row(pg_exec_params(
        "SELECT COUNT(*) AS scheduled_count FROM channel_posts WHERE channel_slug = $1 AND scheduled_at > " . to_string(now_ms()),
        [$slug]
    ));
    $rxAgg = pg_first_row(pg_exec_params(
        "SELECT COUNT(*) AS total_reactions FROM user_reactions WHERE target_type = 'post' AND target_id IN (SELECT id FROM channel_posts WHERE channel_slug = $1)",
        [$slug]
    ));
    $daily = pg_exec_params(
        "SELECT day_key, views, new_subs, unsubs, reactions, comments FROM channel_stats_daily WHERE channel_slug = $1 ORDER BY day_key DESC LIMIT 14",
        [$slug]
    );
    $subs = to_int($ch["subscribers"]);
    $views = to_int($agg["total_views"]);
    $comments = to_int($agg["total_comments"]);
    $reactions = to_int($rxAgg["total_reactions"]);
    $erPct = ($views > 0) ? ((($reactions + $comments) * 100) / $views) : 0;

    return "{\"slug\":\"" . $slug . "\","
        . "\"title\":\"" . bots_json_escape($ch["title"]) . "\","
        . "\"subscribers\":" . to_string($subs) . ","
        . "\"total_posts\":" . to_string(to_int($agg["total_posts"])) . ","
        . "\"scheduled_posts\":" . to_string(to_int($schedAgg["scheduled_count"])) . ","
        . "\"total_views\":" . to_string($views) . ","
        . "\"total_reactions\":" . to_string($reactions) . ","
        . "\"total_comments\":" . to_string($comments) . ","
        . "\"er_percent\":" . to_string($erPct) . ","
        . "\"daily\":" . $daily . "}";
}

function channels_service_set_discussion(string $token, string $slugRaw, string $chatIdRaw, string $autoCreateRaw = "false"): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $slug = pg_ident($slugRaw);
    $cq = orm_table("channels");
    $cq->where("slug", $slug);
    $cq->limit(1);
    $ch = pg_first_row($cq->selectJson());
    if ($ch["slug"] === "" || $ch["owner"] !== $me) {
        return json_error("forbidden", "Только владелец канала может привязать чат обсуждений");
    }
    $cid = trim($chatIdRaw);
    if ($autoCreateRaw === "true" || $autoCreateRaw === "1") {
        $cid = gen_id("chat");
        $ins = orm_table("chats");
        $ins->insert([
            "id" => $cid,
            "title" => "Обсуждение: " . $ch["title"],
            "description" => "Чат обсуждений канала @" . $slug,
            "avatar_url" => $ch["avatar_url"],
            "is_group" => "true",
            "members" => "," . $me . ",",
            "created_by" => $me,
            "public_slug" => $slug . "_chat",
            "created_at" => now_ms()
        ]);
        ws_broadcast("{\"event\":\"chat.new\",\"data\":" . json_ok([
            "id" => $cid,
            "title" => "Обсуждение: " . $ch["title"],
            "is_group" => "true",
            "members" => "," . $me . ",",
            "created_by" => $me
        ]) . "}");
    }
    $u = orm_table("channels");
    $u->where("slug", $slug);
    $u->update(["discussion_chat_id" => $cid]);
    return json_ok(["slug" => $slug, "discussion_chat_id" => $cid]);
}
