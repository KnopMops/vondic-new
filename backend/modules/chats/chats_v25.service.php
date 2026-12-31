<?php

// =============================================================================
// V25 Backend Services:
// 1. Cached OpenGraph Link Preview (DB cache + async-ready fetch)
// 2. Cloud Draft Sync (PostgreSQL + WebSocket across devices)
// 3. Group Anti-Spam & Captcha Verification + Audit Log
// 4. Saved Messages Reminders (with auto-delivery + Web Push)
// 5. Live Voice Rooms & Streams for Groups & Channels (LiveKit SFU)
// 6. Admin Global Search & Banning (Users, Bots, Groups -> "Удаленный аккаунт")
// =============================================================================

function chats_service_link_preview_cached(string $token, string $url): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $safe = safe_url($url);
    if ($safe === "") {
        return json_error("validation_error", "Некорректная ссылка");
    }
    $hash = sha256_hex($safe);
    $now = now_ms();
    $ttlMs = 86400000; // 24h DB cache

    $q = orm_table("link_previews");
    $q->where("url_hash", $hash);
    $q->limit(1);
    $cached = pg_first_row($q->selectJson());
    if ($cached["url_hash"] !== "" && ($now - to_int($cached["fetched_at"])) < $ttlMs) {
        if ($cached["title"] === "" && $cached["description"] === "") {
            return json_ok(["url" => $safe, "domain" => $cached["domain"], "title" => "", "description" => "", "image" => ""]);
        }
        return json_ok([
            "url" => $cached["url"],
            "domain" => $cached["domain"],
            "title" => $cached["title"],
            "description" => $cached["description"],
            "image" => $cached["image"]
        ]);
    }

    $rawJson = link_preview_fetch($safe);
    $parsed = json_decode($rawJson);
    $title = sanitize_text($parsed["title"]);
    $desc = sanitize_text($parsed["description"]);
    $img = trim($parsed["image"]);
    $dom = trim($parsed["domain"]);

    $d = orm_table("link_previews");
    $d->where("url_hash", $hash);
    $d->delete();
    $ins = orm_table("link_previews");
    $ins->insert([
        "url_hash" => $hash,
        "url" => $safe,
        "domain" => $dom,
        "title" => $title,
        "description" => $desc,
        "image" => $img,
        "fetched_at" => $now
    ]);
    return $rawJson;
}

// ---- Cloud Draft Sync ----

function chats_service_get_drafts(string $token): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $q = orm_table("chat_drafts");
    $q->select("chat_id, draft_text, updated_at");
    $q->where("username", $me);
    $q->orderBy("updated_at", "DESC");
    $q->limit(120);
    return vproto_decrypt_json($q->selectJson(), vproto_key());
}

function chats_service_save_draft(string $token, string $chatId, string $draftText): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $cid = trim($chatId);
    if ($cid === "") {
        return json_error("validation_error", "Укажите chat_id");
    }
    $did = "drf_" . sha256_hex($me . ":" . $cid);
    $clean = trim($draftText);
    $now = now_ms();

    $d = orm_table("chat_drafts");
    $d->where("id", $did);
    $d->delete();

    if ($clean !== "") {
        $ins = orm_table("chat_drafts");
        $ins->insert([
            "id" => $did,
            "username" => $me,
            "chat_id" => $cid,
            "draft_text" => vproto_encrypt($clean, vproto_key()),
            "updated_at" => $now
        ]);
    }
    $out = json_ok([
        "username" => $me,
        "chat_id" => $cid,
        "draft_text" => $clean,
        "updated_at" => to_string($now)
    ]);
    ws_broadcast("{\"event\":\"chat.draft\",\"data\":" . $out . "}");
    return $out;
}

// ---- Group Anti-Spam & Captcha Verification ----

function chats_service_set_antispam(string $token, string $chatId, string $antispamJson): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $cq = orm_table("chats");
    $cq->where("id", $chatId);
    $cq->limit(1);
    $cRow = pg_first_row($cq->selectJson());
    if ($cRow["id"] === "" || (!chats_is_group_admin($cRow, $me) && !auth_is_admin($me))) {
        return json_error("forbidden", "Только администратор может настраивать антиспам");
    }
    $clean = trim($antispamJson);
    if ($clean === "") {
        $clean = "{}";
    }
    $u = orm_table("chats");
    $u->where("id", $chatId);
    $u->update(["antispam_json" => $clean]);
    chats_log_audit($chatId, $me, "update_antispam", "", "Обновлены правила антиспама");
    return json_ok(["chat_id" => $chatId, "antispam_json" => $clean]);
}

