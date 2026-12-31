<?php

function chats_user_can_access(string $me, string $chatId): bool {
    if ($chatId === "saved_" . $me) {
        return true;
    }
    if (str_starts_with($chatId, "saved_")) {
        return false;
    }
    $cq = orm_table("chats");
    $cq->select("id, members, is_banned, is_group");
    $cq->where("id", $chatId);
    $cq->limit(1);
    $row = pg_first_row($cq->selectJson());
    if ($row["id"] === "") {
        return false;
    }
    if ($row["is_banned"] === "t" || $row["is_banned"] === "true") {
        return false;
    }
    if (!str_contains($row["members"], "," . $me . ",")) {
        return false;
    }
    $isGrp = ($row["is_group"] === "t" || $row["is_group"] === "true");
    if (!$isGrp) {
        $peer = str_replace("," . $me . ",", ",", $row["members"]);
        $peer = trim(str_replace(",", "", $peer));
        if ($peer !== "" && strtolower($peer) !== "vondic" && strtolower($peer) !== "botfather") {
            $pu = pg_first_row(pg_exec_params(
                "SELECT username, is_banned FROM users WHERE lower(username) = lower($1) LIMIT 1",
                [$peer]
            ));
            if ($pu["username"] === "" || $pu["is_banned"] === "t" || $pu["is_banned"] === "true") {
                return false;
            }
            $pb = pg_first_row(pg_exec_params(
                "SELECT is_banned FROM bots WHERE lower(username) = lower($1) LIMIT 1",
                [$peer]
            ));
            if ($pb["is_banned"] === "t" || $pb["is_banned"] === "true") {
                return false;
            }
        }
    }
    return true;
}

function chats_service_create(
    string $token,
    string $title,
    string $isGroup,
    string $description = "",
    string $avatarUrl = "",
    string $initialMembers = ""
): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $safeTitle = sanitize_text($title);
    if ($safeTitle === "") {
        return json_error("validation_error", "Укажите название группы");
    }
    $cid = gen_id("chat");
    $grp = ($isGroup === "true" || $isGroup === "1") ? "true" : "false";
    $members = "," . $me . ",";

    if ($initialMembers !== "") {
        $list = explode(",", $initialMembers);
        foreach ($list as $rawU) {
            $u = pg_ident(str_replace("@", "", trim($rawU)));
            if ($u !== "" && $u !== $me && !str_contains($members, "," . $u . ",")) {
                $uq = orm_table("users");
                $uq->select("id");
                $uq->where("username", $u);
                $uq->limit(1);
                $uRow = pg_first_row($uq->selectJson());
                if ($uRow["id"] !== "") {
                    $members .= $u . ",";
                }
            }
        }
    }

    $safeDesc = sanitize_text($description);
    $safeAvatar = ($avatarUrl === "") ? "" : safe_url($avatarUrl);
    $ins = orm_table("chats");
    $ins->insert([
        "id" => $cid,
        "title" => $safeTitle,
        "description" => $safeDesc,
        "avatar_url" => $safeAvatar,
        "is_group" => $grp,
        "members" => $members,
        "created_by" => $me,
        "created_at" => now_ms()
    ]);
    $out = json_created([
        "id" => $cid,
        "title" => $safeTitle,
        "description" => $safeDesc,
        "avatar_url" => $safeAvatar,
        "wallpaper" => "default",
        "accent_color" => "",
        "pinned" => "false",
        "muted" => "false",
        "is_group" => $grp,
        "members" => $members,
        "created_by" => $me
    ]);
    ws_broadcast("{\"event\":\"chat.new\",\"data\":" . $out . "}");
    return $out;
}

function chats_service_direct(string $token, string $peerRaw): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $peer = pg_ident(str_replace("@", "", trim($peerRaw)));
    if ($peer === "" || $peer === $me) {
        return json_error("validation_error", "Укажите собеседника");
    }
    // Verify target user exists and is not banned/deleted
    $uq = orm_table("users");
    $uq->select("id, username, is_banned");
    $uq->where("username", $peer);
    $uq->limit(1);
    $uRow = pg_first_row($uq->selectJson());
    if ($uRow["id"] === "") {
        return json_error("not_found", "Пользователь @{$peer} не найден");
    }
    if ($uRow["is_banned"] === "t" || $uRow["is_banned"] === "true") {
        return json_error("account_deleted", "Удаленный аккаунт — вход в чат недоступен");
    }
    $bq = orm_table("bots");
    $bq->select("id, is_banned");
    $bq->where("username", $peer);
    $bq->limit(1);
    $bRow = pg_first_row($bq->selectJson());
    if ($bRow["id"] !== "" && ($bRow["is_banned"] === "t" || $bRow["is_banned"] === "true")) {
        return json_error("account_deleted", "Удаленный аккаунт — вход в чат недоступен");
    }

    $a = $me;
    $b = $peer;
    if ($a > $b) {
        $a = $peer;
        $b = $me;
    }
    $cid = "dm_" . $a . "_" . $b;

    $q = orm_table("chats");
    $q->where("id", $cid);
    $q->limit(1);
    $existing = pg_first_row($q->selectJson());
    if ($existing["id"] !== "") {
        if ($existing["is_banned"] === "t" || $existing["is_banned"] === "true") {
            return json_error("account_deleted", "Удаленный аккаунт — вход в чат недоступен");
        }
        return json_ok([
            "id" => $existing["id"],
            "title" => $peer,
            "is_group" => "false",
            "members" => $existing["members"]
        ]);
    }

    $members = "," . $me . "," . $peer . ",";
    $ins = orm_table("chats");
    $ins->insert([
        "id" => $cid,
        "title" => $peer,
        "is_group" => "false",
        "members" => $members,
        "created_by" => $me,
        "created_at" => now_ms()
    ]);
    $out = json_created([
        "id" => $cid,
        "title" => $peer,
        "is_group" => "false",
        "members" => $members,
        "created_by" => $me
    ]);
    ws_broadcast("{\"event\":\"chat.new\",\"data\":" . $out . "}");
    return $out;
}

