<?php

function privacy_is_blocked(string $blocker, string $blocked): bool {
    if ($blocker === "" || $blocked === "") {
        return false;
    }
    $q = orm_table("blocked_users");
    $q->select("id");
    $q->where("blocker", $blocker);
    $q->where("blocked", $blocked);
    $q->limit(1);
    $row = pg_first_row($q->selectJson());
    return $row["id"] !== "";
}

function privacy_are_contacts(string $a, string $b): bool {
    $q1 = orm_table("friendships");
    $q1->select("id");
    $q1->where("user_name", $a);
    $q1->where("friend_name", $b);
    $q1->where("status", "accepted");
    $q1->limit(1);
    $r1 = pg_first_row($q1->selectJson());
    if ($r1["id"] !== "") {
        return true;
    }
    $q2 = orm_table("friendships");
    $q2->select("id");
    $q2->where("user_name", $b);
    $q2->where("friend_name", $a);
    $q2->where("status", "accepted");
    $q2->limit(1);
    $r2 = pg_first_row($q2->selectJson());
    return $r2["id"] !== "";
}

function privacy_can_see_online(string $viewer, string $target): bool {
    if ($target === "") {
        return false;
    }
    if ($viewer !== "" && $viewer === $target) {
        return true;
    }
    if ($viewer !== "" && privacy_is_blocked($target, $viewer)) {
        return false;
    }
    $uq = orm_table("users");
    $uq->select("privacy_last_seen");
    $uq->where("username", $target);
    $uq->limit(1);
    $u = pg_first_row($uq->selectJson());
    $rule = $u["privacy_last_seen"];
    if ($rule === "nobody") {
        return false;
    }
    if ($rule === "contacts") {
        return ($viewer !== "") && privacy_are_contacts($viewer, $target);
    }
    return true;
}

function privacy_service_filter_online(string $token): string {
    $viewer = ($token !== "") ? auth_get_user($token) : "";
    $raw = ws_online_users();
    if ($raw === "") {
        return "{\"online\":[],\"last_seen\":{}}";
    }

    // Parse "online":[...]
    $onlineOut = "[";
    $firstOn = true;
    $onIdx = strpos($raw, "\"online\":[");
    if ($onIdx >= 0) {
        $start = $onIdx + 10;
        $end = strpos($raw, "]", $start);
        if ($end > $start) {
            $listStr = substr($raw, $start, $end - $start);
            $parts = explode(",", $listStr);
            foreach ($parts as $p) {
                $u = trim(str_replace("\"", "", $p));
                if ($u !== "" && privacy_can_see_online($viewer, $u)) {
                    if (!$firstOn) {
                        $onlineOut .= ",";
                    }
                    $onlineOut .= "\"" . $u . "\"";
                    $firstOn = false;
                }
            }
        }
    }
    $onlineOut .= "]";

    // Parse "last_seen":{...}
    $lsOut = "{";
    $firstLs = true;
    $lsIdx = strpos($raw, "\"last_seen\":{");
    if ($lsIdx >= 0) {
        $start = $lsIdx + 13;
        $end = strpos($raw, "}", $start);
        if ($end > $start) {
            $objStr = substr($raw, $start, $end - $start);
            $pairs = explode(",", $objStr);
            foreach ($pairs as $pair) {
                $col = strpos($pair, ":");
                if ($col > 0) {
                    $u = trim(str_replace("\"", "", substr($pair, 0, $col)));
                    $tsVal = trim(substr($pair, $col + 1));
                    if ($u !== "" && $tsVal !== "" && privacy_can_see_online($viewer, $u)) {
                        if (!$firstLs) {
                            $lsOut .= ",";
                        }
                        $lsOut .= "\"" . $u . "\":" . $tsVal;
                        $firstLs = false;
                    }
                }
            }
        }
    }
    $lsOut .= "}";

    return "{\"online\":" . $onlineOut . ",\"last_seen\":" . $lsOut . "}";
}