function chats_service_captcha_status(string $token, string $chatId): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $cq = orm_table("chats");
    $cq->where("id", $chatId);
    $cq->limit(1);
    $cRow = pg_first_row($cq->selectJson());
    if ($cRow["id"] === "") {
        return json_ok(["required" => "false", "verified" => "true"]);
    }
    if (chats_is_group_admin($cRow, $me) || auth_is_admin($me)) {
        return json_ok(["required" => "false", "verified" => "true"]);
    }
    $as = json_decode($cRow["antispam_json"]);
    if ($as["captcha_required"] !== "true") {
        return json_ok(["required" => "false", "verified" => "true"]);
    }
    $vq = orm_table("group_captcha_verified");
    $vq->where("chat_id", $chatId);
    $vq->where("username", $me);
    $vq->limit(1);
    $vRow = pg_first_row($vq->selectJson());
    $isVer = ($vRow["id"] !== "");
    return json_ok([
        "required" => "true",
        "verified" => $isVer ? "true" : "false"
    ]);
}

function chats_service_verify_captcha(string $token, string $chatId): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    if (!chats_user_can_access($me, $chatId)) {
        return json_error("forbidden", "Нет доступа к группе");
    }
    $vid = "cap_" . sha256_hex($chatId . ":" . $me);
    $d = orm_table("group_captcha_verified");
    $d->where("id", $vid);
    $d->delete();
    $ins = orm_table("group_captcha_verified");
    $ins->insert([
        "id" => $vid,
        "chat_id" => $chatId,
        "username" => $me,
        "verified_at" => now_ms()
    ]);
    chats_log_audit($chatId, $me, "captcha_passed", $me, "Пройдена проверка «Я не бот»");
    return json_ok(["chat_id" => $chatId, "verified" => "true"]);
}

function chats_check_antispam(array $chatRow, string $me, string $text): string {
    if (chats_is_group_admin($chatRow, $me) || auth_is_admin($me)) {
        return "";
    }
    $raw = trim($chatRow["antispam_json"]);
    if ($raw === "" || $raw === "{}") {
        return "";
    }
    $cfg = json_decode($raw);

    // 1. Captcha gate
    if ($cfg["captcha_required"] === "true") {
        $vq = orm_table("group_captcha_verified");
        $vq->where("chat_id", $chatRow["id"]);
        $vq->where("username", $me);
        $vq->limit(1);
        $vRow = pg_first_row($vq->selectJson());
        if ($vRow["id"] === "") {
            return "Подтвердите, что вы не бот (нажмите кнопку «Я не бот» над чатом)";
        }
    }

    // 2. Stop-words filter
    $low = strtolower($text);
    $swRaw = trim($cfg["stop_words"]);
    if ($swRaw !== "") {
        $words = explode(",", $swRaw);
        foreach ($words as $w) {
            $cleanW = strtolower(trim($w));
            if ($cleanW !== "" && str_contains($low, $cleanW)) {
                chats_log_audit($chatRow["id"], "antispam", "blocked_stopword", $me, "Сработало стоп-слово: " . $cleanW);
                return "Сообщение заблокировано антиспамом (запрещённое слово)";
            }
        }
    }

    // 3. Newcomer restrictions (< 3 messages in this group)
    $blockNewLinks = ($cfg["newcomer_no_links"] === "true");
    $blockNewMedia = ($cfg["newcomer_no_media"] === "true");
    if ($blockNewLinks || $blockNewMedia) {
        $cntRow = pg_first_row(pg_exec_params(
            "SELECT COUNT(*)::text AS cnt FROM messages WHERE chat_id = $1 AND author = $2",
            [$chatRow["id"], $me]
        ));
        $msgCount = to_int($cntRow["cnt"]);
        if ($msgCount < 3) {
            if ($blockNewLinks && (str_contains($low, "http://") || str_contains($low, "https://") || str_contains($low, "t.me/") || str_contains($low, ".ru/") || str_contains($low, ".com/"))) {
                chats_log_audit($chatRow["id"], "antispam", "newcomer_no_links", $me, "Новичку запрещены ссылки");
                return "Антиспам: новым участникам временно запрещена отправка ссылок (напишите 3 обычных сообщения)";
            }
            if ($blockNewMedia && (str_contains($low, "[image:") || str_contains($low, "[album:") || str_contains($low, "[video:") || str_contains($low, "[file:") || str_contains($low, "[audio:"))) {
                chats_log_audit($chatRow["id"], "antispam", "newcomer_no_media", $me, "Новичку запрещены медиа/файлы");
                return "Антиспам: новым участникам временно запрещена отправка медиа и файлов";
            }
        }
    }

    return "";
}