function chats_service_list(string $token): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $like = "%," . $me . ",%";
    return pg_exec_params(
        "SELECT c.id, "
        . "CASE WHEN c.is_banned = TRUE OR (c.is_group = FALSE AND c.id NOT LIKE 'saved_%' AND EXISTS ("
        . "  SELECT 1 FROM unnest(string_to_array(trim(both ',' from c.members), ',')) AS m "
        . "  WHERE m <> '' AND lower(m) <> lower($1) AND lower(m) NOT IN ('vondic','botfather') "
        . "  AND (NOT EXISTS (SELECT 1 FROM users u WHERE lower(u.username) = lower(m)) "
        . "       OR EXISTS (SELECT 1 FROM users u WHERE lower(u.username) = lower(m) AND u.is_banned = TRUE) "
        . "       OR EXISTS (SELECT 1 FROM bots b WHERE lower(b.username) = lower(m) AND b.is_banned = TRUE))"
        . ")) THEN 'Удаленный аккаунт' ELSE c.title END AS title, "
        . "c.description, "
        . "CASE WHEN c.is_banned = TRUE THEN '' ELSE c.avatar_url END AS avatar_url, "
        . "c.wallpaper, c.accent_color, c.pinned, c.muted, c.archived, c.marked_unread, c.permissions_json, c.antispam_json, "
        . "CASE WHEN c.is_banned = TRUE OR (c.is_group = FALSE AND c.id NOT LIKE 'saved_%' AND EXISTS ("
        . "  SELECT 1 FROM unnest(string_to_array(trim(both ',' from c.members), ',')) AS m "
        . "  WHERE m <> '' AND lower(m) <> lower($1) AND lower(m) NOT IN ('vondic','botfather') "
        . "  AND (NOT EXISTS (SELECT 1 FROM users u WHERE lower(u.username) = lower(m)) "
        . "       OR EXISTS (SELECT 1 FROM users u WHERE lower(u.username) = lower(m) AND u.is_banned = TRUE) "
        . "       OR EXISTS (SELECT 1 FROM bots b WHERE lower(b.username) = lower(m) AND b.is_banned = TRUE))"
        . ")) THEN TRUE ELSE FALSE END AS is_banned, "
        . "c.is_group, c.members, c.created_by, c.created_at, c.invite_code, c.public_slug, c.admins, c.banned, c.slow_mode_sec, c.is_secret, c.ttl_seconds "
        . "FROM chats c WHERE c.members LIKE $2 ORDER BY c.pinned DESC, c.created_at DESC LIMIT 80",
        [$me, $like]
    );
}

function chats_service_update(
    string $token,
    string $chatId,
    string $title,
    string $description,
    string $avatarUrl,
    string $wallpaper,
    string $accentColor,
    string $pinned,
    string $muted
): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    if ($chatId === "") {
        return json_error("validation_error", "Укажите chat_id");
    }
    if (!chats_user_can_access($me, $chatId)) {
        log_security("IDOR: @{$me} попытался изменить чужой чат {$chatId}");
        return json_error("forbidden", "Нет доступа к этому чату");
    }

    // Ensure Saved Messages also has a persisted row for personalization!
    if ($chatId === "saved_" . $me) {
        $chk = orm_table("chats");
        $chk->select("id");
        $chk->where("id", $chatId);
        $chk->limit(1);
        $ex = pg_first_row($chk->selectJson());
        if ($ex["id"] === "") {
            $ins = orm_table("chats");
            $ins->insert([
                "id" => $chatId,
                "title" => "Избранное",
                "is_group" => "false",
                "members" => "," . $me . ",",
                "created_by" => $me,
                "created_at" => now_ms()
            ]);
        }
    }

    $q = orm_table("chats");
    $q->where("id", $chatId);
    $q->limit(1);
    $cur = pg_first_row($q->selectJson());
    if ($cur["id"] === "") {
        return json_error("not_found", "Чат не найден");
    }

    $newTitle = ($title !== "") ? sanitize_text($title) : $cur["title"];
    $newDesc = sanitize_text($description);
    $newAvatar = ($avatarUrl === "") ? "" : safe_url($avatarUrl);
    $newWall = ($wallpaper !== "") ? sanitize_text($wallpaper) : ($cur["wallpaper"] ?? "default");
    $newAccent = sanitize_text($accentColor);
    $newPinned = ($pinned === "true" || $pinned === "t" || $pinned === "1") ? "true" : "false";
    $newMuted = ($muted === "true" || $muted === "t" || $muted === "1") ? "true" : "false";

    $u = orm_table("chats");
    $u->where("id", $chatId);
    $u->update([
        "title" => $newTitle,
        "description" => $newDesc,
        "avatar_url" => $newAvatar,
        "wallpaper" => $newWall,
        "accent_color" => $newAccent,
        "pinned" => $newPinned,
        "muted" => $newMuted
    ]);

    $out = json_ok([
        "id" => $chatId,
        "title" => $newTitle,
        "description" => $newDesc,
        "avatar_url" => $newAvatar,
        "wallpaper" => $newWall,
        "accent_color" => $newAccent,
        "pinned" => $newPinned,
        "muted" => $newMuted,
        "is_group" => $cur["is_group"],
        "members" => $cur["members"],
        "created_by" => $cur["created_by"]
    ]);
    ws_broadcast("{\"event\":\"chat.updated\",\"data\":" . $out . "}");
    return $out;
}

function chats_service_add_member(string $token, string $chatId, string $memberRaw): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $member = pg_ident(str_replace("@", "", trim($memberRaw)));
    if ($chatId === "" || $member === "") {
        return json_error("validation_error", "Укажите chat_id и имя участника");
    }
    if (!chats_user_can_access($me, $chatId)) {
        return json_error("forbidden", "Нет доступа к чату");
    }
    $uq = orm_table("users");
    $uq->select("id, username");
    $uq->where("username", $member);
    $uq->limit(1);
    $uRow = pg_first_row($uq->selectJson());
    if ($uRow["id"] === "") {
        return json_error("not_found", "Пользователь @{$member} не найден");
    }

    $cq = orm_table("chats");
    $cq->where("id", $chatId);
    $cq->limit(1);
    $chat = pg_first_row($cq->selectJson());
    if ($chat["is_group"] !== "t" && $chat["is_group"] !== "true") {
        return json_error("validation_error", "Участников можно добавлять только в групповые чаты");
    }
    $members = $chat["members"];
    if (str_contains($members, "," . $member . ",")) {
        return json_ok(["id" => $chatId, "members" => $members, "added" => "false"]);
    }
    $nextMembers = $members . $member . ",";
    $u = orm_table("chats");
    $u->where("id", $chatId);
    $u->update(["members" => $nextMembers]);

    $out = json_ok([
        "id" => $chatId,
        "title" => $chat["title"],
        "description" => $chat["description"],
        "avatar_url" => $chat["avatar_url"],
        "wallpaper" => $chat["wallpaper"],
        "accent_color" => $chat["accent_color"],
        "pinned" => $chat["pinned"],
        "muted" => $chat["muted"],
        "is_group" => $chat["is_group"],
        "members" => $nextMembers,
        "created_by" => $chat["created_by"]
    ]);
    ws_broadcast("{\"event\":\"chat.new\",\"data\":" . $out . "}");
    ws_broadcast("{\"event\":\"chat.updated\",\"data\":" . $out . "}");
    return $out;
}

