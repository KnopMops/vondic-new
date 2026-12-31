<?php

function bots_json_escape(string $s): string {
    $out = str_replace("\\", "\\\\", $s);
    $out = str_replace("\"", "\\\"", $out);
    $out = str_replace("\r", "", $out);
    $out = str_replace("\n", "\\n", $out);
    return $out;
}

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

// =============================================================================
// Системный бот «Вондик» (@Vondic): входы, 2FA-коды, заявки в приватные каналы
// =============================================================================

function vondic_bot_chat_id(string $username): string {
    $cleanUser = pg_ident(str_replace("@", "", trim($username)));
    if ($cleanUser === "" || $cleanUser === "Vondic") {
        return "";
    }
    $a = $cleanUser;
    $b = "Vondic";
    if ($a > $b) {
        $a = "Vondic";
        $b = $cleanUser;
    }
    $cid = "dm_" . $a . "_" . $b;

    $q = orm_table("chats");
    $q->select("id");
    $q->where("id", $cid);
    $q->limit(1);
    $existing = pg_first_row($q->selectJson());
    if ($existing["id"] === "") {
        $members = "," . $cleanUser . ",Vondic,";
        $ins = orm_table("chats");
        $ins->insert([
            "id" => $cid,
            "title" => "Вондик",
            "description" => "Системные уведомления, коды входа и заявки в каналы",
            "avatar_url" => "/logo.png",
            "pinned" => "true",
            "is_group" => "false",
            "members" => $members,
            "created_by" => "Vondic",
            "created_at" => now_ms()
        ]);
        $chatJson = json_created([
            "id" => $cid,
            "title" => "Вондик",
            "description" => "Системные уведомления, коды входа и заявки в каналы",
            "avatar_url" => "/logo.png",
            "pinned" => "true",
            "is_group" => "false",
            "members" => $members,
            "created_by" => "Vondic"
        ]);
        ws_broadcast("{\"event\":\"chat.new\",\"data\":" . $chatJson . "}");
    }
    return $cid;
}

function vondic_bot_notify(string $username, string $text, string $pushPreview = ""): string {
    $cid = vondic_bot_chat_id($username);
    if ($cid === "") {
        return "";
    }
    $msgJson = bots_push_message_to_chat($cid, "Vondic", $text);
    $preview = ($pushPreview !== "") ? $pushPreview : $text;
    $uiIdx = strpos($preview, "[bot_ui:");
    if ($uiIdx >= 0) {
        $preview = trim(substr($preview, 0, $uiIdx));
    }
    if (strlen($preview) > 140) {
        $preview = substr($preview, 0, 140) . "...";
    }
    push_notify_user($username, "Вондик", $preview, "/web", "vondic-sys-" . $cid);
    return $msgJson;
}

function vondic_bot_handle_incoming(string $chatId, string $user, string $text): void {
    $reply = "Привет, @" . $user . "! Я официальный системный бот Вондик.\n\n"
        . "Сюда автоматически приходят:\n"
        . "• 6-значные коды для входа и 2FA\n"
        . "• уведомления о новых входах в ваш аккаунт\n"
        . "• заявки на вступление в ваши приватные каналы (с кнопками Принять / Отклонить)";
    bots_push_message_to_chat($chatId, "Vondic", $reply);
}

function vondic_bot_handle_callback(string $chatId, string $user, string $data): void {
    if (str_starts_with($data, "chan_req_approve:")) {
        $reqId = trim(str_after($data, "chan_req_approve:"));
        $resText = channels_service_handle_request_decision($user, $reqId, true);
        bots_push_message_to_chat($chatId, "Vondic", $resText);
        return;
    }
    if (str_starts_with($data, "chan_req_reject:")) {
        $reqId = trim(str_after($data, "chan_req_reject:"));
        $resText = channels_service_handle_request_decision($user, $reqId, false);
        bots_push_message_to_chat($chatId, "Vondic", $resText);
        return;
    }
    if (str_starts_with($data, "sec_confirm:")) {
        $sHash = trim(str_after($data, "sec_confirm:"));
        if ($sHash !== "") {
            cache_set("sec_confirmed:" . $user . ":" . $sHash, "1", 2592000);
        }
        bots_push_message_to_chat($chatId, "Vondic", "✅ Вход подтверждён. Сессия отмечена как доверенная.");
        return;
    }
    if (str_starts_with($data, "sec_revoke:")) {
        $sHash = trim(str_after($data, "sec_revoke:"));
        if ($sHash === "") {
            return;
        }
        $sq = orm_table("sessions");
        $sq->select("token, ip");
        $sq->where("username", $user);
        $sq->where("token", $sHash);
        $sq->limit(1);
        $ex = pg_first_row($sq->selectJson());
        if ($ex["token"] === "") {
            bots_push_message_to_chat($chatId, "Vondic", "ℹ️ Эта сессия уже завершена.");
            return;
        }
        $sessionIp = $ex["ip"];
        jwt_revoke_hash($sHash);
        $del = orm_table("sessions");
        $del->where("username", $user);
        $del->where("token", $sHash);
        $del->delete();
        ws_broadcast("{\"event\":\"session.revoked\",\"data\":" . json_ok([
            "username" => $user,
            "session_hash" => $sHash
        ]) . "}");
        bots_push_message_to_chat($chatId, "Vondic", "🔒 Сессия закрыта! Активируем экстренную защиту и блокируем IP " . $sessionIp . " на 15 минут…");
        auth_emergency_lockdown($user, $sessionIp, "Закрытие подозрительной сессии через бота Вондик");
        return;
    }
}

// =============================================================================
// BotFather: /newbot, /mybots, /mod (интерактивное редактирование как в Telegram)
// =============================================================================