// ---- Saved Messages Reminders ----

function chats_deliver_due_reminders(string $me): int {
    if ($me === "") {
        return 0;
    }
    $now = now_ms();
    $rowsJson = pg_exec_params(
        "SELECT id, text, remind_at FROM saved_reminders WHERE username = $1 AND delivered = FALSE AND remind_at <= $2 ORDER BY remind_at ASC LIMIT 20",
        [$me, to_string($now)]
    );
    if ($rowsJson === "" || $rowsJson === "[]") {
        return 0;
    }
    $delivered = 0;
    $pos = 0;
    while (true) {
        $idPos = strpos($rowsJson, "\"id\":\"", $pos);
        if ($idPos < 0) {
            break;
        }
        $idStart = $idPos + 6;
        $idEnd = strpos($rowsJson, "\"", $idStart);
        if ($idEnd < 0) {
            break;
        }
        $remId = substr($rowsJson, $idStart, $idEnd - $idStart);
        $pos = $idEnd + 1;

        $rq = orm_table("saved_reminders");
        $rq->where("id", $remId);
        $rq->limit(1);
        $rRow = pg_first_row($rq->selectJson());
        if ($rRow["id"] === "" || $rRow["delivered"] === "t" || $rRow["delivered"] === "true") {
            continue;
        }

        $upd = orm_table("saved_reminders");
        $upd->where("id", $remId);
        $upd->update(["delivered" => "true"]);

        $chatId = "saved_" . $me;
        $remText = "⏰ Напоминание: " . $rRow["text"];
        $mid = gen_id("msg");
        $ins = orm_table("messages");
        $ins->insert([
            "id" => $mid,
            "chat_id" => $chatId,
            "author" => $me,
            "text" => vproto_encrypt($remText, vproto_key()),
            "pinned" => "false",
            "silent" => "false",
            "read_by" => ",",
            "is_e2ee" => "false",
            "expires_at" => "0",
            "scheduled_at" => "0",
            "ts" => $now
        ]);
        cache_del("chat_msgs:" . $chatId);

        $msgPayload = json_encode([
            "id" => $mid,
            "chat_id" => $chatId,
            "author" => $me,
            "text" => $remText,
            "reactions" => "",
            "pinned" => "false",
            "read_by" => ",",
            "ts" => $now
        ]);
        ws_broadcast("{\"event\":\"message.new\",\"data\":" . $msgPayload . "}");
        ws_broadcast("{\"event\":\"reminder.fired\",\"data\":" . json_ok([
            "id" => $remId,
            "username" => $me,
            "text" => $rRow["text"],
            "chat_id" => $chatId,
            "ts" => to_string($now)
        ]) . "}");
        push_notify_user($me, "⏰ Напоминание · Избранное", $rRow["text"], "/web", "vondic-rem-" . $remId);
        $delivered = $delivered + 1;
    }
    return $delivered;
}

function chats_service_create_reminder(string $token, string $textRaw, int $remindAt): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $text = sanitize_text($textRaw);
    if ($text === "") {
        return json_error("validation_error", "Введите текст напоминания");
    }
    if ($remindAt <= now_ms()) {
        return json_error("validation_error", "Выберите время в будущем");
    }
    $rid = gen_id("rem");
    $now = now_ms();
    $ins = orm_table("saved_reminders");
    $ins->insert([
        "id" => $rid,
        "username" => $me,
        "text" => $text,
        "remind_at" => $remindAt,
        "delivered" => "false",
        "created_at" => $now
    ]);
    return json_created([
        "id" => $rid,
        "username" => $me,
        "text" => $text,
        "remind_at" => to_string($remindAt),
        "delivered" => "false",
        "created_at" => to_string($now)
    ]);
}

function chats_service_list_reminders(string $token): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    chats_deliver_due_reminders($me);
    $q = orm_table("saved_reminders");
    $q->where("username", $me);
    $q->where("delivered", "false");
    $q->orderBy("remind_at", "ASC");
    $q->limit(50);
    return $q->selectJson();
}

function chats_service_delete_reminder(string $token, string $remId): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $d = orm_table("saved_reminders");
    $d->where("id", trim($remId));
    $d->where("username", $me);
    $d->delete();
    return json_ok(["id" => trim($remId), "deleted" => "true"]);
}