function chats_service_remove_member(string $token, string $chatId, string $memberRaw): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $member = pg_ident(str_replace("@", "", trim($memberRaw)));
    if ($chatId === "" || $member === "") {
        return json_error("validation_error", "Укажите chat_id и участника");
    }
    $cq = orm_table("chats");
    $cq->where("id", $chatId);
    $cq->limit(1);
    $chat = pg_first_row($cq->selectJson());
    if ($chat["id"] === "") {
        return json_error("not_found", "Чат не найден");
    }
    if ($member !== $me && $chat["created_by"] !== $me) {
        return json_error("forbidden", "Удалять других участников может только создатель группы");
    }
    $nextMembers = str_replace("," . $member . ",", ",", $chat["members"]);
    $u = orm_table("chats");
    $u->where("id", $chatId);
    $u->update(["members" => $nextMembers]);

    $out = json_ok([
        "id" => $chatId,
        "members" => $nextMembers,
        "removed" => $member
    ]);
    ws_broadcast("{\"event\":\"chat.updated\",\"data\":" . $out . "}");
    return $out;
}

function chats_service_delete(string $token, string $chatId): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    if (!chats_user_can_access($me, $chatId)) {
        return json_error("forbidden", "Нет доступа к чату");
    }
    $dm = orm_table("messages");
    $dm->where("chat_id", $chatId);
    $dm->delete();
    cache_del("chat_msgs:" . $chatId);

    if ($chatId !== "saved_" . $me) {
        $dc = orm_table("chats");
        $dc->where("id", $chatId);
        $dc->delete();
    }
    $out = json_ok(["id" => $chatId, "deleted" => "true"]);
    ws_broadcast("{\"event\":\"chat.deleted\",\"data\":" . $out . "}");
    return $out;
}