function botfather_find_owned_bot(string $user, string $botName): array {
    $clean = pg_ident(str_replace("@", "", trim($botName)));
    $q = orm_table("bots");
    $q->where("username", $clean);
    $q->where("owner", $user);
    $q->limit(1);
    return pg_first_row($q->selectJson());
}

function botfather_send_bot_picker(string $chatId, string $user): void {
    $q = orm_table("bots");
    $q->select("username, display_name");
    $q->where("owner", $user);
    $q->orderBy("created_at", "DESC");
    $q->limit(30);
    $raw = $q->selectJson();
    if ($raw === "[]" || $raw === "") {
        bots_push_message_to_chat(
            $chatId,
            "BotFather",
            "У вас пока нет созданных ботов.\nСоздайте первого командой:\n/newbot my_first_bot"
        );
        return;
    }

    $rowsJson = "";
    $count = 0;
    $pos = 0;
    while (true) {
        $s = strpos($raw, "{", $pos);
        if ($s < 0) {
            break;
        }
        $e = strpos($raw, "}", $s);
        if ($e < 0) {
            break;
        }
        $chunk = substr($raw, $s, $e - $s + 1);
        $uname = json_get_path($chunk, "username");
        $dname = json_get_path($chunk, "display_name");
        if ($uname !== "") {
            $label = ($dname !== "" && $dname !== $uname) ? ($dname . " (@" . $uname . ")") : ("@" . $uname);
            $btn = "[{\"text\":\"🤖 " . bots_json_escape($label) . "\",\"callback_data\":\"bf_select:" . bots_json_escape($uname) . "\",\"style\":\"primary\"}]";
            $rowsJson = ($rowsJson === "") ? $btn : ($rowsJson . "," . $btn);
            $count = $count + 1;
        }
        $pos = $e + 1;
    }

    if ($count === 0) {
        bots_push_message_to_chat($chatId, "BotFather", "У вас пока нет ботов. Создайте командой: /newbot my_bot");
        return;
    }

    $msg = "🛠 Выберите бота для управления и редактирования (" . to_string($count) . "):\n\n"
        . "[bot_ui:{\"inline\":[" . $rowsJson . "]}]";
    bots_push_message_to_chat($chatId, "BotFather", $msg);
}

function botfather_send_bot_card(string $chatId, string $user, string $botName): void {
    $b = botfather_find_owned_bot($user, $botName);
    if ($b["id"] === "") {
        bots_push_message_to_chat($chatId, "BotFather", "Бот @" . $botName . " не найден среди ваших ботов.");
        return;
    }
    $uname = $b["username"];
    $dname = ($b["display_name"] !== "") ? $b["display_name"] : $uname;
    $desc = ($b["description"] !== "") ? $b["description"] : "не задано";
    $av = ($b["avatar_url"] !== "") ? "установлена" : "по умолчанию";
    $cmds = ($b["commands"] !== "") ? $b["commands"] : "не заданы";

    $eu = bots_json_escape($uname);
    $inline = "["
        . "[{\"text\":\"✏️ Имя\",\"callback_data\":\"bf_edit_name:" . $eu . "\",\"style\":\"primary\"},{\"text\":\"📝 Описание\",\"callback_data\":\"bf_edit_desc:" . $eu . "\",\"style\":\"primary\"}],"
        . "[{\"text\":\"🖼 Аватарка\",\"callback_data\":\"bf_edit_avatar:" . $eu . "\",\"style\":\"secondary\"},{\"text\":\"⌨️ Команды\",\"callback_data\":\"bf_edit_cmds:" . $eu . "\",\"style\":\"secondary\"}],"
        . "[{\"text\":\"🔑 Переиздать ключ\",\"callback_data\":\"bf_revoke:" . $eu . "\",\"style\":\"secondary\"},{\"text\":\"🗑 Удалить бота\",\"callback_data\":\"bf_delete_ask:" . $eu . "\",\"style\":\"danger\"}],"
        . "[{\"text\":\"← К списку ботов\",\"callback_data\":\"bf_list\",\"style\":\"secondary\"}]"
        . "]";

    $msg = "🤖 Управление ботом @" . $uname . "\n\n"
        . "Имя: " . $dname . "\n"
        . "Описание: " . $desc . "\n"
        . "Аватарка: " . $av . "\n"
        . "Команды: " . $cmds . "\n"
        . "Токен: " . $b["token"] . "\n\n"
        . "Выберите, что хотите изменить:\n"
        . "[bot_ui:{\"inline\":" . $inline . "}]";
    bots_push_message_to_chat($chatId, "BotFather", $msg);
}