// ---- Live Voice Rooms & Streams for Groups & Channels (LiveKit SFU) ----

function live_csv_add(string $csv, string $user): string {
    $base = ($csv === "") ? "," : $csv;
    if (!str_starts_with($base, ",")) {
        $base = "," . $base;
    }
    if (!str_ends_with($base, ",")) {
        $base = $base . ",";
    }
    if (!str_contains($base, "," . $user . ",")) {
        $base = $base . $user . ",";
    }
    return $base;
}

function live_csv_remove(string $csv, string $user): string {
    if ($csv === "") {
        return ",";
    }
    $base = $csv;
    if (!str_starts_with($base, ",")) {
        $base = "," . $base;
    }
    if (!str_ends_with($base, ",")) {
        $base = $base . ",";
    }
    return str_replace("," . $user . ",", ",", $base);
}

function live_room_json(array $row): string {
    return json_ok([
        "active" => ($row["status"] === "live") ? "true" : "false",
        "id" => $row["id"],
        "target_type" => $row["target_type"],
        "target_id" => $row["target_id"],
        "title" => $row["title"],
        "host" => $row["host"],
        "speakers" => $row["speakers"],
        "listeners" => $row["listeners"],
        "raised_hands" => $row["raised_hands"],
        "status" => $row["status"],
        "created_at" => $row["created_at"]
    ]);
}

function live_service_start(string $token, string $targetTypeRaw, string $targetIdRaw, string $titleRaw): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $tType = ($targetTypeRaw === "channel") ? "channel" : "group";
    $tId = trim($targetIdRaw);
    if ($tId === "") {
        return json_error("validation_error", "Укажите target_id");
    }
    if ($tType === "group") {
        if (!chats_user_can_access($me, $tId)) {
            return json_error("forbidden", "Нет доступа к группе");
        }
    } else {
        $chq = orm_table("channels");
        $chq->where("slug", $tId);
        $chq->limit(1);
        $ch = pg_first_row($chq->selectJson());
        if ($ch["slug"] === "") {
            return json_error("not_found", "Канал не найден");
        }
        if ($ch["owner"] !== $me && !auth_is_admin($me)) {
            return json_error("forbidden", "Только владелец канала может запустить прямой эфир");
        }
    }

    // End any previous live room for this target
    $now = now_ms();
    pg_exec_params(
        "UPDATE live_rooms SET status = 'ended', ended_at = $1 WHERE target_type = $2 AND target_id = $3 AND status = 'live'",
        [to_string($now), $tType, $tId]
    );

    $rid = gen_id("live");
    $title = sanitize_text($titleRaw);
    if ($title === "") {
        $title = ($tType === "channel") ? "Прямой эфир канала" : "Голосовой чат группы";
    }
    $speakers = "," . $me . ",";
    $ins = orm_table("live_rooms");
    $ins->insert([
        "id" => $rid,
        "target_type" => $tType,
        "target_id" => $tId,
        "title" => $title,
        "host" => $me,
        "speakers" => $speakers,
        "listeners" => ",",
        "raised_hands" => ",",
        "status" => "live",
        "created_at" => $now,
        "ended_at" => 0
    ]);
    $out = json_created([
        "active" => "true",
        "id" => $rid,
        "target_type" => $tType,
        "target_id" => $tId,
        "title" => $title,
        "host" => $me,
        "speakers" => $speakers,
        "listeners" => ",",
        "raised_hands" => ",",
        "status" => "live",
        "created_at" => to_string($now)
    ]);
    ws_broadcast("{\"event\":\"live.started\",\"data\":" . $out . "}");
    return $out;
}

function live_service_active(string $token, string $targetTypeRaw, string $targetIdRaw): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $tType = ($targetTypeRaw === "channel") ? "channel" : "group";
    $tId = trim($targetIdRaw);
    $q = orm_table("live_rooms");
    $q->where("target_type", $tType);
    $q->where("target_id", $tId);
    $q->where("status", "live");
    $q->orderBy("created_at", "DESC");
    $q->limit(1);
    $row = pg_first_row($q->selectJson());
    if ($row["id"] === "") {
        return json_ok(["active" => "false"]);
    }
    return live_room_json($row);
}