function privacy_can_interact(string $sender, string $target, string $kind): string {
    if ($sender === $target || $target === "" || $target === "BotFather") {
        return "";
    }
    if (privacy_is_blocked($target, $sender)) {
        return "Пользователь ограничил взаимодействие с вами";
    }
    $uq = orm_table("users");
    $uq->select("privacy_messages, privacy_calls");
    $uq->where("username", $target);
    $uq->limit(1);
    $u = pg_first_row($uq->selectJson());
    $rule = ($kind === "call") ? $u["privacy_calls"] : $u["privacy_messages"];
    if ($rule === "nobody") {
        return ($kind === "call") ? "Пользователь запретил входящие звонки" : "Пользователь запретил личные сообщения";
    }
    if ($rule === "contacts" && !privacy_are_contacts($sender, $target)) {
        return ($kind === "call") ? "Звонить этому пользователю могут только контакты" : "Писать этому пользователю могут только контакты";
    }
    return "";
}

function privacy_service_get(string $token): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $q = orm_table("users");
    $q->select("privacy_last_seen, privacy_messages, privacy_calls, privacy_avatar, notif_sound, notif_mute_until");
    $q->where("username", $me);
    $q->limit(1);
    $u = pg_first_row($q->selectJson());

    $bq = orm_table("blocked_users");
    $bq->where("blocker", $me);
    $bq->orderBy("created_at", "DESC");
    $bq->limit(100);
    $blockedJson = $bq->selectJson();

    return "{\"settings\":" . json_encode([
        "privacy_last_seen" => ($u["privacy_last_seen"] !== "") ? $u["privacy_last_seen"] : "everyone",
        "privacy_messages" => ($u["privacy_messages"] !== "") ? $u["privacy_messages"] : "everyone",
        "privacy_calls" => ($u["privacy_calls"] !== "") ? $u["privacy_calls"] : "everyone",
        "privacy_avatar" => ($u["privacy_avatar"] !== "") ? $u["privacy_avatar"] : "everyone",
        "notif_sound" => ($u["notif_sound"] === "f" || $u["notif_sound"] === "false") ? "false" : "true",
        "notif_mute_until" => ($u["notif_mute_until"] !== "") ? $u["notif_mute_until"] : "0"
    ]) . ",\"blocked\":" . $blockedJson . "}";
}

function privacy_service_update(
    string $token,
    string $lastSeen,
    string $messages,
    string $calls,
    string $avatar,
    string $notifSound,
    string $muteUntil
): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $ls = ($lastSeen === "contacts" || $lastSeen === "nobody") ? $lastSeen : "everyone";
    $ms = ($messages === "contacts" || $messages === "nobody") ? $messages : "everyone";
    $cs = ($calls === "contacts" || $calls === "nobody") ? $calls : "everyone";
    $av = ($avatar === "contacts" || $avatar === "nobody") ? $avatar : "everyone";
    $snd = ($notifSound === "false" || $notifSound === "0") ? "false" : "true";
    $mu = ($muteUntil !== "") ? to_int($muteUntil) : 0;

    $u = orm_table("users");
    $u->where("username", $me);
    $u->update([
        "privacy_last_seen" => $ls,
        "privacy_messages" => $ms,
        "privacy_calls" => $cs,
        "privacy_avatar" => $av,
        "notif_sound" => $snd,
        "notif_mute_until" => $mu
    ]);
    ws_broadcast("{\"event\":\"presence.refresh\",\"data\":{\"username\":\"" . $me . "\"}}");
    return json_ok([
        "privacy_last_seen" => $ls,
        "privacy_messages" => $ms,
        "privacy_calls" => $cs,
        "privacy_avatar" => $av,
        "notif_sound" => $snd,
        "notif_mute_until" => $mu
    ]);
}

function privacy_service_block(string $token, string $targetRaw): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $target = pg_ident(str_replace("@", "", trim($targetRaw)));
    if ($target === "" || $target === $me) {
        return json_error("validation_error", "Укажите пользователя");
    }
    $bid = "blk_" . $me . "_" . $target;
    $d = orm_table("blocked_users");
    $d->where("id", $bid);
    $d->delete();
    $ins = orm_table("blocked_users");
    $ins->insert([
        "id" => $bid,
        "blocker" => $me,
        "blocked" => $target,
        "created_at" => now_ms()
    ]);
    return json_ok(["blocked" => $target, "status" => "blocked"]);
}

function privacy_service_unblock(string $token, string $targetRaw): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $target = pg_ident(str_replace("@", "", trim($targetRaw)));
    $d = orm_table("blocked_users");
    $d->where("blocker", $me);
    $d->where("blocked", $target);
    $d->delete();
    return json_ok(["unblocked" => $target, "status" => "unblocked"]);
}