function botfather_apply_edit(string $chatId, string $user, string $action, string $botName, string $rawVal): void {
    $b = botfather_find_owned_bot($user, $botName);
    if ($b["id"] === "") {
        cache_del("bf_state:" . $user);
        bots_push_message_to_chat($chatId, "BotFather", "Бот @" . $botName . " не найден.");
        return;
    }
    $uname = $b["username"];
    $val = trim($rawVal);
    cache_del("bf_state:" . $user);

    if ($action === "edit_name") {
        $safe = sanitize_text($val);
        if ($safe === "") {
            bots_push_message_to_chat($chatId, "BotFather", "Имя не может быть пустым.");
            return;
        }
        $bu = orm_table("bots");
        $bu->where("username", $uname);
        $bu->where("owner", $user);
        $bu->update(["display_name" => $safe]);

        $uu = orm_table("users");
        $uu->where("username", $uname);
        $uu->update(["display_name" => $safe]);

        bots_push_message_to_chat($chatId, "BotFather", "✅ Имя бота @" . $uname . " изменено на «" . $safe . "».");
        botfather_send_bot_card($chatId, $user, $uname);
        return;
    }

    if ($action === "edit_desc") {
        $safe = sanitize_text($val);
        $bu = orm_table("bots");
        $bu->where("username", $uname);
        $bu->where("owner", $user);
        $bu->update(["description" => $safe]);

        $uu = orm_table("users");
        $uu->where("username", $uname);
        $uu->update(["bio" => $safe]);

        bots_push_message_to_chat($chatId, "BotFather", "✅ Описание бота @" . $uname . " обновлено.");
        botfather_send_bot_card($chatId, $user, $uname);
        return;
    }

    if ($action === "edit_avatar") {
        $avatar = $val;
        // Support sending an image directly via attachment in chat: [img:/media/...]
        if (str_contains($avatar, "[img:")) {
            $after = str_after($avatar, "[img:");
            $endBr = strpos($after, "]");
            if ($endBr > 0) {
                $avatar = trim(substr($after, 0, $endBr));
            }
        }
        if ($avatar === "-" || strtolower($avatar) === "clear" || strtolower($avatar) === "удалить") {
            $avatar = "";
        } else {
            $avatar = safe_url($avatar);
        }

        $bu = orm_table("bots");
        $bu->where("username", $uname);
        $bu->where("owner", $user);
        $bu->update(["avatar_url" => $avatar]);

        $uu = orm_table("users");
        $uu->where("username", $uname);
        $uu->update(["avatar_url" => $avatar]);

        $msg = ($avatar === "") ? ("✅ Аватарка бота @" . $uname . " сброшена.") : ("✅ Новая аватарка для @" . $uname . " установлена!");
        bots_push_message_to_chat($chatId, "BotFather", $msg);
        botfather_send_bot_card($chatId, $user, $uname);
        return;
    }

    if ($action === "edit_cmds") {
        $safe = sanitize_text($val);
        $bu = orm_table("bots");
        $bu->where("username", $uname);
        $bu->where("owner", $user);
        $bu->update(["commands" => $safe]);

        bots_push_message_to_chat($chatId, "BotFather", "✅ Команды бота @" . $uname . " обновлены.");
        botfather_send_bot_card($chatId, $user, $uname);
        return;
    }
}

function botfather_handle_callback(string $chatId, string $user, string $data): void {
    if ($data === "bf_list") {
        cache_del("bf_state:" . $user);
        botfather_send_bot_picker($chatId, $user);
        return;
    }
    if (str_starts_with($data, "bf_select:")) {
        cache_del("bf_state:" . $user);
        $botName = trim(str_after($data, "bf_select:"));
        botfather_send_bot_card($chatId, $user, $botName);
        return;
    }
    if (str_starts_with($data, "bf_edit_name:")) {
        $botName = trim(str_after($data, "bf_edit_name:"));
        $b = botfather_find_owned_bot($user, $botName);
        if ($b["id"] === "") { return; }
        cache_set("bf_state:" . $user, "edit_name|" . $b["username"], 600);
        $eu = bots_json_escape($b["username"]);
        $msg = "✏️ Отправьте новое имя для @" . $b["username"] . " прямо в чат (или /cancel), либо нажмите кнопку ниже:\n"
            . "[bot_ui:{\"modal\":{\"id\":\"bf_edit_name:" . $eu . "\",\"title\":\"Изменить имя @" . $eu . "\",\"submit_text\":\"Сохранить\",\"fields\":[{\"name\":\"value\",\"label\":\"Новое отображаемое имя\",\"placeholder\":\"Например: Помощник Vondic\"}]}}]";
        bots_push_message_to_chat($chatId, "BotFather", $msg);
        return;
    }
    if (str_starts_with($data, "bf_edit_desc:")) {
        $botName = trim(str_after($data, "bf_edit_desc:"));
        $b = botfather_find_owned_bot($user, $botName);
        if ($b["id"] === "") { return; }
        cache_set("bf_state:" . $user, "edit_desc|" . $b["username"], 600);
        $eu = bots_json_escape($b["username"]);
        $msg = "📝 Отправьте новое описание для @" . $b["username"] . " в чат (или /cancel), либо заполните форму:\n"
            . "[bot_ui:{\"modal\":{\"id\":\"bf_edit_desc:" . $eu . "\",\"title\":\"Описание @" . $eu . "\",\"submit_text\":\"Сохранить\",\"fields\":[{\"name\":\"value\",\"label\":\"Описание бота\",\"placeholder\":\"Что умеет этот бот...\"}]}}]";
        bots_push_message_to_chat($chatId, "BotFather", $msg);
        return;
    }
    if (str_starts_with($data, "bf_edit_avatar:")) {
        $botName = trim(str_after($data, "bf_edit_avatar:"));
        $b = botfather_find_owned_bot($user, $botName);
        if ($b["id"] === "") { return; }
        cache_set("bf_state:" . $user, "edit_avatar|" . $b["username"], 600);
        $eu = bots_json_escape($b["username"]);
        $msg = "🖼 Отправьте новое фото для @" . $b["username"] . " через скрепку (📎) или вставьте URL (напишите «-» чтобы сбросить):\n"
            . "[bot_ui:{\"modal\":{\"id\":\"bf_edit_avatar:" . $eu . "\",\"title\":\"Аватарка @" . $eu . "\",\"submit_text\":\"Установить\",\"fields\":[{\"name\":\"value\",\"label\":\"URL аватарки (или - для сброса)\",\"placeholder\":\"https://... или /media/...\"}]}}]";
        bots_push_message_to_chat($chatId, "BotFather", $msg);
        return;
    }
    if (str_starts_with($data, "bf_edit_cmds:")) {
        $botName = trim(str_after($data, "bf_edit_cmds:"));
        $b = botfather_find_owned_bot($user, $botName);
        if ($b["id"] === "") { return; }
        cache_set("bf_state:" . $user, "edit_cmds|" . $b["username"], 600);
        $eu = bots_json_escape($b["username"]);
        $msg = "⌨️ Отправьте список команд для @" . $b["username"] . " (например: /start - Запуск, /help - Помощь):\n"
            . "[bot_ui:{\"modal\":{\"id\":\"bf_edit_cmds:" . $eu . "\",\"title\":\"Команды @" . $eu . "\",\"submit_text\":\"Сохранить\",\"fields\":[{\"name\":\"value\",\"label\":\"Команды бота\",\"placeholder\":\"/start - Старт, /help - Справка\"}]}}]";
        bots_push_message_to_chat($chatId, "BotFather", $msg);
        return;
    }
    if (str_starts_with($data, "bf_revoke:")) {
        $botName = trim(str_after($data, "bf_revoke:"));
        $b = botfather_find_owned_bot($user, $botName);
        if ($b["id"] === "") { return; }
        $uname = $b["username"];
        $newTok = "vbot_" . $uname . "_" . hash_str($uname . "_" . now_ms());
        $u = orm_table("bots");
        $u->where("username", $uname);
        $u->where("owner", $user);
        $u->update(["token" => $newTok]);
        bots_push_message_to_chat($chatId, "BotFather", "🔑 Ключ для @" . $uname . " переиздан!\n\nНовый токен:\n" . $newTok);
        botfather_send_bot_card($chatId, $user, $uname);
        return;
    }
    if (str_starts_with($data, "bf_delete_ask:")) {
        $botName = trim(str_after($data, "bf_delete_ask:"));
        $b = botfather_find_owned_bot($user, $botName);
        if ($b["id"] === "") { return; }
        $eu = bots_json_escape($b["username"]);
        $msg = "⚠️ Вы уверены, что хотите удалить бота @" . $b["username"] . "? Это действие необратимо.\n\n"
            . "[bot_ui:{\"inline\":[[{\"text\":\"Да, удалить\",\"callback_data\":\"bf_delete_confirm:" . $eu . "\",\"style\":\"danger\"},{\"text\":\"Отмена\",\"callback_data\":\"bf_select:" . $eu . "\",\"style\":\"secondary\"}]]}]";
        bots_push_message_to_chat($chatId, "BotFather", $msg);
        return;
    }
    if (str_starts_with($data, "bf_delete_confirm:")) {
        $botName = trim(str_after($data, "bf_delete_confirm:"));
        $b = botfather_find_owned_bot($user, $botName);
        if ($b["id"] === "") { return; }
        $uname = $b["username"];
        $d = orm_table("bots");
        $d->where("username", $uname);
        $d->where("owner", $user);
        $d->delete();

        $du = orm_table("users");
        $du->where("username", $uname);
        $du->where("password_hash", "bot_locked");
        $du->delete();

        admin_wipe_dm_chats_for_account($uname, "Бот удалён владельцем");
        cache_set("user_banned:" . $uname, "1", 86400 * 365);
        cache_del("bf_state:" . $user);
        bots_push_message_to_chat($chatId, "BotFather", "🗑 Бот @" . $uname . " удалён.");
        botfather_send_bot_picker($chatId, $user);
        return;
    }
}