function live_service_join(string $token, string $roomId): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $q = orm_table("live_rooms");
    $q->where("id", trim($roomId));
    $q->limit(1);
    $row = pg_first_row($q->selectJson());
    if ($row["id"] === "" || $row["status"] !== "live") {
        return json_error("not_found", "Эфир не найден или уже завершён");
    }
    $isSpeaker = str_contains($row["speakers"], "," . $me . ",") || ($row["host"] === $me);
    $listeners = $row["listeners"];
    $speakers = $row["speakers"];
    if ($isSpeaker) {
        $speakers = live_csv_add($speakers, $me);
        $listeners = live_csv_remove($listeners, $me);
    } else {
        $listeners = live_csv_add($listeners, $me);
    }
    $u = orm_table("live_rooms");
    $u->where("id", $row["id"]);
    $u->update(["speakers" => $speakers, "listeners" => $listeners]);

    $lkUrl = env_get("LIVEKIT_URL");
    $lkKey = env_get("LIVEKIT_API_KEY");
    $lkSec = env_get("LIVEKIT_API_SECRET");
    $sfuJwt = "";
    if ($lkUrl !== "" && $lkKey !== "" && $lkSec !== "") {
        $nowSec = now_ms() / 1000;
        $exp = $nowSec + 7200;
        $pubFlag = $isSpeaker ? "true" : "false";
        $claims = "{\"iss\":\"" . $lkKey . "\",\"sub\":\"" . $me . "\",\"nbf\":" . to_string($nowSec) . ",\"exp\":" . to_string($exp) . ",\"video\":{\"roomJoin\":true,\"room\":\"" . pg_ident($row["id"]) . "\",\"canPublish\":" . $pubFlag . ",\"canSubscribe\":true}}";
        $sfuJwt = jwt_sign($claims, $lkSec);
    }

    $row["speakers"] = $speakers;
    $row["listeners"] = $listeners;
    ws_broadcast("{\"event\":\"live.updated\",\"data\":" . live_room_json($row) . "}");

    return json_ok([
        "active" => "true",
        "id" => $row["id"],
        "target_type" => $row["target_type"],
        "target_id" => $row["target_id"],
        "title" => $row["title"],
        "host" => $row["host"],
        "speakers" => $speakers,
        "listeners" => $listeners,
        "raised_hands" => $row["raised_hands"],
        "is_speaker" => $isSpeaker ? "true" : "false",
        "livekit_url" => $lkUrl,
        "sfu_token" => $sfuJwt
    ]);
}

function live_service_leave(string $token, string $roomId): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $q = orm_table("live_rooms");
    $q->where("id", trim($roomId));
    $q->limit(1);
    $row = pg_first_row($q->selectJson());
    if ($row["id"] === "") {
        return json_ok(["left" => "true"]);
    }
    $listeners = live_csv_remove($row["listeners"], $me);
    $hands = live_csv_remove($row["raised_hands"], $me);
    $speakers = ($row["host"] === $me) ? $row["speakers"] : live_csv_remove($row["speakers"], $me);
    $u = orm_table("live_rooms");
    $u->where("id", $row["id"]);
    $u->update(["speakers" => $speakers, "listeners" => $listeners, "raised_hands" => $hands]);
    $row["speakers"] = $speakers;
    $row["listeners"] = $listeners;
    $row["raised_hands"] = $hands;
    ws_broadcast("{\"event\":\"live.updated\",\"data\":" . live_room_json($row) . "}");
    return json_ok(["left" => "true"]);
}

function live_service_raise_hand(string $token, string $roomId, string $raisedRaw): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $q = orm_table("live_rooms");
    $q->where("id", trim($roomId));
    $q->limit(1);
    $row = pg_first_row($q->selectJson());
    if ($row["id"] === "" || $row["status"] !== "live") {
        return json_error("not_found", "Комната не активна");
    }
    $raise = ($raisedRaw === "true" || $raisedRaw === "1");
    $hands = $raise ? live_csv_add($row["raised_hands"], $me) : live_csv_remove($row["raised_hands"], $me);
    $u = orm_table("live_rooms");
    $u->where("id", $row["id"]);
    $u->update(["raised_hands" => $hands]);
    $row["raised_hands"] = $hands;
    $out = live_room_json($row);
    ws_broadcast("{\"event\":\"live.updated\",\"data\":" . $out . "}");
    return $out;
}

