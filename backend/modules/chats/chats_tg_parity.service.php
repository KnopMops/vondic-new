<?php

function chats_log_audit(string $chatId, string $actor, string $action, string $target = "", string $details = ""): void {
    if ($chatId === "" || $actor === "") {
        return;
    }
    $ins = orm_table("chat_audit_log");
    $ins->insert([
        "id" => gen_id("aud"),
        "chat_id" => $chatId,
        "actor" => $actor,
        "action" => $action,
        "target" => $target,
        "details" => sanitize_text($details),
        "created_at" => now_ms()
    ]);
}

function chats_is_group_admin(array $chatRow, string $username): bool {
    if ($chatRow["created_by"] === $username) {
        return true;
    }
    return str_contains("," . $chatRow["admins"] . ",", "," . $username . ",");
}

function chats_service_archive(string $token, string $chatId, string $archivedRaw): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    if ($chatId === "") {
        return json_error("validation_error", "Укажите chat_id");
    }
    // Allow archiving/unarchiving even banned/deleted chats as long as the user is in members!
    $cq = orm_table("chats");
    $cq->select("id, members");
    $cq->where("id", $chatId);
    $cq->limit(1);
    $row = pg_first_row($cq->selectJson());
    if ($row["id"] === "" || !str_contains($row["members"], "," . $me . ",")) {
        return json_error("forbidden", "Нет доступа к чату");
    }
    $flag = ($archivedRaw === "true" || $archivedRaw === "1") ? "true" : "false";
    $u = orm_table("chats");
    $u->where("id", $chatId);
    $u->update(["archived" => $flag]);
    return json_ok(["chat_id" => $chatId, "archived" => $flag]);
}

function chats_service_mark_unread(string $token, string $chatId, string $unreadRaw): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    if ($chatId === "" || !chats_user_can_access($me, $chatId)) {
        return json_error("forbidden", "Нет доступа к чату");
    }
    $flag = ($unreadRaw === "true" || $unreadRaw === "1") ? "true" : "false";
    $u = orm_table("chats");
    $u->where("id", $chatId);
    $u->update(["marked_unread" => $flag]);
    return json_ok(["chat_id" => $chatId, "marked_unread" => $flag]);
}

function chats_service_clear_history(string $token, string $chatId): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    if ($chatId === "" || !chats_user_can_access($me, $chatId)) {
        return json_error("forbidden", "Нет доступа к чату");
    }
    $d = orm_table("messages");
    $d->where("chat_id", $chatId);
    $d->delete();
    cache_del("chat_msgs:" . $chatId);
    chats_log_audit($chatId, $me, "clear_history", "", "История чата очищена");
    $out = json_ok(["chat_id" => $chatId, "cleared" => "true"]);
    ws_broadcast("{\"event\":\"chat.cleared\",\"data\":" . $out . "}");
    return $out;
}

function chats_service_bulk_delete(string $token, string $chatId, string $msgIdsCsv): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    if ($chatId === "" || !chats_user_can_access($me, $chatId)) {
        return json_error("forbidden", "Нет доступа к чату");
    }
    $cq = orm_table("chats");
    $cq->select("id, created_by, admins, is_group");
    $cq->where("id", $chatId);
    $cq->limit(1);
    $cRow = pg_first_row($cq->selectJson());
    $isAdm = ($cRow["id"] !== "") && chats_is_group_admin($cRow, $me);

    $parts = explode(",", $msgIdsCsv);
    $deletedCount = 0;
    foreach ($parts as $rawId) {
        $mid = trim($rawId);
        if ($mid === "") {
            continue;
        }
        $mq = orm_table("messages");
        $mq->select("id, author, chat_id");
        $mq->where("id", $mid);
        $mq->where("chat_id", $chatId);
        $mq->limit(1);
        $m = pg_first_row($mq->selectJson());
        if ($m["id"] !== "" && ($m["author"] === $me || $isAdm)) {
            $del = orm_table("messages");
            $del->where("id", $mid);
            $del->delete();
            $deletedCount = $deletedCount + 1;
            ws_broadcast("{\"event\":\"message.deleted\",\"data\":" . json_ok(["id" => $mid, "chat_id" => $chatId]) . "}");
        }
    }
    cache_del("chat_msgs:" . $chatId);
    if ($deletedCount > 0) {
        chats_log_audit($chatId, $me, "bulk_delete", "", "Удалено сообщений: " . to_string($deletedCount));
    }
    return json_ok(["chat_id" => $chatId, "deleted_count" => to_string($deletedCount)]);
}