function chats_service_send_message(
    string $token,
    string $chatId,
    string $text,
    string $replyToId = "",
    string $replyAuthor = "",
    string $replyPreview = "",
    string $forwardedFrom = "",
    string $isE2ee = "false",
    int $scheduledAt = 0,
    string $topicId = "",
    string $silentRaw = "false"
): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    if ($chatId === "" || $text === "") {
        return json_error("validation_error", "Укажите chat_id и текст сообщения");
    }
    if (!chats_user_can_access($me, $chatId)) {
        log_security("IDOR: @{$me} попытался отправить сообщение в чужой чат {$chatId}");
        return json_error("forbidden", "Нет доступа к этому чату");
    }

    // Check group ban / slow mode / DM privacy & blocklist
    $chatTtl = 0;
    if (!str_starts_with($chatId, "saved_")) {
        $cq = orm_table("chats");
        $cq->where("id", $chatId);
        $cq->limit(1);
        $chatRow = pg_first_row($cq->selectJson());
        if ($chatRow["id"] !== "") {
            if (str_contains($chatRow["banned"], "," . $me . ",")) {
                return json_error("forbidden", "Вы заблокированы в этой группе");
            }
            $isGrp = ($chatRow["is_group"] === "t" || $chatRow["is_group"] === "true");
            if ($isGrp) {
                $grpErr = chats_check_group_restrictions($chatRow, $me, $text);
                if ($grpErr !== "") {
                    return json_error("forbidden", $grpErr);
                }
                $spamErr = chats_check_antispam($chatRow, $me, $text);
                if ($spamErr !== "") {
                    return json_error("forbidden", $spamErr);
                }
            }
            $slowSec = to_int($chatRow["slow_mode_sec"]);
            if ($isGrp && $slowSec > 0 && $chatRow["created_by"] !== $me && !str_contains($chatRow["admins"], "," . $me . ",")) {
                $sk = "slow:" . $chatId . ":" . $me;
                if (cache_get($sk) !== "") {
                    return json_error("rate_limited", "Включён медленный режим (1 сообщение раз в {$slowSec} сек.)");
                }
                cache_set($sk, "1", $slowSec);
            }
            if (!$isGrp) {
                $peer = str_replace("," . $me . ",", ",", $chatRow["members"]);
                $peer = str_replace(",", "", $peer);
                if ($peer !== "" && $peer !== $me) {
                    $privErr = privacy_can_interact($me, $peer, "message");
                    if ($privErr !== "") {
                        return json_error("forbidden", $privErr);
                    }
                }
            }
            $chatTtl = to_int($chatRow["ttl_seconds"]);
        }
    }

    $e2eeFlag = ($isE2ee === "true" || $isE2ee === "1") ? "true" : "false";
    $silentFlag = ($silentRaw === "true" || $silentRaw === "1") ? "true" : "false";
    $safeText = ($e2eeFlag === "true") ? $text : sanitize_text($text);
    $safeTopicId = pg_ident(trim($topicId));
    $mentionsCsv = ($e2eeFlag === "true") ? "" : chats_extract_mentions($safeText);
    $safeReplyId = sanitize_text($replyToId);
    $safeReplyAuthor = sanitize_text($replyAuthor);
    $safeReplyPreview = sanitize_text($replyPreview);
    $safeForwarded = sanitize_text($forwardedFrom);
    if ($safeForwarded !== "") {
        $fwdTarget = str_replace("@", "", $safeForwarded);
        if (!privacy_can_forward_link($me, $fwdTarget)) {
            $safeForwarded = "Скрытый автор";
        }
    }
    $mid = gen_id("msg");
    $ts = ($scheduledAt > now_ms()) ? $scheduledAt : now_ms();
    $expAt = ($chatTtl > 0) ? ($ts + ($chatTtl * 1000)) : 0;
    $storedText = ($e2eeFlag === "true") ? $safeText : vproto_encrypt($safeText, vproto_key());
    $ins = orm_table("messages");
    $ins->insert([
        "id" => $mid,
        "chat_id" => $chatId,
        "topic_id" => $safeTopicId,
        "mentions" => $mentionsCsv,
        "author" => $me,
        "text" => $storedText,
        "reply_to_id" => $safeReplyId,
        "reply_author" => $safeReplyAuthor,
        "reply_preview" => $safeReplyPreview,
        "forwarded_from" => $safeForwarded,
        "pinned" => "false",
        "silent" => $silentFlag,
        "read_by" => "," . $me . ",",
        "is_e2ee" => $e2eeFlag,
        "expires_at" => $expAt,
        "scheduled_at" => ($scheduledAt > now_ms()) ? $scheduledAt : 0,
        "ts" => $ts
    ]);
    cache_del("chat_msgs:" . $chatId);
    $json = json_encode([
        "id" => $mid,
        "chat_id" => $chatId,
        "topic_id" => $safeTopicId,
        "mentions" => $mentionsCsv,
        "author" => $me,
        "text" => $safeText,
        "reactions" => "",
        "reply_to_id" => $safeReplyId,
        "reply_author" => $safeReplyAuthor,
        "reply_preview" => $safeReplyPreview,
        "forwarded_from" => $safeForwarded,
        "pinned" => "false",
        "silent" => $silentFlag,
        "read_by" => "," . $me . ",",
        "is_e2ee" => $e2eeFlag,
        "expires_at" => $expAt,
        "scheduled_at" => ($scheduledAt > now_ms()) ? $scheduledAt : 0,
        "ts" => $ts
    ]);
    if ($scheduledAt <= now_ms()) {
        ws_broadcast("{\"event\":\"message.new\",\"data\":" . $json . "}");
        kafka_publish("vondic.messages", $chatId, $json);

        // Mention alerts (@username)
        if ($mentionsCsv !== "" && $silentFlag !== "true") {
            $mList = explode(",", $mentionsCsv);
            foreach ($mList as $mu) {
                $muClean = trim($mu);
                if ($muClean !== "" && $muClean !== $me) {
                    ws_broadcast("{\"event\":\"chat.mention\",\"data\":" . json_ok([
                        "chat_id" => $chatId,
                        "message_id" => $mid,
                        "from" => $me,
                        "to" => $muClean,
                        "preview" => substr($safeText, 0, 120)
                    ]) . "}");
                    push_notify_user($muClean, "@" . $me . " упомянул(а) вас", substr($safeText, 0, 120), "/web", "vondic-mention-" . $chatId);
                }
            }
        }

        // Отправляем VAPID Web Push всем участникам чата, кроме отправителя (если не Send Silently!)
        if (!str_starts_with($chatId, "saved_") && $silentFlag !== "true") {
            $pq = orm_table("chats");
            $pq->select("members, title, is_group");
            $pq->where("id", $chatId);
            $pq->limit(1);
            $pChat = pg_first_row($pq->selectJson());
            if ($pChat["members"] !== "") {
                $preview = ($e2eeFlag === "true") ? "🔒 Зашифрованное сообщение" : $safeText;
                if (str_starts_with($preview, "[img]")) { $preview = "📷 Фото"; }
                elseif (str_starts_with($preview, "[video]")) { $preview = "🎬 Видео"; }
                elseif (str_starts_with($preview, "[videonote]")) { $preview = "⭕ Видеосообщение"; }
                elseif (str_starts_with($preview, "[voice]") || str_starts_with($preview, "[audio]")) { $preview = "🎤 Голосовое сообщение"; }
                elseif (str_starts_with($preview, "[file]")) { $preview = "📎 Файл"; }
                $isGrpPush = ($pChat["is_group"] === "t" || $pChat["is_group"] === "true");
                $pushTitle = $isGrpPush ? ($pChat["title"] . " · @" . $me) : ("@" . $me);
                $mParts = explode(",", $pChat["members"]);
                foreach ($mParts as $mp) {
                    $targetU = trim($mp);
                    if ($targetU !== "" && $targetU !== $me && $targetU !== "BotFather" && $targetU !== "Vondic") {
                        push_notify_user($targetU, $pushTitle, $preview, "/web", "vondic-chat-" . $chatId);
                    }
                }
            }
        }
    }

    // Dispatch to @Vondic, @BotFather or any user-created bot in this DM chat
    if ($scheduledAt <= now_ms()) {
        if (str_contains($chatId, "Vondic") && $me !== "Vondic") {
            vondic_bot_handle_incoming($chatId, $me, $safeText);
        } elseif (str_contains($chatId, "BotFather") && $me !== "BotFather") {
            bots_handle_botfather($chatId, $me, $safeText);
        } elseif (str_starts_with($chatId, "dm_")) {
            $cq2 = orm_table("chats");
            $cq2->where("id", $chatId);
            $cq2->limit(1);
            $cRow = pg_first_row($cq2->selectJson());
            $members = $cRow["members"];
            $peer2 = str_replace("," . $me . ",", ",", $members);
            $peer2 = str_replace(",", "", $peer2);
            if ($peer2 !== "" && $peer2 !== $me) {
                $bq = orm_table("bots");
                $bq->where("username", $peer2);
                $bq->limit(1);
                $botRow = pg_first_row($bq->selectJson());
                if ($botRow["id"] !== "") {
                    bots_enqueue_update($peer2, "message", $chatId, $me, $safeText);
                }
            }
        } elseif (!str_starts_with($chatId, "saved_")) {
            $gq2 = orm_table("chats");
            $gq2->select("members, is_group");
            $gq2->where("id", $chatId);
            $gq2->limit(1);
            $gRow = pg_first_row($gq2->selectJson());
            if ($gRow["is_group"] === "t" || $gRow["is_group"] === "true") {
                bots_dispatch_group_message($chatId, $gRow["members"], $me, $safeText);
            }
        }
    }

    return $json;
}

function chats_service_get_messages(string $token, string $chatId, int $beforeTs = 0, int $limitVal = 50, string $topicId = ""): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    if ($chatId === "") {
        return json_error("validation_error", "Укажите chat_id");
    }
    if (!str_starts_with($chatId, "saved_")) {
        $bcq = orm_table("chats");
        $bcq->select("id, is_banned");
        $bcq->where("id", $chatId);
        $bcq->limit(1);
        $bRow = pg_first_row($bcq->selectJson());
        if ($bRow["id"] !== "" && ($bRow["is_banned"] === "t" || $bRow["is_banned"] === "true")) {
            return json_error("account_deleted", "Удаленный аккаунт — переписка удалена, вход в чат недоступен");
        }
    }
    if (!chats_user_can_access($me, $chatId)) {
        log_security("IDOR: @{$me} попытался прочитать чужой чат {$chatId}");
        return json_error("forbidden", "Нет доступа к этому чату");
    }
    $now = now_ms();
    // Auto-purge expired disappearing messages in secret/TTL chats
    $expDel = orm_table("messages");
    $expDel->where("chat_id", $chatId);
    $expDel->whereGt("expires_at", 0);
    $expDel->whereLt("expires_at", $now);
    $expDel->delete();

    $lim = ($limitVal > 0 && $limitVal <= 150) ? $limitVal : 50;
    $q = orm_table("messages");
    $q->where("chat_id", $chatId);
    $safeTopic = pg_ident(trim($topicId));
    if ($safeTopic !== "") {
        $q->where("topic_id", $safeTopic);
    }
    $q->whereLte("scheduled_at", $now);
    if ($beforeTs > 0) {
        $q->whereLt("ts", $beforeTs);
    }
    $q->orderBy("ts", "DESC");
    $q->limit($lim);
    return vproto_decrypt_json($q->selectJson(), vproto_key());
}