function live_service_set_speaker(string $token, string $roomId, string $targetRaw, string $grantRaw): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $q = orm_table("live_rooms");
    $q->where("id", trim($roomId));
    $q->limit(1);
    $row = pg_first_row($q->selectJson());
    if ($row["id"] === "" || $row["status"] !== "live") {
        return json_error("not_found", "Комната не активна");
    }
    if ($row["host"] !== $me && !auth_is_admin($me)) {
        return json_error("forbidden", "Только ведущий может выдавать слово");
    }
    $target = pg_ident(str_replace("@", "", trim($targetRaw)));
    if ($target === "" || $target === $row["host"]) {
        return json_error("validation_error", "Некорректный участник");
    }
    $grant = ($grantRaw === "true" || $grantRaw === "1");
    $speakers = $row["speakers"];
    $listeners = $row["listeners"];
    $hands = live_csv_remove($row["raised_hands"], $target);
    if ($grant) {
        $speakers = live_csv_add($speakers, $target);
        $listeners = live_csv_remove($listeners, $target);
    } else {
        $speakers = live_csv_remove($speakers, $target);
        $listeners = live_csv_add($listeners, $target);
    }
    $u = orm_table("live_rooms");
    $u->where("id", $row["id"]);
    $u->update(["speakers" => $speakers, "listeners" => $listeners, "raised_hands" => $hands]);
    $row["speakers"] = $speakers;
    $row["listeners"] = $listeners;
    $row["raised_hands"] = $hands;
    $out = live_room_json($row);
    ws_broadcast("{\"event\":\"live.updated\",\"data\":" . $out . "}");
    return $out;
}

function live_service_end(string $token, string $roomId): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $q = orm_table("live_rooms");
    $q->where("id", trim($roomId));
    $q->limit(1);
    $row = pg_first_row($q->selectJson());
    if ($row["id"] === "") {
        return json_error("not_found", "Комната не найдена");
    }
    if ($row["host"] !== $me && !auth_is_admin($me)) {
        return json_error("forbidden", "Только ведущий может завершить эфир");
    }
    $u = orm_table("live_rooms");
    $u->where("id", $row["id"]);
    $u->update(["status" => "ended", "ended_at" => now_ms()]);
    $out = json_ok([
        "id" => $row["id"],
        "target_type" => $row["target_type"],
        "target_id" => $row["target_id"],
        "status" => "ended"
    ]);
    ws_broadcast("{\"event\":\"live.ended\",\"data\":" . $out . "}");
    return $out;
}

// ---- Global Admin Search & Entity Ban ("Удаленный аккаунт") ----

function admin_service_search(string $token, string $queryRaw): string {
    $admin = auth_get_user($token);
    if ($admin === "" || !auth_is_admin($admin)) {
        return json_error("forbidden", "Доступ разрешён только администраторам");
    }
    $q = trim(str_replace("@", "", $queryRaw));
    $like = "%" . $q . "%";

    $usersJson = pg_exec_params(
        "SELECT username, display_name, email, role, is_banned, banned_reason FROM users "
        . "WHERE ($1 = '' OR username ILIKE $2 OR display_name ILIKE $2 OR email ILIKE $2) "
        . "ORDER BY is_banned ASC, username ASC LIMIT 30",
        [$q, $like]
    );
    $botsJson = pg_exec_params(
        "SELECT username, display_name, owner, is_banned FROM bots "
        . "WHERE ($1 = '' OR username ILIKE $2 OR display_name ILIKE $2 OR owner ILIKE $2) "
        . "ORDER BY is_banned ASC, username ASC LIMIT 30",
        [$q, $like]
    );
    $groupsJson = pg_exec_params(
        "SELECT id, title, public_slug, created_by, members, is_banned, banned_reason FROM chats "
        . "WHERE is_group = TRUE AND ($1 = '' OR title ILIKE $2 OR id ILIKE $2 OR public_slug ILIKE $2 OR created_by ILIKE $2) "
        . "ORDER BY is_banned ASC, created_at DESC LIMIT 30",
        [$q, $like]
    );
    $channelsJson = pg_exec_params(
        "SELECT slug, title, owner, subscribers, is_banned, banned_reason FROM channels "
        . "WHERE ($1 = '' OR slug ILIKE $2 OR title ILIKE $2 OR owner ILIKE $2) "
        . "ORDER BY is_banned ASC, created_at DESC LIMIT 30",
        [$q, $like]
    );
    return "{\"users\":" . $usersJson . ",\"bots\":" . $botsJson . ",\"groups\":" . $groupsJson . ",\"channels\":" . $channelsJson . "}";
}