function chats_service_checklist_toggle(string $token, string $messageId, int $itemIdx): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $mq = orm_table("messages");
    $mq->where("id", $messageId);
    $mq->limit(1);
    $m = pg_first_row($mq->selectJson());
    if ($m["id"] === "" || !chats_user_can_access($me, $m["chat_id"])) {
        return json_error("forbidden", "Нет доступа к сообщению");
    }
    $plain = vproto_decrypt($m["text"], vproto_key());
    if (!str_starts_with($plain, "[checklist:") || !str_ends_with($plain, "]")) {
        return json_error("validation_error", "Сообщение не является чеклистом");
    }
    $inner = substr($plain, 11, strlen($plain) - 12);
    $parts = explode("|", $inner);
    $targetPos = $itemIdx + 1; // parts[0] is checklist title
    if ($targetPos < 1 || $targetPos >= count($parts)) {
        return json_error("validation_error", "Некорректный индекс пункта");
    }
    $nextInner = $parts[0];
    $cnt = count($parts);
    for ($i = 1; $i < $cnt; $i++) {
        $seg = $parts[$i];
        if ($i === $targetPos) {
            if (str_starts_with($seg, "1:")) {
                $seg = "0:" . substr($seg, 2);
            } elseif (str_starts_with($seg, "0:")) {
                $seg = "1:" . substr($seg, 2);
            } else {
                $seg = "1:" . $seg;
            }
        }
        $nextInner .= "|" . $seg;
    }
    $updatedPlain = "[checklist:" . $nextInner . "]";
    $u = orm_table("messages");
    $u->where("id", $messageId);
    $u->update(["text" => vproto_encrypt($updatedPlain, vproto_key())]);
    cache_del("chat_msgs:" . $m["chat_id"]);
    $out = json_ok([
        "id" => $messageId,
        "chat_id" => $m["chat_id"],
        "text" => $updatedPlain,
        "edited" => "true"
    ]);
    ws_broadcast("{\"event\":\"message.edited\",\"data\":" . $out . "}");
    return $out;
}

function chats_service_set_permissions(string $token, string $chatId, string $permsJson): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $cq = orm_table("chats");
    $cq->where("id", $chatId);
    $cq->limit(1);
    $cRow = pg_first_row($cq->selectJson());
    if ($cRow["id"] === "" || !chats_is_group_admin($cRow, $me)) {
        return json_error("forbidden", "Только администратор может менять права группы");
    }
    $clean = trim($permsJson);
    if ($clean === "") {
        $clean = "{}";
    }
    $u = orm_table("chats");
    $u->where("id", $chatId);
    $u->update(["permissions_json" => $clean]);
    chats_log_audit($chatId, $me, "update_permissions", "", $clean);
    return json_ok(["chat_id" => $chatId, "permissions_json" => $clean]);
}

