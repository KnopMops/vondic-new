<?php

function bots_push_message_to_chat(string $chatId, string $botUsername, string $text): string {
    $mid = gen_id("msg");
    $ts = now_ms();
    $stored = vproto_encrypt($text, vproto_key());
    $ins = orm_table("messages");
    $ins->insert([
        "id" => $mid,
        "chat_id" => $chatId,
        "author" => $botUsername,
        "text" => $stored,
        "ts" => $ts
    ]);
    cache_del("chat_msgs:" . $chatId);
    $m = new MessageModel($mid, $chatId, $botUsername, $text, $ts);
    $json = $m->toJson();
    ws_broadcast("{\"event\":\"message.new\",\"data\":" . $json . "}");
    return $json;
}

function bots_handle_botfather(string $chatId, string $user, string $text): void {
    $cmd = trim($text);

    if ($cmd === "/start" || $cmd === "/help") {
        $help = "Привет, @" . $user . "! Я BotFather — помогаю создавать ботов Vondic.\n\n"
            . "Команды:\n"
            . "/newbot <username_bot> — создать нового бота\n"
            . "/mybots — список ваших ботов и токенов\n"
            . "/revoke <username_bot> — перевыпустить токен\n"
            . "/deletebot <username_bot> — удалить бота";
        bots_push_message_to_chat($chatId, "BotFather", $help);
        return;
    }

    if (str_starts_with($cmd, "/newbot ")) {
        $botName = str_replace("@", "", trim(str_after($cmd, "/newbot ")));
        if ($botName === "" || strlen($botName) < 3) {
            bots_push_message_to_chat($chatId, "BotFather", "Укажите имя бота, например: /newbot helper_bot");
            return;
        }
        $chk = orm_table("bots");
        $chk->where("username", $botName);
        $chk->limit(1);
        $ex = pg_first_row($chk->selectJson());
        if ($ex["id"] !== "") {
            bots_push_message_to_chat($chatId, "BotFather", "Имя @" . $botName . " уже занято. Выберите другое.");
            return;
        }

        $bid = gen_id("bot");
        $token = "vbot_" . $botName . "_" . hash_str($bid . "_" . now_ms());

        $ins = orm_table("bots");
        $ins->insert([
            "id" => $bid,
            "username" => $botName,
            "display_name" => $botName,
            "owner" => $user,
            "token" => $token,
            "webhook_url" => "",
            "created_at" => now_ms()
        ]);

        // Also create a user profile so the bot is searchable & messageable in /web
        $uins = orm_table("users");
        $uins->insert([
            "id" => $bid,
            "username" => $botName,
            "display_name" => $botName,
            "password_hash" => "bot_locked",
            "bio" => "Vondic Bot (владелец @" . $user . ")",
            "setup_complete" => "true",
            "created_at" => now_ms()
        ]);

        $reply = "Готово! Бот @" . $botName . " создан.\n\n"
            . "Ваш токен для Python / VPHP SDK:\n" . $token . "\n\n"
            . "Найдите @" . $botName . " в поиске и напишите /start!";
        bots_push_message_to_chat($chatId, "BotFather", $reply);
        return;
    }

    if ($cmd === "/mybots") {
        $q = orm_table("bots");
        $q->select("username, token");
        $q->where("owner", $user);
        $raw = $q->selectJson();
        if ($raw === "[]") {
            bots_push_message_to_chat($chatId, "BotFather", "У вас пока нет ботов. Создайте первого командой:\n/newbot my_first_bot");
            return;
        }
        bots_push_message_to_chat($chatId, "BotFather", "Ваши боты:\n" . $raw);
        return;
    }

    if (str_starts_with($cmd, "/revoke ")) {
        $botName = str_replace("@", "", trim(str_after($cmd, "/revoke ")));
        $newTok = "vbot_" . $botName . "_" . hash_str($botName . "_" . now_ms());
        $u = orm_table("bots");
        $u->where("username", $botName);
        $u->where("owner", $user);
        $u->update(["token" => $newTok]);
        bots_push_message_to_chat($chatId, "BotFather", "Новый токен для @" . $botName . ":\n" . $newTok);
        return;
    }

    if (str_starts_with($cmd, "/deletebot ")) {
        $botName = str_replace("@", "", trim(str_after($cmd, "/deletebot ")));
        $d = orm_table("bots");
        $d->where("username", $botName);
        $d->where("owner", $user);
        $d->delete();
        bots_push_message_to_chat($chatId, "BotFather", "Бот @" . $botName . " удалён.");
        return;
    }

    bots_push_message_to_chat($chatId, "BotFather", "Неизвестная команда. Напишите /help для списка команд.");
}

function bots_enqueue_update(string $botUsername, string $kind, string $chatId, string $fromUser, string $payload): void {
    $uid = now_ms();
    $ins = orm_table("bot_updates");
    $ins->insert([
        "update_id" => $uid,
        "bot_username" => $botUsername,
        "kind" => $kind,
        "chat_id" => $chatId,
        "from_user" => $fromUser,
        "payload" => $payload,
        "ts" => $uid
    ]);
}

function bots_find_by_token(string $token): array {
    $q = orm_table("bots");
    $q->where("token", $token);
    $q->limit(1);
    return pg_first_row($q->selectJson());
}

function bots_service_get_me(string $token): string {
    $b = bots_find_by_token($token);
    if ($b["id"] === "") {
        return json_error("unauthorized", "Неверный токен бота");
    }
    return json_ok([
        "id" => $b["id"],
        "username" => $b["username"],
        "display_name" => $b["display_name"],
        "owner" => $b["owner"]
    ]);
}

function bots_service_get_updates(string $token, int $offset): string {
    $b = bots_find_by_token($token);
    if ($b["id"] === "") {
        return json_error("unauthorized", "Неверный токен бота");
    }
    $q = orm_table("bot_updates");
    $q->select("update_id, kind, chat_id, from_user, payload, ts");
    $q->where("bot_username", $b["username"]);
    if ($offset > 0) {
        $q->whereGt("update_id", $offset);
    }
    $q->orderBy("update_id", "ASC");
    $q->limit(50);
    return $q->selectJson();
}

function bots_service_send_message(string $token, string $chatId, string $text): string {
    $b = bots_find_by_token($token);
    if ($b["id"] === "") {
        return json_error("unauthorized", "Неверный токен бота");
    }
    if ($chatId === "" || $text === "") {
        return json_error("validation_error", "Укажите chat_id и text");
    }
    return bots_push_message_to_chat($chatId, $b["username"], $text);
}

function bots_service_user_callback(string $userToken, string $botUsername, string $chatId, string $data): string {
    $me = auth_get_user($userToken);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    bots_enqueue_update($botUsername, "callback_query", $chatId, $me, $data);
    return json_ok(["ok" => "true"]);
}

function bots_service_user_modal_submit(string $userToken, string $botUsername, string $chatId, string $modalData): string {
    $me = auth_get_user($userToken);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    bots_enqueue_update($botUsername, "modal_submit", $chatId, $me, $modalData);
    return json_ok(["ok" => "true"]);
}