function admin_wipe_dm_chats_for_account(string $targetUsername, string $reason): int {
    $like = "%," . $targetUsername . ",%";
    $rowsJson = pg_exec_params(
        "SELECT id FROM chats WHERE is_group = FALSE AND members ILIKE $1 LIMIT 200",
        [$like]
    );
    $wiped = 0;
    $pos = 0;
    while (true) {
        $idPos = strpos($rowsJson, "\"id\":\"", $pos);
        if ($idPos < 0) {
            break;
        }
        $idStart = $idPos + 6;
        $idEnd = strpos($rowsJson, "\"", $idStart);
        if ($idEnd < 0) {
            break;
        }
        $cid = substr($rowsJson, $idStart, $idEnd - $idStart);
        $pos = $idEnd + 1;
        if ($cid === "") {
            continue;
        }
        pg_exec_params(
            "UPDATE chats SET is_banned = TRUE, banned_reason = $1, title = 'Удаленный аккаунт', avatar_url = '', description = '' WHERE id = $2",
            [$reason, $cid]
        );
        pg_exec_params("DELETE FROM messages WHERE chat_id = $1", [$cid]);
        pg_exec_params("DELETE FROM chat_drafts WHERE chat_id = $1", [$cid]);
        cache_del("chat_msgs:" . $cid);
        ws_broadcast("{\"event\":\"chat.banned\",\"data\":" . json_ok([
            "chat_id" => $cid,
            "title" => "Удаленный аккаунт",
            "is_banned" => "true",
            "target_username" => $targetUsername
        ]) . "}");
        $wiped = $wiped + 1;
    }
    return $wiped;
}