function chats_service_create_invite(string $token, string $chatId): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $cq = orm_table("chats");
    $cq->where("id", $chatId);
    $cq->limit(1);
    $chat = pg_first_row($cq->selectJson());
    if ($chat["id"] === "" || !chats_user_can_access($me, $chatId)) {
        return json_error("forbidden", "Нет доступа к чату");
    }
    $code = "vjoin_" . substr(sha256_hex($chatId . "_" . now_ms()), 0, 12);
    $u = orm_table("chats");
    $u->where("id", $chatId);
    $u->update(["invite_code" => $code]);
    return json_ok(["chat_id" => $chatId, "invite_code" => $code]);
}

function chats_service_join_by_code(string $token, string $codeRaw): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $code = sanitize_text($codeRaw);
    if ($code === "") {
        return json_error("validation_error", "Укажите код приглашения");
    }
    $cq = orm_table("chats");
    $cq->where("invite_code", $code);
    $cq->orWhere("public_slug", str_replace("@", "", $code));
    $cq->limit(1);
    $chat = pg_first_row($cq->selectJson());
    if ($chat["id"] === "") {
        return json_error("not_found", "Приглашение недействительно или группа не найдена");
    }
    if (str_contains($chat["banned"], "," . $me . ",")) {
        return json_error("forbidden", "Вы заблокированы в этой группе");
    }
    $members = $chat["members"];
    if (!str_contains($members, "," . $me . ",")) {
        $members = $members . $me . ",";
        $u = orm_table("chats");
        $u->where("id", $chat["id"]);
        $u->update(["members" => $members]);
    }
    $out = json_ok([
        "id" => $chat["id"],
        "title" => $chat["title"],
        "is_group" => $chat["is_group"],
        "members" => $members,
        "created_by" => $chat["created_by"]
    ]);
    ws_broadcast("{\"event\":\"chat.new\",\"data\":" . $out . "}");
    return $out;
}

function chats_service_update_roles(
    string $token,
    string $chatId,
    string $action,
    string $targetRaw,
    int $slowModeSec,
    string $publicSlug
): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $cq = orm_table("chats");
    $cq->where("id", $chatId);
    $cq->limit(1);
    $chat = pg_first_row($cq->selectJson());
    if ($chat["id"] === "") {
        return json_error("not_found", "Чат не найден");
    }
    $isOwner = ($chat["created_by"] === $me);
    $isAdmin = str_contains($chat["admins"], "," . $me . ",");
    if (!$isOwner && !$isAdmin) {
        return json_error("forbidden", "Недостаточно прав администратора");
    }

    $admins = $chat["admins"];
    $banned = $chat["banned"];
    $members = $chat["members"];
    $slow = to_int($chat["slow_mode_sec"]);
    $slug = $chat["public_slug"];
    $target = pg_ident(str_replace("@", "", trim($targetRaw)));

    if ($action === "add_admin" && $isOwner && $target !== "") {
        if (!str_contains($admins, "," . $target . ",")) {
            $admins = ($admins === "") ? ("," . $target . ",") : ($admins . $target . ",");
        }
    } elseif ($action === "remove_admin" && $isOwner && $target !== "") {
        $admins = str_replace("," . $target . ",", ",", $admins);
    } elseif ($action === "ban" && $target !== "" && $target !== $chat["created_by"]) {
        if (!str_contains($banned, "," . $target . ",")) {
            $banned = ($banned === "") ? ("," . $target . ",") : ($banned . $target . ",");
        }
        $members = str_replace("," . $target . ",", ",", $members);
    } elseif ($action === "unban" && $target !== "") {
        $banned = str_replace("," . $target . ",", ",", $banned);
    } elseif ($action === "slow_mode") {
        $slow = ($slowModeSec >= 0 && $slowModeSec <= 3600) ? $slowModeSec : 0;
    } elseif ($action === "public_slug" && $isOwner) {
        $slug = pg_ident(str_replace("@", "", trim($publicSlug)));
    }

    $u = orm_table("chats");
    $u->where("id", $chatId);
    $u->update([
        "admins" => $admins,
        "banned" => $banned,
        "members" => $members,
        "slow_mode_sec" => $slow,
        "public_slug" => $slug
    ]);
    $out = json_ok([
        "id" => $chatId,
        "admins" => $admins,
        "banned" => $banned,
        "members" => $members,
        "slow_mode_sec" => $slow,
        "public_slug" => $slug
    ]);
    ws_broadcast("{\"event\":\"chat.updated\",\"data\":" . $out . "}");
    return $out;
}

function chats_service_create_secret(string $token, string $peerRaw, int $ttlSeconds): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $peer = pg_ident(str_replace("@", "", trim($peerRaw)));
    if ($peer === "" || $peer === $me) {
        return json_error("validation_error", "Укажите собеседника");
    }
    $privErr = privacy_can_interact($me, $peer, "message");
    if ($privErr !== "") {
        return json_error("forbidden", $privErr);
    }
    $a = $me;
    $b = $peer;
    if ($a > $b) {
        $a = $peer;
        $b = $me;
    }
    $cid = "sec_" . $a . "_" . $b;
    $ttl = ($ttlSeconds >= 0 && $ttlSeconds <= 604800) ? $ttlSeconds : 60;
    $q = orm_table("chats");
    $q->where("id", $cid);
    $q->limit(1);
    $existing = pg_first_row($q->selectJson());
    if ($existing["id"] !== "") {
        return json_ok([
            "id" => $existing["id"],
            "title" => $peer,
            "is_group" => "false",
            "is_secret" => "true",
            "ttl_seconds" => $existing["ttl_seconds"],
            "members" => $existing["members"]
        ]);
    }
    $members = "," . $me . "," . $peer . ",";
    $ins = orm_table("chats");
    $ins->insert([
        "id" => $cid,
        "title" => $peer,
        "is_group" => "false",
        "is_secret" => "true",
        "ttl_seconds" => $ttl,
        "members" => $members,
        "created_by" => $me,
        "created_at" => now_ms()
    ]);
    $out = json_created([
        "id" => $cid,
        "title" => $peer,
        "is_group" => "false",
        "is_secret" => "true",
        "ttl_seconds" => $ttl,
        "members" => $members,
        "created_by" => $me
    ]);
    ws_broadcast("{\"event\":\"chat.new\",\"data\":" . $out . "}");
    return $out;
}