function botfather_handle_modal_submit(string $chatId, string $user, string $modalData): void {
    $modalId = json_get_path($modalData, "_modal_id");
    if ($modalId === "") {
        $modalId = json_get_path($modalData, "modal_id");
    }
    $val = json_get_path($modalData, "value");
    if ($val === "") {
        $val = json_get_path($modalData, "values.value");
    }
    if (str_starts_with($modalId, "bf_edit_name:")) {
        botfather_apply_edit($chatId, $user, "edit_name", trim(str_after($modalId, "bf_edit_name:")), $val);
        return;
    }
    if (str_starts_with($modalId, "bf_edit_desc:")) {
        botfather_apply_edit($chatId, $user, "edit_desc", trim(str_after($modalId, "bf_edit_desc:")), $val);
        return;
    }
    if (str_starts_with($modalId, "bf_edit_avatar:")) {
        botfather_apply_edit($chatId, $user, "edit_avatar", trim(str_after($modalId, "bf_edit_avatar:")), $val);
        return;
    }
    if (str_starts_with($modalId, "bf_edit_cmds:")) {
        botfather_apply_edit($chatId, $user, "edit_cmds", trim(str_after($modalId, "bf_edit_cmds:")), $val);
        return;
    }
}

function bots_handle_botfather(string $chatId, string $user, string $text): void {
    $cmd = trim($text);

    if ($cmd === "/cancel") {
        cache_del("bf_state:" . $user);
        bots_push_message_to_chat($chatId, "BotFather", "Редактирование отменено.");
        return;
    }

    // Active interactive edit state (e.g. user clicked "Edit Description" and replied in chat)
    $state = cache_get("bf_state:" . $user);
    if ($state !== "" && !str_starts_with($cmd, "/")) {
        $sep = strpos($state, "|");
        if ($sep > 0) {
            $action = substr($state, 0, $sep);
            $targetBot = substr($state, $sep + 1);
            botfather_apply_edit($chatId, $user, $action, $targetBot, $cmd);
            return;
        }
    }

    if ($cmd === "/start" || $cmd === "/help") {
        $help = "Привет, @" . $user . "! Я BotFather — помогаю создавать и настраивать ботов Vondic.\n\n"
            . "Команды:\n"
            . "/newbot <username_bot> — создать нового бота\n"
            . "/mod — управление и редактирование ботов (имя, описание, аватарка, команды, ключ)\n"
            . "/mybots — список ваших ботов\n"
            . "/revoke <username_bot> — перевыпустить токен\n"
            . "/deletebot <username_bot> — удалить бота";
        bots_push_message_to_chat($chatId, "BotFather", $help);
        return;
    }

    if ($cmd === "/mod" || $cmd === "/mybots") {
        cache_del("bf_state:" . $user);
        botfather_send_bot_picker($chatId, $user);
        return;
    }

    if (str_starts_with($cmd, "/newbot ")) {
        $botName = pg_ident(str_replace("@", "", trim(str_after($cmd, "/newbot "))));
        if ($botName === "" || strlen($botName) < 3) {
            bots_push_message_to_chat($chatId, "BotFather", "Укажите имя бота (латиница/цифры/_), например: /newbot helper_bot");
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
        $uchk = orm_table("users");
        $uchk->where("username", $botName);
        $uchk->limit(1);
        $uex = pg_first_row($uchk->selectJson());
        if ($uex["id"] !== "") {
            bots_push_message_to_chat($chatId, "BotFather", "Имя @" . $botName . " уже занято. Выберите другое.");
            return;
        }

        $bid = gen_id("bot");
        $token = "vbot_" . $botName . "_" . hash_str($bid . "_" . now_ms());
        $defaultDesc = "Vondic Bot (владелец @" . $user . ")";

        $ins = orm_table("bots");
        $ins->insert([
            "id" => $bid,
            "username" => $botName,
            "display_name" => $botName,
            "description" => $defaultDesc,
            "avatar_url" => "",
            "commands" => "",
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
            "bio" => $defaultDesc,
            "avatar_url" => "",
            "setup_complete" => "true",
            "created_at" => now_ms()
        ]);

        $reply = "Готово! Бот @" . $botName . " создан.\n\n"
            . "Ваш токен для Python / VPHP SDK:\n" . $token . "\n\n"
            . "Напишите /mod чтобы настроить имя, описание, аватарку или команды бота!";
        bots_push_message_to_chat($chatId, "BotFather", $reply);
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
        $du = orm_table("users");
        $du->where("username", $botName);
        $du->where("password_hash", "bot_locked");
        $du->delete();
        admin_wipe_dm_chats_for_account($botName, "Бот удалён владельцем");
        cache_set("user_banned:" . $botName, "1", 86400 * 365);
        bots_push_message_to_chat($chatId, "BotFather", "Бот @" . $botName . " удалён.");
        return;
    }

    bots_push_message_to_chat($chatId, "BotFather", "Неизвестная команда. Напишите /mod для настройки ботов или /help для списка команд.");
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

    // Webhook delivery with HMAC-like SHA-256 signature if configured
    $bq = orm_table("bots");
    $bq->select("webhook_url, webhook_secret");
    $bq->where("username", $botUsername);
    $bq->limit(1);
    $bRow = pg_first_row($bq->selectJson());
    $whUrl = trim($bRow["webhook_url"]);
    if ($whUrl !== "" && (str_starts_with($whUrl, "https://") || str_starts_with($whUrl, "http://"))) {
        $sec = $bRow["webhook_secret"];
        $rawObj = json_encode([
            "update_id" => to_string($uid),
            "bot_username" => $botUsername,
            "kind" => $kind,
            "chat_id" => $chatId,
            "from_user" => $fromUser,
            "payload" => $payload,
            "ts" => to_string($uid)
        ]);
        $sig = sha256_hex($rawObj . ":" . $sec);
        $envelope = "{\"update\":" . $rawObj . ",\"signature\":\"" . $sig . "\"}";
        kafka_publish("vondic.bot.webhooks", $botUsername, $envelope);
        http_post_json_async($whUrl, $envelope);
    }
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
        "description" => $b["description"],
        "avatar_url" => $b["avatar_url"],
        "owner" => $b["owner"],
        "webhook_url" => $b["webhook_url"],
        "allow_groups" => $b["allow_groups"],
        "allow_inline" => $b["allow_inline"]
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

function bots_service_edit_message(string $token, string $chatId, string $messageId, string $newText): string {
    $b = bots_find_by_token($token);
    if ($b["id"] === "") {
        return json_error("unauthorized", "Неверный токен бота");
    }
    if ($chatId === "" || $messageId === "" || $newText === "") {
        return json_error("validation_error", "Укажите chat_id, message_id и text");
    }
    $mq = orm_table("messages");
    $mq->select("id, author, chat_id");
    $mq->where("id", $messageId);
    $mq->where("chat_id", $chatId);
    $mq->limit(1);
    $row = pg_first_row($mq->selectJson());
    if ($row["id"] === "") {
        return json_error("not_found", "Сообщение не найдено");
    }
    if ($row["author"] !== $b["username"]) {
        return json_error("forbidden", "Бот может редактировать только свои сообщения");
    }
    $stored = vproto_encrypt($newText, vproto_key());
    $u = orm_table("messages");
    $u->where("id", $messageId);
    $u->update(["text" => $stored]);
    cache_del("chat_msgs:" . $chatId);
    $out = json_ok([
        "id" => $messageId,
        "chat_id" => $chatId,
        "author" => $b["username"],
        "text" => $newText,
        "edited" => "true"
    ]);
    ws_broadcast("{\"event\":\"message.edited\",\"data\":" . $out . "}");
    return $out;
}

function bots_service_delete_message(string $token, string $chatId, string $messageId): string {
    $b = bots_find_by_token($token);
    if ($b["id"] === "") {
        return json_error("unauthorized", "Неверный токен бота");
    }
    if ($chatId === "" || $messageId === "") {
        return json_error("validation_error", "Укажите chat_id и message_id");
    }
    $mq = orm_table("messages");
    $mq->select("id, author, chat_id");
    $mq->where("id", $messageId);
    $mq->where("chat_id", $chatId);
    $mq->limit(1);
    $row = pg_first_row($mq->selectJson());
    if ($row["id"] === "") {
        return json_error("not_found", "Сообщение не найдено");
    }
    $canDel = ($row["author"] === $b["username"]);
    if (!$canDel) {
        $cq = orm_table("chats");
        $cq->select("admins");
        $cq->where("id", $chatId);
        $cq->limit(1);
        $cRow = pg_first_row($cq->selectJson());
        if (str_contains("," . $cRow["admins"] . ",", "," . $b["username"] . ",")) {
            $canDel = true;
        }
    }
    if (!$canDel) {
        return json_error("forbidden", "Нет прав на удаление чужого сообщения");
    }
    $d = orm_table("messages");
    $d->where("id", $messageId);
    $d->delete();
    cache_del("chat_msgs:" . $chatId);
    $out = json_ok(["id" => $messageId, "chat_id" => $chatId, "deleted" => "true"]);
    ws_broadcast("{\"event\":\"message.deleted\",\"data\":" . $out . "}");
    return $out;
}

function bots_service_answer_callback(string $token, string $chatId, string $targetUser, string $text, string $showAlert = "false"): string {
    $b = bots_find_by_token($token);
    if ($b["id"] === "") {
        return json_error("unauthorized", "Неверный токен бота");
    }
    $out = json_ok([
        "bot_username" => $b["username"],
        "chat_id" => $chatId,
        "to_user" => $targetUser,
        "text" => sanitize_text($text),
        "show_alert" => ($showAlert === "true" || $showAlert === "1") ? "true" : "false",
        "ts" => to_string(now_ms())
    ]);
    ws_broadcast("{\"event\":\"bot.toast\",\"data\":" . $out . "}");
    return $out;
}

function bots_service_set_webhook(string $token, string $url, string $secret = ""): string {
    $b = bots_find_by_token($token);
    if ($b["id"] === "") {
        return json_error("unauthorized", "Неверный токен бота");
    }
    $cleanUrl = trim($url);
    if ($cleanUrl !== "" && !str_starts_with($cleanUrl, "https://") && !str_starts_with($cleanUrl, "http://")) {
        return json_error("validation_error", "URL вебхука должен начинаться с https:// или http://");
    }
    $sec = trim($secret);
    if ($cleanUrl !== "" && $sec === "") {
        $sec = "whsec_" . substr(sha256_hex($b["id"] . ":" . to_string(now_ms())), 0, 28);
    }
    $u = orm_table("bots");
    $u->where("id", $b["id"]);
    $u->update([
        "webhook_url" => $cleanUrl,
        "webhook_secret" => ($cleanUrl === "") ? "" : $sec
    ]);
    return json_ok([
        "ok" => "true",
        "webhook_url" => $cleanUrl,
        "webhook_secret" => ($cleanUrl === "") ? "" : $sec
    ]);
}

function bots_service_get_webhook_info(string $token): string {
    $b = bots_find_by_token($token);
    if ($b["id"] === "") {
        return json_error("unauthorized", "Неверный токен бота");
    }
    return json_ok([
        "username" => $b["username"],
        "webhook_url" => $b["webhook_url"],
        "has_secret" => ($b["webhook_secret"] !== "") ? "true" : "false"
    ]);
}

function bots_service_send_media(string $token, string $chatId, string $kind, string $url, string $caption = "", string $extra = ""): string {
    $b = bots_find_by_token($token);
    if ($b["id"] === "") {
        return json_error("unauthorized", "Неверный токен бота");
    }
    $cleanUrl = safe_url($url);
    if ($chatId === "" || $cleanUrl === "") {
        return json_error("validation_error", "Укажите chat_id и корректный URL медиа");
    }
    $tag = "";
    if ($kind === "photo") {
        $tag = "[img:" . $cleanUrl . "]";
    } elseif ($kind === "voice") {
        $dur = ($extra !== "") ? $extra : "0:05";
        $tag = "[voice:" . $cleanUrl . "|" . sanitize_text($dur) . "]";
    } else {
        $fname = ($extra !== "") ? sanitize_text($extra) : "document";
        $tag = "[file:" . $cleanUrl . "|" . $fname . "]";
    }
    $full = ($caption !== "") ? ($tag . "\n" . $caption) : $tag;
    return bots_push_message_to_chat($chatId, $b["username"], $full);
}

function bots_service_send_poll(string $token, string $chatId, string $question, string $optionsJson, string $isQuiz = "false", string $correctIdx = "-1"): string {
    $b = bots_find_by_token($token);
    if ($b["id"] === "") {
        return json_error("unauthorized", "Неверный токен бота");
    }
    if ($chatId === "" || trim($question) === "" || trim($optionsJson) === "") {
        return json_error("validation_error", "Укажите chat_id, question и options_json");
    }
    $pid = gen_id("poll");
    $now = now_ms();
    $quiz = ($isQuiz === "true" || $isQuiz === "1") ? "true" : "false";
    $ins = orm_table("polls");
    $ins->insert([
        "id" => $pid,
        "target_id" => $chatId,
        "target_type" => "chat",
        "question" => sanitize_text($question),
        "options_json" => $optionsJson,
        "is_quiz" => $quiz,
        "correct_idx" => to_string(to_int($correctIdx)),
        "created_by" => $b["username"],
        "created_at" => $now
    ]);
    $out = json_created([
        "id" => $pid,
        "target_id" => $chatId,
        "question" => sanitize_text($question),
        "options_json" => $optionsJson,
        "is_quiz" => $quiz,
        "created_by" => $b["username"],
        "created_at" => $now
    ]);
    ws_broadcast("{\"event\":\"poll.created\",\"data\":" . $out . "}");
    bots_push_message_to_chat($chatId, $b["username"], "📊 Опрос: " . sanitize_text($question));
    return $out;
}

function bots_service_send_channel_post(string $token, string $slugRaw, string $text): string {
    $b = bots_find_by_token($token);
    if ($b["id"] === "") {
        return json_error("unauthorized", "Неверный токен бота");
    }
    $slug = pg_ident($slugRaw);
    if ($slug === "" || trim($text) === "") {
        return json_error("validation_error", "Укажите channel_slug и text");
    }
    $cq = orm_table("channels");
    $cq->select("slug, title, owner");
    $cq->where("slug", $slug);
    $cq->limit(1);
    $ch = pg_first_row($cq->selectJson());
    if ($ch["slug"] === "") {
        return json_error("not_found", "Канал не найден");
    }
    $subQ = orm_table("channel_subscriptions");
    $subQ->select("id");
    $subQ->where("id", "sub_" . $slug . "_" . $b["username"]);
    $subQ->limit(1);
    $botSub = pg_first_row($subQ->selectJson());
    if ($ch["owner"] !== $b["owner"] && $botSub["id"] === "") {
        return json_error("forbidden", "Бот не добавлен в этот канал");
    }
    $pid = gen_id("post");
    $now = now_ms();
    $ins = orm_table("channel_posts");
    $ins->insert([
        "id" => $pid,
        "channel_slug" => $slug,
        "author" => $b["username"],
        "text" => $text,
        "views" => "1",
        "scheduled_at" => "0",
        "created_at" => $now
    ]);
    $out = json_created([
        "id" => $pid,
        "channel_slug" => $slug,
        "channel_title" => $ch["title"],
        "author" => $b["username"],
        "text" => $text,
        "views" => "1",
        "created_at" => $now
    ]);
    ws_broadcast("{\"event\":\"channel.post\",\"data\":" . $out . "}");
    return $out;
}

function bots_service_inline_query(string $userToken, string $botUsernameRaw, string $chatId, string $queryText): string {
    $me = auth_get_user($userToken);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $botUser = pg_ident(str_replace("@", "", trim($botUsernameRaw)));
    $bq = orm_table("bots");
    $bq->select("id, username, allow_inline");
    $bq->where("username", $botUser);
    $bq->limit(1);
    $b = pg_first_row($bq->selectJson());
    if ($b["id"] === "") {
        return json_error("not_found", "Бот @" . $botUser . " не найден");
    }
    if ($b["allow_inline"] === "f" || $b["allow_inline"] === "false") {
        return json_error("forbidden", "У бота @" . $botUser . " отключён inline-режим");
    }
    $qid = gen_id("iq");
    $payload = json_encode(["query_id" => $qid, "query" => $queryText]);
    bots_enqueue_update($botUser, "inline_query", $chatId, $me, $payload);
    return json_ok(["query_id" => $qid, "bot_username" => $botUser, "status" => "queued"]);
}

function bots_service_answer_inline_query(string $token, string $queryId, string $resultsJson): string {
    $b = bots_find_by_token($token);
    if ($b["id"] === "") {
        return json_error("unauthorized", "Неверный токен бота");
    }
    if ($queryId === "" || trim($resultsJson) === "") {
        return json_error("validation_error", "Укажите query_id и results_json");
    }
    $ins = orm_table("bot_inline_results");
    $ins->insert([
        "query_id" => $queryId,
        "bot_username" => $b["username"],
        "results_json" => $resultsJson,
        "created_at" => now_ms()
    ]);
    cache_set("inline_res:" . $queryId, $resultsJson, 120);
    ws_broadcast("{\"event\":\"bot.inline_results\",\"data\":{\"query_id\":\"" . bots_json_escape($queryId) . "\",\"bot_username\":\"" . bots_json_escape($b["username"]) . "\",\"results\":" . $resultsJson . "}}");
    return json_ok(["ok" => "true", "query_id" => $queryId]);
}

function bots_service_get_inline_results(string $userToken, string $queryId): string {
    $me = auth_get_user($userToken);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $cached = cache_get("inline_res:" . $queryId);
    if ($cached !== "") {
        return "{\"query_id\":\"" . bots_json_escape($queryId) . "\",\"ready\":true,\"results\":" . $cached . "}";
    }
    $q = orm_table("bot_inline_results");
    $q->select("results_json");
    $q->where("query_id", $queryId);
    $q->limit(1);
    $row = pg_first_row($q->selectJson());
    if ($row["results_json"] !== "") {
        return "{\"query_id\":\"" . bots_json_escape($queryId) . "\",\"ready\":true,\"results\":" . $row["results_json"] . "}";
    }
    return "{\"query_id\":\"" . bots_json_escape($queryId) . "\",\"ready\":false,\"results\":[]}";
}

function bots_service_add_to_chat(string $userToken, string $chatId, string $botUsernameRaw, string $asAdmin = "false"): string {
    $me = auth_get_user($userToken);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $botUser = pg_ident(str_replace("@", "", trim($botUsernameRaw)));
    $bq = orm_table("bots");
    $bq->select("id, username, allow_groups");
    $bq->where("username", $botUser);
    $bq->limit(1);
    $b = pg_first_row($bq->selectJson());
    if ($b["id"] === "") {
        return json_error("not_found", "Бот @" . $botUser . " не найден");
    }
    if ($b["allow_groups"] === "f" || $b["allow_groups"] === "false") {
        return json_error("forbidden", "Бота @" . $botUser . " нельзя добавлять в группы");
    }
    $cq = orm_table("chats");
    $cq->select("id, members, admins, created_by, is_group");
    $cq->where("id", $chatId);
    $cq->limit(1);
    $c = pg_first_row($cq->selectJson());
    if ($c["id"] === "" || ($c["is_group"] !== "t" && $c["is_group"] !== "true")) {
        return json_error("not_found", "Групповой чат не найден");
    }
    $isAdm = ($c["created_by"] === $me) || str_contains("," . $c["admins"] . ",", "," . $me . ",");
    if (!$isAdm) {
        return json_error("forbidden", "Только администратор может добавлять ботов в группу");
    }
    $members = $c["members"];
    if (!str_contains($members, "," . $botUser . ",")) {
        $members = $members . $botUser . ",";
    }
    $admins = $c["admins"];
    if (($asAdmin === "true" || $asAdmin === "1") && !str_contains("," . $admins . ",", "," . $botUser . ",")) {
        $admins = ($admins === "") ? $botUser : ($admins . "," . $botUser);
    }
    $u = orm_table("chats");
    $u->where("id", $chatId);
    $u->update(["members" => $members, "admins" => $admins]);
    bots_enqueue_update($botUser, "my_chat_member", $chatId, $me, "added");
    return json_ok(["chat_id" => $chatId, "bot_username" => $botUser, "added" => "true", "admins" => $admins]);
}

function bots_service_add_to_channel(string $userToken, string $slugRaw, string $botUsernameRaw): string {
    $me = auth_get_user($userToken);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $slug = pg_ident($slugRaw);
    $botUser = pg_ident(str_replace("@", "", trim($botUsernameRaw)));
    $cq = orm_table("channels");
    $cq->select("slug, owner");
    $cq->where("slug", $slug);
    $cq->limit(1);
    $ch = pg_first_row($cq->selectJson());
    if ($ch["slug"] === "" || $ch["owner"] !== $me) {
        return json_error("forbidden", "Только владелец канала может добавить бота");
    }
    $bq = orm_table("bots");
    $bq->select("id");
    $bq->where("username", $botUser);
    $bq->limit(1);
    $b = pg_first_row($bq->selectJson());
    if ($b["id"] === "") {
        return json_error("not_found", "Бот не найден");
    }
    $subId = "sub_" . $slug . "_" . $botUser;
    $ins = orm_table("channel_subscriptions");
    $ins->insert([
        "id" => $subId,
        "channel_slug" => $slug,
        "username" => $botUser,
        "created_at" => now_ms()
    ]);
    return json_ok(["channel_slug" => $slug, "bot_username" => $botUser, "added" => "true"]);
}

function bots_service_kick_member(string $token, string $chatId, string $targetUserRaw): string {
    $b = bots_find_by_token($token);
    if ($b["id"] === "") {
        return json_error("unauthorized", "Неверный токен бота");
    }
    $target = pg_ident(str_replace("@", "", trim($targetUserRaw)));
    $cq = orm_table("chats");
    $cq->select("id, members, admins, banned");
    $cq->where("id", $chatId);
    $cq->limit(1);
    $c = pg_first_row($cq->selectJson());
    if ($c["id"] === "") {
        return json_error("not_found", "Чат не найден");
    }
    if (!str_contains("," . $c["admins"] . ",", "," . $b["username"] . ",")) {
        return json_error("forbidden", "Бот должен быть администратором чата");
    }
    $nextMembers = str_replace("," . $target . ",", ",", $c["members"]);
    $banned = $c["banned"];
    if (!str_contains("," . $banned . ",", "," . $target . ",")) {
        $banned = ($banned === "") ? $target : ($banned . "," . $target);
    }
    $u = orm_table("chats");
    $u->where("id", $chatId);
    $u->update(["members" => $nextMembers, "banned" => $banned]);
    return json_ok(["chat_id" => $chatId, "kicked" => $target, "ok" => "true"]);
}

function bots_dispatch_group_message(string $chatId, string $membersCsv, string $fromUser, string $text): void {
    $parts = explode(",", $membersCsv);
    foreach ($parts as $rawU) {
        $u = trim($rawU);
        if ($u === "" || $u === $fromUser || $u === "Vondic" || $u === "BotFather") {
            continue;
        }
        $bq = orm_table("bots");
        $bq->select("id, allow_groups");
        $bq->where("username", $u);
        $bq->limit(1);
        $b = pg_first_row($bq->selectJson());
        if ($b["id"] !== "" && $b["allow_groups"] !== "f" && $b["allow_groups"] !== "false") {
            bots_enqueue_update($u, "message", $chatId, $fromUser, $text);
        }
    }
}

function bots_service_user_callback(string $userToken, string $botUsername, string $chatId, string $data): string {
    $me = auth_get_user($userToken);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    if ($botUsername === "Vondic") {
        vondic_bot_handle_callback($chatId, $me, $data);
        return json_ok(["ok" => "true"]);
    }
    if ($botUsername === "BotFather") {
        botfather_handle_callback($chatId, $me, $data);
        return json_ok(["ok" => "true"]);
    }
    bots_enqueue_update($botUsername, "callback_query", $chatId, $me, $data);
    return json_ok(["ok" => "true"]);
}

function bots_service_user_modal_submit(string $userToken, string $botUsername, string $chatId, string $modalData): string {
    $me = auth_get_user($userToken);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    if ($botUsername === "BotFather") {
        botfather_handle_modal_submit($chatId, $me, $modalData);
        return json_ok(["ok" => "true"]);
    }
    bots_enqueue_update($botUsername, "modal_submit", $chatId, $me, $modalData);
    return json_ok(["ok" => "true"]);
}