function admin_service_ban_entity(string $token, string $targetTypeRaw, string $targetIdRaw, string $reasonRaw): string {
    $admin = auth_get_user($token);
    if ($admin === "" || !auth_is_admin($admin)) {
        return json_error("forbidden", "Доступ разрешён только администраторам");
    }
    $tType = trim($targetTypeRaw);
    $tId = trim(str_replace("@", "", $targetIdRaw));
    $reason = sanitize_text($reasonRaw);
    if ($reason === "") {
        $reason = "Заблокировано администратором";
    }
    if ($tId === "") {
        return json_error("validation_error", "Укажите цель блокировки");
    }
    $now = now_ms();

    if ($tType === "user") {
        $uname = pg_ident($tId);
        if ($uname === "" || strtolower($uname) === strtolower($admin)) {
            return json_error("validation_error", "Нельзя заблокировать самого себя");
        }
        if (auth_is_admin($uname)) {
            return json_error("forbidden", "Нельзя заблокировать другого администратора");
        }
        $uq = orm_table("users");
        $uq->select("id, username");
        $uq->where("username", $uname);
        $uq->limit(1);
        $uRow = pg_first_row($uq->selectJson());
        if ($uRow["id"] === "") {
            return json_error("not_found", "Пользователь @{$uname} не найден");
        }

        pg_exec_params(
            "UPDATE users SET is_banned = TRUE, banned_at = $1, banned_reason = $2, display_name = 'Удаленный аккаунт', avatar_url = '', bio = '', emoji_status = '' WHERE username = $3",
            [to_string($now), $reason, $uname]
        );
        pg_exec_params("DELETE FROM sessions WHERE username = $1", [$uname]);
        pg_exec_params("DELETE FROM push_subscriptions WHERE username = $1", [$uname]);
        pg_exec_params("DELETE FROM messages WHERE chat_id = $1", ["saved_" . $uname]);
        cache_set("user_banned:" . $uname, "1", 86400 * 365);

        $wiped = admin_wipe_dm_chats_for_account($uname, $reason);
        ws_broadcast("{\"event\":\"account.banned\",\"data\":" . json_ok([
            "target_type" => "user",
            "username" => $uname,
            "display_name" => "Удаленный аккаунт"
        ]) . "}");
        log_security("Админ @{$admin} заблокировал аккаунт @{$uname} (очищено чатов: {$wiped})");
        return json_ok([
            "banned" => "true",
            "target_type" => "user",
            "target_id" => $uname,
            "wiped_chats" => to_string($wiped)
        ]);
    }

    if ($tType === "bot") {
        $bname = pg_ident($tId);
        $bq = orm_table("bots");
        $bq->select("id, username");
        $bq->where("username", $bname);
        $bq->limit(1);
        $bRow = pg_first_row($bq->selectJson());
        if ($bRow["id"] === "") {
            return json_error("not_found", "Бот @{$bname} не найден");
        }
        pg_exec_params(
            "UPDATE bots SET is_banned = TRUE, display_name = 'Удаленный аккаунт', avatar_url = '', description = '', webhook_url = '' WHERE username = $1",
            [$bname]
        );
        pg_exec_params(
            "UPDATE users SET is_banned = TRUE, banned_at = $1, banned_reason = $2, display_name = 'Удаленный аккаунт', avatar_url = '', bio = '' WHERE username = $3",
            [to_string($now), $reason, $bname]
        );
        cache_set("user_banned:" . $bname, "1", 86400 * 365);

        $wiped = admin_wipe_dm_chats_for_account($bname, $reason);
        ws_broadcast("{\"event\":\"account.banned\",\"data\":" . json_ok([
            "target_type" => "bot",
            "username" => $bname,
            "display_name" => "Удаленный аккаунт"
        ]) . "}");
        log_security("Админ @{$admin} заблокировал бота @{$bname} (очищено чатов: {$wiped})");
        return json_ok([
            "banned" => "true",
            "target_type" => "bot",
            "target_id" => $bname,
            "wiped_chats" => to_string($wiped)
        ]);
    }

    if ($tType === "group") {
        $cq = orm_table("chats");
        $cq->select("id, is_group, title");
        $cq->where("id", $tId);
        $cq->limit(1);
        $cRow = pg_first_row($cq->selectJson());
        if ($cRow["id"] === "") {
            return json_error("not_found", "Группа не найдена");
        }
        pg_exec_params(
            "UPDATE chats SET is_banned = TRUE, banned_reason = $1, title = 'Удаленный аккаунт', description = '', avatar_url = '', public_slug = '', invite_code = '' WHERE id = $2",
            [$reason, $tId]
        );
        pg_exec_params("DELETE FROM messages WHERE chat_id = $1", [$tId]);
        pg_exec_params("DELETE FROM chat_drafts WHERE chat_id = $1", [$tId]);
        pg_exec_params("UPDATE live_rooms SET status = 'ended', ended_at = $1 WHERE target_id = $2 AND status = 'live'", [to_string($now), $tId]);
        cache_del("chat_msgs:" . $tId);
        chats_log_audit($tId, $admin, "admin_ban_group", $tId, "Группа заблокирована администратором: " . $reason);

        ws_broadcast("{\"event\":\"chat.banned\",\"data\":" . json_ok([
            "chat_id" => $tId,
            "title" => "Удаленный аккаунт",
            "is_banned" => "true"
        ]) . "}");
        log_security("Админ @{$admin} заблокировал группу {$tId} (переписка удалена)");
        return json_ok([
            "banned" => "true",
            "target_type" => "group",
            "target_id" => $tId,
            "title" => "Удаленный аккаунт"
        ]);
    }

    if ($tType === "channel") {
        $slug = pg_ident($tId);
        $chq = orm_table("channels");
        $chq->select("slug, title");
        $chq->where("slug", $slug);
        $chq->limit(1);
        $chRow = pg_first_row($chq->selectJson());
        if ($chRow["slug"] === "") {
            return json_error("not_found", "Канал @{$slug} не найден");
        }
        pg_exec_params(
            "UPDATE channels SET is_banned = TRUE, banned_reason = $1, title = 'Удаленный аккаунт', description = '', avatar_url = '' WHERE slug = $2",
            [$reason, $slug]
        );
        pg_exec_params("DELETE FROM channel_posts WHERE channel_slug = $1", [$slug]);
        pg_exec_params("DELETE FROM channel_comments WHERE channel_slug = $1", [$slug]);
        pg_exec_params("DELETE FROM channel_join_requests WHERE channel_slug = $1", [$slug]);
        pg_exec_params("UPDATE live_rooms SET status = 'ended', ended_at = $1 WHERE target_type = 'channel' AND target_id = $2 AND status = 'live'", [to_string($now), $slug]);
        cache_del("ch_posts:" . $slug);

        ws_broadcast("{\"event\":\"channel.banned\",\"data\":" . json_ok([
            "slug" => $slug,
            "title" => "Удаленный аккаунт",
            "is_banned" => "true"
        ]) . "}");
        log_security("Админ @{$admin} заблокировал канал @{$slug} (все посты удалены)");
        return json_ok([
            "banned" => "true",
            "target_type" => "channel",
            "target_id" => $slug,
            "title" => "Удаленный аккаунт"
        ]);
    }

    return json_error("validation_error", "Неизвестный тип target_type (user | bot | group | channel)");
}