function chats_service_set_ttl(string $token, string $chatId, int $ttlSeconds): string {
    $me = auth_get_user($token);
    if ($me === "" || !chats_user_can_access($me, $chatId)) {
        return json_error("forbidden", "Нет доступа");
    }
    $ttl = ($ttlSeconds >= 0 && $ttlSeconds <= 604800) ? $ttlSeconds : 0;
    $u = orm_table("chats");
    $u->where("id", $chatId);
    $u->update(["ttl_seconds" => $ttl]);
    $out = json_ok(["id" => $chatId, "ttl_seconds" => $ttl]);
    ws_broadcast("{\"event\":\"chat.updated\",\"data\":" . $out . "}");
    return $out;
}

function chats_service_list_scheduled(string $token, string $chatId): string {
    $me = auth_get_user($token);
    if ($me === "" || !chats_user_can_access($me, $chatId)) {
        return json_error("forbidden", "Нет доступа");
    }
    $q = orm_table("messages");
    $q->where("chat_id", $chatId);
    $q->where("author", $me);
    $q->whereGt("scheduled_at", now_ms());
    $q->orderBy("scheduled_at", "ASC");
    $q->limit(50);
    return vproto_decrypt_json($q->selectJson(), vproto_key());
}

function chats_service_export(string $token, string $chatId): string {
    $me = auth_get_user($token);
    if ($me === "" || !chats_user_can_access($me, $chatId)) {
        return json_error("forbidden", "Нет доступа");
    }
    $q = orm_table("messages");
    $q->where("chat_id", $chatId);
    $q->whereLte("scheduled_at", now_ms());
    $q->orderBy("ts", "ASC");
    $q->limit(1000);
    return vproto_decrypt_json($q->selectJson(), vproto_key());
}

function chats_service_pin_message(string $token, string $msgId, string $pinnedVal, string $scopeRaw = "all"): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    if ($msgId === "") {
        return json_error("validation_error", "Укажите message_id");
    }
    $fq = orm_table("messages");
    $fq->where("id", $msgId);
    $fq->limit(1);
    $row = pg_first_row($fq->selectJson());
    if ($row["id"] === "") {
        return json_error("not_found", "Сообщение не найдено");
    }
    $chatId = $row["chat_id"];
    if (!chats_user_can_access($me, $chatId)) {
        return json_error("forbidden", "Нет доступа к чату");
    }

    $isPin = ($pinnedVal === "false" || $pinnedVal === "0") ? "false" : "true";
    $scope = ($scopeRaw === "self") ? "self" : "all";
    $selfPid = "pin_" . $chatId . "_" . $msgId . "_" . $me;
    $allPid = "pin_" . $chatId . "_" . $msgId . "_all";

    if ($isPin === "true") {
        $targetPid = ($scope === "self") ? $selfPid : $allPid;
        $pq = orm_table("pinned_messages");
        $pq->where("id", $targetPid);
        $pq->limit(1);
        $existingPin = pg_first_row($pq->selectJson());
        if ($existingPin["id"] === "") {
            $ins = orm_table("pinned_messages");
            $ins->insert([
                "id" => $targetPid,
                "chat_id" => $chatId,
                "message_id" => $msgId,
                "pinned_by" => $me,
                "scope" => $scope,
                "created_at" => now_ms()
            ]);
        }
        if ($scope === "all") {
            $u = orm_table("messages");
            $u->where("id", $msgId);
            $u->update(["pinned" => "true"]);
            cache_del("chat_msgs:" . $chatId);
            $out = json_ok([
                "id" => $msgId,
                "chat_id" => $chatId,
                "pinned" => "true",
                "scope" => "all",
                "pinned_by" => $me
            ]);
            ws_broadcast("{\"event\":\"message.pinned\",\"data\":" . $out . "}");
            return $out;
        }
        return json_ok([
            "id" => $msgId,
            "chat_id" => $chatId,
            "pinned" => "true",
            "scope" => "self",
            "pinned_by" => $me
        ]);
    }

    // Unpinning
    $aq = orm_table("pinned_messages");
    $aq->where("id", $allPid);
    $aq->limit(1);
    $hasAll = pg_first_row($aq->selectJson())["id"] !== "";
    $hasLegacy = ($row["pinned"] === "t" || $row["pinned"] === "true");

    if ($scopeRaw === "self") {
        $ds = orm_table("pinned_messages");
        $ds->where("id", $selfPid);
        $ds->delete();
        return json_ok([
            "id" => $msgId,
            "chat_id" => $chatId,
            "pinned" => "false",
            "scope" => "self",
            "pinned_by" => $me
        ]);
    }

    $ds = orm_table("pinned_messages");
    $ds->where("id", $selfPid);
    $ds->delete();

    if ($hasAll || $hasLegacy) {
        $da = orm_table("pinned_messages");
        $da->where("id", $allPid);
        $da->delete();
        $u = orm_table("messages");
        $u->where("id", $msgId);
        $u->update(["pinned" => "false"]);
        cache_del("chat_msgs:" . $chatId);
        $out = json_ok([
            "id" => $msgId,
            "chat_id" => $chatId,
            "pinned" => "false",
            "scope" => "all",
            "pinned_by" => $me
        ]);
        ws_broadcast("{\"event\":\"message.pinned\",\"data\":" . $out . "}");
        return $out;
    }

    return json_ok([
        "id" => $msgId,
        "chat_id" => $chatId,
        "pinned" => "false",
        "scope" => "self",
        "pinned_by" => $me
    ]);
}

function chats_service_list_pins(string $token, string $chatId): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    if ($chatId === "" || !chats_user_can_access($me, $chatId)) {
        return json_error("forbidden", "Нет доступа к чату");
    }
    $q = orm_table("pinned_messages");
    $q->where("chat_id", $chatId);
    $q->orderBy("created_at", "ASC");
    $q->limit(100);
    $rowsJson = $q->selectJson();

    $items = "";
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
        $sc = json_get_path($chunk, "scope");
        $by = json_get_path($chunk, "pinned_by");
        if ($sc === "all" || $by === $me) {
            if ($items !== "") {
                $items = $items . ",";
            }
            $items = $items . $chunk;
        }
        $pos = $objEnd + 1;
    }
    return "[" . $items . "]";
}