function chats_service_mute_member(string $token, string $chatId, string $targetRaw, int $durationSec, string $reason = ""): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $cq = orm_table("chats");
    $cq->where("id", $chatId);
    $cq->limit(1);
    $cRow = pg_first_row($cq->selectJson());
    if ($cRow["id"] === "" || !chats_is_group_admin($cRow, $me)) {
        return json_error("forbidden", "Только администратор может ограничивать участников");
    }
    $target = pg_ident(str_replace("@", "", trim($targetRaw)));
    if ($target === "" || $target === $me || $target === $cRow["created_by"]) {
        return json_error("validation_error", "Нельзя замутить этого участника");
    }
    $mid = "mute_" . $chatId . "_" . $target;
    $d = orm_table("chat_mutes");
    $d->where("id", $mid);
    $d->delete();

    if ($durationSec <= 0) {
        chats_log_audit($chatId, $me, "unmute", $target, "Ограничение снято");
        return json_ok(["chat_id" => $chatId, "username" => $target, "muted_until" => "0"]);
    }
    $now = now_ms();
    $until = $now + ($durationSec * 1000);
    $ins = orm_table("chat_mutes");
    $ins->insert([
        "id" => $mid,
        "chat_id" => $chatId,
        "username" => $target,
        "muted_until" => $until,
        "reason" => sanitize_text($reason),
        "muted_by" => $me,
        "created_at" => $now
    ]);
    chats_log_audit($chatId, $me, "mute", $target, "Мут на " . to_string($durationSec / 60) . " мин.");
    return json_ok(["chat_id" => $chatId, "username" => $target, "muted_until" => to_string($until)]);
}

function chats_service_list_mutes(string $token, string $chatId): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    if (!chats_user_can_access($me, $chatId)) {
        return json_error("forbidden", "Нет доступа");
    }
    $q = orm_table("chat_mutes");
    $q->where("chat_id", $chatId);
    $q->whereGt("muted_until", now_ms());
    $q->orderBy("created_at", "DESC");
    $q->limit(100);
    return $q->selectJson();
}

function chats_service_audit_log(string $token, string $chatId): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $cq = orm_table("chats");
    $cq->where("id", $chatId);
    $cq->limit(1);
    $cRow = pg_first_row($cq->selectJson());
    if ($cRow["id"] === "" || !chats_is_group_admin($cRow, $me)) {
        return json_error("forbidden", "Журнал действий доступен только администраторам");
    }
    $q = orm_table("chat_audit_log");
    $q->where("chat_id", $chatId);
    $q->orderBy("created_at", "DESC");
    $q->limit(80);
    return $q->selectJson();
}

function chats_check_group_restrictions(array $chatRow, string $me, string $text): string {
    if (chats_is_group_admin($chatRow, $me)) {
        return "";
    }
    // Check active mute
    $mq = orm_table("chat_mutes");
    $mq->select("muted_until");
    $mq->where("chat_id", $chatRow["id"]);
    $mq->where("username", $me);
    $mq->limit(1);
    $mRow = pg_first_row($mq->selectJson());
    if ($mRow["muted_until"] !== "" && to_int($mRow["muted_until"]) > now_ms()) {
        $remMin = ((to_int($mRow["muted_until"]) - now_ms()) / 60000) + 1;
        return "Вы временно ограничены в отправке сообщений (осталось ~" . to_string($remMin) . " мин.)";
    }
    // Check granular permissions_json
    $pj = trim($chatRow["permissions_json"]);
    if ($pj === "" || $pj === "{}") {
        return "";
    }
    $perms = json_decode($pj);
    $low = strtolower($text);
    if ($perms["allow_media"] === "false") {
        if (str_contains($low, "[image:") || str_contains($low, "[image_spoiler:") || str_contains($low, "[video:") || str_contains($low, "[video_spoiler:") || str_contains($low, "[album:") || str_contains($low, "[file:") || str_contains($low, "[audio:") || str_contains($low, "[videonote:")) {
            return "Администратор запретил отправку медиа и файлов в этой группе";
        }
    }
    if ($perms["allow_stickers"] === "false") {
        if (str_contains($low, "[sticker") || str_contains($low, "[sticker_webp:")) {
            return "Администратор запретил отправку стикеров и GIF в этой группе";
        }
    }
    if ($perms["allow_links"] === "false") {
        if (str_contains($low, "http://") || str_contains($low, "https://")) {
            return "Администратор запретил отправку ссылок в этой группе";
        }
    }
    return "";
}