function chats_service_mark_read(string $token, string $chatId): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    if ($chatId === "" || !chats_user_can_access($me, $chatId)) {
        return json_error("forbidden", "Нет доступа к чату");
    }
    $q = orm_table("messages");
    $q->select("id, author, read_by");
    $q->where("chat_id", $chatId);
    $q->whereNeq("author", $me);
    $q->orderBy("ts", "DESC");
    $q->limit(80);
    $rowsJson = $q->selectJson();

    // Update unread messages safely via ORM
    $needle = "," . $me . ",";
    $updated = 0;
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
        $mid = substr($rowsJson, $idStart, $idEnd - $idStart);

        $rbPos = strpos($rowsJson, "\"read_by\":\"", $idEnd);
        $objEnd = strpos($rowsJson, "}", $idEnd);
        $curRb = "";
        if ($rbPos >= 0 && ($objEnd < 0 || $rbPos < $objEnd)) {
            $rbStart = $rbPos + 11;
            $rbEnd = strpos($rowsJson, "\"", $rbStart);
            if ($rbEnd >= 0) {
                $curRb = substr($rowsJson, $rbStart, $rbEnd - $rbStart);
            }
        }
        if (!str_contains($curRb, $needle)) {
            $nextRb = ($curRb === "") ? $needle : ($curRb . $me . ",");
            $u = orm_table("messages");
            $u->where("id", $mid);
            $u->update(["read_by" => $nextRb]);
            $updated = $updated + 1;
        }
        $pos = ($objEnd >= 0) ? ($objEnd + 1) : ($idEnd + 1);
    }

    if ($updated > 0) {
        cache_del("chat_msgs:" . $chatId);
        $ev = json_ok(["chat_id" => $chatId, "reader" => $me, "updated" => $updated]);
        ws_broadcast("{\"event\":\"message.read\",\"data\":" . $ev . "}");
    }
    return json_ok(["chat_id" => $chatId, "reader" => $me, "updated" => $updated]);
}

function chats_service_typing(string $token, string $chatId, string $action): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    if ($chatId === "" || !chats_user_can_access($me, $chatId)) {
        return json_error("forbidden", "Нет доступа к чату");
    }
    $act = sanitize_text($action);
    if ($act === "") {
        $act = "typing";
    }
    $out = json_ok([
        "chat_id" => $chatId,
        "username" => $me,
        "action" => $act
    ]);
    ws_broadcast("{\"event\":\"chat.typing\",\"data\":" . $out . "}");
    return $out;
}

function chats_service_link_preview(string $token, string $url): string {
    return chats_service_link_preview_cached($token, $url);
}

function chats_service_unread_counts(string $token): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $cq = orm_table("chats");
    $cq->select("id");
    $cq->whereLike("members", "," . $me . ",");
    $cq->limit(50);
    $chatsJson = $cq->selectJson();

    $needle = "," . $me . ",";
    $counts = [];
    $pos = 0;
    while (true) {
        $idPos = strpos($chatsJson, "\"id\":\"", $pos);
        if ($idPos < 0) {
            break;
        }
        $idStart = $idPos + 6;
        $idEnd = strpos($chatsJson, "\"", $idStart);
        if ($idEnd < 0) {
            break;
        }
        $cid = substr($chatsJson, $idStart, $idEnd - $idStart);
        $pos = $idEnd + 1;

        $mq = orm_table("messages");
        $mq->select("id, read_by");
        $mq->where("chat_id", $cid);
        $mq->whereNeq("author", $me);
        $mq->orderBy("ts", "DESC");
        $mq->limit(50);
        $mJson = $mq->selectJson();

        $cnt = 0;
        $mpos = 0;
        while (true) {
            $rbPos = strpos($mJson, "\"read_by\":\"", $mpos);
            if ($rbPos < 0) {
                break;
            }
            $rbStart = $rbPos + 11;
            $rbEnd = strpos($mJson, "\"", $rbStart);
            if ($rbEnd < 0) {
                break;
            }
            $rb = substr($mJson, $rbStart, $rbEnd - $rbStart);
            if (!str_contains($rb, $needle)) {
                $cnt = $cnt + 1;
            }
            $mpos = $rbEnd + 1;
        }
        if ($cnt > 0) {
            $counts[$cid] = $cnt;
        }
    }
    return json_encode($counts);
}

function chats_service_edit_message(string $token, string $msgId, string $newText): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    if ($msgId === "" || $newText === "") {
        return json_error("validation_error", "Укажите message_id и новый текст");
    }
    $fq = orm_table("messages");
    $fq->where("id", $msgId);
    $fq->limit(1);
    $existing = pg_first_row($fq->selectJson());

    $safeNew = sanitize_text($newText);
    $stored = vproto_encrypt($safeNew, vproto_key());
    $q = orm_table("messages");
    $q->where("id", $msgId);
    $q->where("author", $me);
    $q->update(["text" => $stored]);

    if ($existing["chat_id"] !== "") {
        cache_del("chat_msgs:" . $existing["chat_id"]);
    }
    $out = json_ok(["id" => $msgId, "text" => $safeNew, "edited" => "true"]);
    ws_broadcast("{\"event\":\"message.edited\",\"data\":" . $out . "}");
    return $out;
}

function chats_service_delete_message(string $token, string $msgId): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $fq = orm_table("messages");
    $fq->where("id", $msgId);
    $fq->limit(1);
    $existing = pg_first_row($fq->selectJson());

    $q = orm_table("messages");
    $q->where("id", $msgId);
    $q->where("author", $me);
    $q->delete();

    if ($existing["chat_id"] !== "") {
        cache_del("chat_msgs:" . $existing["chat_id"]);
    }
    $out = json_ok(["id" => $msgId, "deleted" => "true"]);
    ws_broadcast("{\"event\":\"message.deleted\",\"data\":" . $out . "}");
    return $out;
}

function chats_build_reactions_summary(string $targetType, string $targetId): string {
    $q = orm_table("user_reactions");
    $q->select("username, emoji");
    $q->where("target_type", $targetType);
    $q->where("target_id", $targetId);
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

function chats_service_react_message(string $token, string $msgId, string $emoji): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $cleanEmoji = trim($emoji);
    if ($msgId === "" || $cleanEmoji === "") {
        return json_error("validation_error", "Укажите message_id и emoji");
    }
    $q = orm_table("messages");
    $q->where("id", $msgId);
    $q->limit(1);
    $row = pg_first_row($q->selectJson());
    if ($row["id"] === "") {
        return json_error("not_found", "Сообщение не найдено");
    }
    if (!chats_user_can_access($me, $row["chat_id"])) {
        return json_error("forbidden", "Нет доступа к чату");
    }

    $rid = "rx_" . sha256_hex("msg|" . $msgId . "|" . $me . "|" . $cleanEmoji);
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
            "target_type" => "msg",
            "target_id" => $msgId,
            "username" => $me,
            "emoji" => $cleanEmoji,
            "created_at" => now_ms()
        ]);
    }

    $next = chats_build_reactions_summary("msg", $msgId);
    $u = orm_table("messages");
    $u->where("id", $msgId);
    $u->update(["reactions" => $next]);

    if ($row["chat_id"] !== "") {
        cache_del("chat_msgs:" . $row["chat_id"]);
    }
    $out = json_ok([
        "id" => $msgId,
        "reactions" => $next,
        "action" => $action,
        "emoji" => $cleanEmoji,
        "username" => $me
    ]);
    ws_broadcast("{\"event\":\"message.reacted\",\"data\":" . $out . "}");
    return $out;
}

function chats_extract_mentions(string $text): string {
    if (!str_contains($text, "@")) {
        return "";
    }
    $found = ",";
    $len = strlen($text);
    for ($i = 0; $i < $len; $i++) {
        if (substr($text, $i, 1) === "@") {
            $name = "";
            $j = $i + 1;
            while ($j < $len && strlen($name) < 32) {
                $ch = substr($text, $j, 1);
                $isOk = ($ch >= "a" && $ch <= "z") || ($ch >= "A" && $ch <= "Z") || ($ch >= "0" && $ch <= "9") || $ch === "_";
                if (!$isOk) {
                    break;
                }
                $name .= $ch;
                $j = $j + 1;
            }
            if (strlen($name) >= 2 && !str_contains($found, "," . $name . ",")) {
                $found .= $name . ",";
            }
        }
    }
    return ($found === ",") ? "" : $found;
}

function chats_service_mention_counts(string $token): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $now = now_ms();
    $res = pg_exec_params(
        "SELECT chat_id, COUNT(*) AS count FROM messages "
        . "WHERE mentions LIKE $1 AND read_by NOT LIKE $2 AND author <> $3 AND scheduled_at <= " . to_string($now) . " "
        . "GROUP BY chat_id",
        ["%," . $me . ",%", "%," . $me . ",%", $me]
    );
    return $res;
}

function chats_service_create_topic(string $token, string $chatId, string $titleRaw, string $iconRaw = "💬", string $colorRaw = "#2D81E0"): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    if ($chatId === "" || !chats_user_can_access($me, $chatId)) {
        return json_error("forbidden", "Нет доступа к группе");
    }
    $title = sanitize_text($titleRaw);
    if ($title === "") {
        return json_error("validation_error", "Укажите название топика");
    }
    $tid = gen_id("top");
    $icon = trim($iconRaw);
    if ($icon === "") {
        $icon = "💬";
    }
    $color = trim($colorRaw);
    if ($color === "") {
        $color = "#2D81E0";
    }
    $now = now_ms();
    $ins = orm_table("chat_topics");
    $ins->insert([
        "id" => $tid,
        "chat_id" => $chatId,
        "title" => $title,
        "icon" => $icon,
        "color" => $color,
        "created_by" => $me,
        "is_closed" => "false",
        "pinned" => "false",
        "created_at" => $now
    ]);
    $out = json_created([
        "id" => $tid,
        "chat_id" => $chatId,
        "title" => $title,
        "icon" => $icon,
        "color" => $color,
        "created_by" => $me,
        "is_closed" => "false",
        "pinned" => "false",
        "created_at" => $now
    ]);
    ws_broadcast("{\"event\":\"topic.created\",\"data\":" . $out . "}");
    return $out;
}

function chats_service_list_topics(string $token, string $chatId): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    if ($chatId === "" || !chats_user_can_access($me, $chatId)) {
        return json_error("forbidden", "Нет доступа к группе");
    }
    $q = orm_table("chat_topics");
    $q->where("chat_id", $chatId);
    $q->orderByRaw("pinned DESC, created_at ASC");
    $q->limit(100);
    return $q->selectJson();
}

function chats_service_update_topic(string $token, string $topicId, string $titleRaw, string $isClosedRaw, string $pinnedRaw): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $q = orm_table("chat_topics");
    $q->where("id", $topicId);
    $q->limit(1);
    $row = pg_first_row($q->selectJson());
    if ($row["id"] === "" || !chats_user_can_access($me, $row["chat_id"])) {
        return json_error("forbidden", "Топик не найден");
    }
    $title = (trim($titleRaw) !== "") ? sanitize_text($titleRaw) : $row["title"];
    $closed = ($isClosedRaw !== "") ? (($isClosedRaw === "true" || $isClosedRaw === "1") ? "true" : "false") : (($row["is_closed"] === "t" || $row["is_closed"] === "true") ? "true" : "false");
    $pin = ($pinnedRaw !== "") ? (($pinnedRaw === "true" || $pinnedRaw === "1") ? "true" : "false") : (($row["pinned"] === "t" || $row["pinned"] === "true") ? "true" : "false");
    $u = orm_table("chat_topics");
    $u->where("id", $topicId);
    $u->update([
        "title" => $title,
        "is_closed" => $closed,
        "pinned" => $pin
    ]);
    $out = json_ok([
        "id" => $topicId,
        "chat_id" => $row["chat_id"],
        "title" => $title,
        "is_closed" => $closed,
        "pinned" => $pin
    ]);
    ws_broadcast("{\"event\":\"topic.updated\",\"data\":" . $out . "}");
    return $out;
}

function chats_service_delete_topic(string $token, string $topicId): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $q = orm_table("chat_topics");
    $q->where("id", $topicId);
    $q->limit(1);
    $row = pg_first_row($q->selectJson());
    if ($row["id"] === "" || !chats_user_can_access($me, $row["chat_id"])) {
        return json_error("forbidden", "Топик не найден");
    }
    $d = orm_table("chat_topics");
    $d->where("id", $topicId);
    $d->delete();
    $out = json_ok(["id" => $topicId, "chat_id" => $row["chat_id"], "deleted" => "true"]);
    ws_broadcast("{\"event\":\"topic.deleted\",\"data\":" . $out . "}");
    return $out;
}
