<?php

function support_add_message(string $ticketId, string $sender, string $senderRole, string $text): string {
    $mid = gen_id("smsg");
    $now = now_ms();
    $ins = orm_table("support_messages");
    $ins->insert([
        "id" => $mid,
        "ticket_id" => $ticketId,
        "sender" => $sender,
        "sender_role" => $senderRole,
        "text" => $text,
        "created_at" => $now
    ]);
    $tu = orm_table("support_tickets");
    $tu->where("id", $ticketId);
    $tu->update(["updated_at" => $now]);

    $out = json_created([
        "id" => $mid,
        "ticket_id" => $ticketId,
        "sender" => $sender,
        "sender_role" => $senderRole,
        "text" => $text,
        "created_at" => $now
    ]);
    ws_broadcast("{\"event\":\"support.message_new\",\"data\":" . $out . "}");
    return $out;
}

function support_can_access_ticket(array $ticket, string $me, string $guestKey): bool {
    if ($ticket["id"] === "") {
        return false;
    }
    if ($me !== "" && auth_is_admin($me)) {
        return true;
    }
    if ($me !== "" && $ticket["username"] !== "" && strtolower($ticket["username"]) === strtolower($me)) {
        return true;
    }
    if ($guestKey !== "" && $ticket["guest_key"] !== "" && $ticket["guest_key"] === $guestKey) {
        return true;
    }
    return false;
}

function support_broadcast_ticket(string $ticketId, string $eventName = "support.ticket_updated"): string {
    $tq = orm_table("support_tickets");
    $tq->where("id", $ticketId);
    $tq->limit(1);
    $raw = $tq->selectJson();
    $row = pg_first_row($raw);
    if ($row["id"] === "") {
        return "{}";
    }
    $out = json_ok([
        "id" => $row["id"],
        "username" => $row["username"],
        "guest_key" => $row["guest_key"],
        "category" => $row["category"],
        "status" => $row["status"],
        "bot_step" => $row["bot_step"],
        "ip" => $row["ip"],
        "country" => $row["country"],
        "city" => $row["city"],
        "subject" => $row["subject"],
        "created_at" => $row["created_at"],
        "updated_at" => $row["updated_at"]
    ]);
    ws_broadcast("{\"event\":\"" . $eventName . "\",\"data\":" . $out . "}");
    return $out;
}

function support_service_create(
    string $token,
    string $guestKey,
    string $categoryRaw,
    string $usernameHint,
    string $firstMessage
): string {
    $me = ($token !== "") ? auth_get_user($token) : "";
    $cleanHint = pg_ident(str_replace("@", "", trim($usernameHint)));
    $ownerUser = ($me !== "") ? $me : $cleanHint;
    $gKey = trim($guestKey);
    if ($gKey === "") {
        $gKey = gen_id("guest");
    }

    $cat = ($categoryRaw === "recovery_vpn_ip") ? "recovery_vpn_ip" : "custom";
    $info = auth_collect_tracker_info();
    $effIp = auth_effective_ip($info);
    $now = now_ms();
    $tid = gen_id("sup");

    $subject = ($cat === "recovery_vpn_ip")
        ? "Смена IP регистрации / восстановление доступа"
        : "Обращение к администратору";
    $botStep = ($cat === "recovery_vpn_ip") ? "await_identity" : "human";

    $ins = orm_table("support_tickets");
    $ins->insert([
        "id" => $tid,
        "username" => $ownerUser,
        "guest_key" => $gKey,
        "category" => $cat,
        "status" => "open",
        "bot_step" => $botStep,
        "ip" => $effIp,
        "country" => $info["country"],
        "city" => $info["city"],
        "subject" => $subject,
        "created_at" => $now,
        "updated_at" => $now
    ]);

    $locText = $info["city"];
    if ($info["country"] !== "") {
        $locText = ($locText !== "") ? ($locText . ", " . $info["country"]) : $info["country"];
    }
    if ($locText === "") {
        $locText = "Не определено";
    }

    if ($cat === "recovery_vpn_ip") {
        $vpnNote = ($info["vpn_warning"] === "true")
            ? "\n\n⚠️ Внимание: сейчас похоже активен VPN (" . $locText . "). Отключите VPN перед завершением восстановления, чтобы я записал ваш реальный IP!"
            : "";
        $botWelcome = "Здравствуйте! Я бот поддержки Vondic.\n\n"
            . "Я помогу сменить IP регистрации на ваш текущий реальный IP (" . $effIp . " · " . $locText . "), снять блокировку, вернуть прошлую почту с 2FA и сбросить пароль." . $vpnNote . "\n\n"
            . "Шаг 1: укажите ваш @username и прошлую почту (2FA), привязанную к аккаунту, в форме ниже.";
        support_add_message($tid, "Бот поддержки", "bot", $botWelcome);
    } else {
        $safeMsg = sanitize_text($firstMessage);
        if ($safeMsg !== "") {
            $senderLabel = ($ownerUser !== "") ? ("@" . $ownerUser) : "Гость";
            support_add_message($tid, $senderLabel, "user", $safeMsg);
        }
        support_add_message(
            $tid,
            "Система",
            "system",
            "Заявка передана реальному администратору Vondic. Ожидайте ответа в этом чате (IP: " . $effIp . ")."
        );
    }

    $ticketJson = support_broadcast_ticket($tid, "support.ticket_new");
    return "{\"ticket\":" . $ticketJson . ",\"guest_key\":\"" . $gKey . "\"}";
}

function support_service_list(string $token, string $guestKey): string {
    $me = ($token !== "") ? auth_get_user($token) : "";
    $isAdmin = ($me !== "") && auth_is_admin($me);
    $info = auth_collect_tracker_info();
    $effIp = auth_effective_ip($info);
    $isBanned = (auth_is_ip_banned($effIp) || auth_is_ip_banned(req_client_ip())) ? "true" : "false";

    $ticketsJson = "[]";
    if ($isAdmin) {
        $q = orm_table("support_tickets");
        $q->orderBy("updated_at", "DESC");
        $q->limit(100);
        $ticketsJson = $q->selectJson();
    } elseif ($me !== "" || trim($guestKey) !== "") {
        $q = orm_table("support_tickets");
        if ($me !== "" && trim($guestKey) !== "") {
            $q->where("username", $me);
            $q->orWhere("guest_key", trim($guestKey));
        } elseif ($me !== "") {
            $q->where("username", $me);
        } else {
            $q->where("guest_key", trim($guestKey));
        }
        $q->orderBy("updated_at", "DESC");
        $q->limit(50);
        $ticketsJson = $q->selectJson();
    }

    $roleStr = $isAdmin ? "admin" : "user";
    return "{\"role\":\"" . $roleStr . "\",\"username\":\"" . $me . "\",\"ip\":\"" . $effIp . "\",\"country\":\"" . $info["country"] . "\",\"city\":\"" . $info["city"] . "\",\"vpn_warning\":\"" . $info["vpn_warning"] . "\",\"is_banned\":\"" . $isBanned . "\",\"tickets\":" . $ticketsJson . "}";
}

function support_service_get_ticket(string $token, string $guestKey, string $ticketId): string {
    $me = ($token !== "") ? auth_get_user($token) : "";
    $tq = orm_table("support_tickets");
    $tq->where("id", $ticketId);
    $tq->limit(1);
    $ticket = pg_first_row($tq->selectJson());
    if (!support_can_access_ticket($ticket, $me, trim($guestKey))) {
        return json_error("forbidden", "Нет доступа к этой заявке");
    }

    $mq = orm_table("support_messages");
    $mq->where("ticket_id", $ticketId);
    $mq->orderBy("created_at", "ASC");
    $mq->limit(200);
    $msgsJson = $mq->selectJson();

    $userInfoJson = "null";
    if ($me !== "" && auth_is_admin($me) && $ticket["username"] !== "") {
        $uq = orm_table("users");
        $uq->select("username, display_name, email, role, registration_ip, two_fa_enabled, two_fa_mode, cloud_password_hash");
        $uq->where("username", $ticket["username"]);
        $uq->limit(1);
        $u = pg_first_row($uq->selectJson());
        if ($u["username"] !== "") {
            $userInfoJson = json_ok([
                "username" => $u["username"],
                "display_name" => $u["display_name"],
                "email" => $u["email"],
                "role" => ($u["role"] !== "") ? $u["role"] : "user",
                "registration_ip" => $u["registration_ip"],
                "two_fa_enabled" => $u["two_fa_enabled"],
                "two_fa_mode" => $u["two_fa_mode"],
                "has_cloud_password" => ($u["cloud_password_hash"] !== "") ? "true" : "false",
                "ip_banned" => auth_is_ip_banned($ticket["ip"]) ? "true" : "false"
            ]);
        }
    }

    $tJson = json_ok([
        "id" => $ticket["id"],
        "username" => $ticket["username"],
        "guest_key" => $ticket["guest_key"],
        "category" => $ticket["category"],
        "status" => $ticket["status"],
        "bot_step" => $ticket["bot_step"],
        "ip" => $ticket["ip"],
        "country" => $ticket["country"],
        "city" => $ticket["city"],
        "subject" => $ticket["subject"],
        "created_at" => $ticket["created_at"],
        "updated_at" => $ticket["updated_at"]
    ]);

    return "{\"ticket\":" . $tJson . ",\"messages\":" . $msgsJson . ",\"target_user\":" . $userInfoJson . "}";
}

function support_service_reply(string $token, string $guestKey, string $ticketId, string $textRaw): string {
    $me = ($token !== "") ? auth_get_user($token) : "";
    $tq = orm_table("support_tickets");
    $tq->where("id", $ticketId);
    $tq->limit(1);
    $ticket = pg_first_row($tq->selectJson());
    if (!support_can_access_ticket($ticket, $me, trim($guestKey))) {
        return json_error("forbidden", "Нет доступа к этой заявке");
    }
    $safeText = sanitize_text($textRaw);
    if ($safeText === "") {
        return json_error("validation_error", "Введите сообщение");
    }

    $isAdmin = ($me !== "") && auth_is_admin($me);
    $role = $isAdmin ? "admin" : "user";
    $sender = $isAdmin ? ("Админ @" . $me) : (($me !== "") ? ("@" . $me) : (($ticket["username"] !== "") ? ("@" . $ticket["username"]) : "Пользователь"));

    // Refresh user's current IP on their reply
    if (!$isAdmin) {
        $info = auth_collect_tracker_info();
        $effIp = auth_effective_ip($info);
        if ($effIp !== "") {
            $tu = orm_table("support_tickets");
            $tu->where("id", $ticketId);
            $tu->update([
                "ip" => $effIp,
                "country" => $info["country"],
                "city" => $info["city"]
            ]);
        }
    }

    $msgJson = support_add_message($ticketId, $sender, $role, $safeText);
    support_broadcast_ticket($ticketId);
    return $msgJson;
}

function support_service_bot_step(
    string $token,
    string $guestKey,
    string $ticketId,
    string $action,
    string $usernameRaw,
    string $emailRaw,
    string $codeRaw,
    string $newPassword,
    string $newCloudPassword
): string {
    $me = ($token !== "") ? auth_get_user($token) : "";
    $tq = orm_table("support_tickets");
    $tq->where("id", $ticketId);
    $tq->limit(1);
    $ticket = pg_first_row($tq->selectJson());
    if (!support_can_access_ticket($ticket, $me, trim($guestKey))) {
        return json_error("forbidden", "Нет доступа к этой заявке");
    }
    $stepNow = $ticket["bot_step"];
    $isBotTicket = ($ticket["category"] === "recovery_vpn_ip");
    $isAdminInteractiveStep = (
        ($action === "verify_identity" && $stepNow === "await_identity") ||
        ($action === "verify_code" && $stepNow === "await_code") ||
        ($action === "complete_reset" && $stepNow === "await_reset")
    );
    if (!$isBotTicket && !$isAdminInteractiveStep) {
        return json_error("validation_error", "Интерактивный шаг недоступен для этой заявки");
    }
    $responderName = $isBotTicket ? "Бот поддержки" : "Поддержка Vondic";
    $responderRole = $isBotTicket ? "bot" : "system";

    $info = auth_collect_tracker_info();
    $effIp = auth_effective_ip($info);

    // Step 1: Verify username + previous 2FA email, send 6-digit code to that email
    if ($action === "verify_identity") {
        $uname = pg_ident(str_replace("@", "", trim($usernameRaw)));
        $email = trim($emailRaw);
        if ($uname === "" || $email === "") {
            return json_error("validation_error", "Укажите @username и прошлую почту 2FA");
        }
        $uq = orm_table("users");
        $uq->select("id, username, email");
        $uq->where("username", $uname);
        $uq->limit(1);
        $u = pg_first_row($uq->selectJson());
        if ($u["id"] === "") {
            support_add_message($ticketId, $responderName, $responderRole, "❌ Аккаунт @" . $uname . " не найден. Проверьте написание логина и попробуйте снова.");
            return json_error("not_found", "Аккаунт @{$uname} не найден");
        }
        if ($u["email"] === "" || strtolower($u["email"]) !== strtolower($email)) {
            support_add_message($ticketId, $responderName, $responderRole, "❌ Указанная почта не совпадает с привязанной к @" . $uname . ". Если вы потеряли доступ к почте, создайте обращение через «Я не нашёл своей причины» для связи с администратором.");
            return json_error("email_mismatch", "Почта не совпадает с прошлой почтой 2FA этого аккаунта");
        }

        $code = gen_code_6();
        cache_set("sup_code:" . $ticketId, $code . "|" . $uname . "|" . $u["email"], 600);
        mail_send(
            $u["email"],
            "Vondic Поддержка: код подтверждения для смены IP и восстановления",
            "Здравствуйте, @" . $uname . "!\n\nВы обратились в поддержку Vondic для смены IP регистрации (новый IP: " . $effIp . ") и восстановления аккаунта.\n\nВаш 6-значный код подтверждения: " . $code . "\nКод действует 10 минут."
        );

        $tu = orm_table("support_tickets");
        $tu->where("id", $ticketId);
        $tu->update([
            "username" => $uname,
            "bot_step" => "await_code",
            "ip" => $effIp,
            "country" => $info["country"],
            "city" => $info["city"],
            "updated_at" => now_ms()
        ]);

        support_add_message($ticketId, "@" . $uname, "user", "Подтверждение личности: @" . $uname . " (" . $u["email"] . ")");
        support_add_message(
            $ticketId,
            $responderName,
            $responderRole,
            "✅ Почта подтверждена! 6-значный код отправлен на почту 2FA (" . $u["email"] . ").\n\nШаг 2: введите код из письма в поле ниже."
        );
        $tJson = support_broadcast_ticket($ticketId);
        return "{\"ok\":\"true\",\"ticket\":" . $tJson . "}";
    }

    // Step 2: Verify 6-digit email code -> unlock password reset form
    if ($action === "verify_code") {
        $code = trim($codeRaw);
        $stored = cache_get("sup_code:" . $ticketId);
        if ($stored === "" || !str_starts_with($stored, $code . "|")) {
            support_add_message($ticketId, $responderName, $responderRole, "❌ Неверный или просроченный 6-значный код. Проверьте письмо и попробуйте ещё раз.");
            return json_error("invalid_code", "Неверный или истёкший код подтверждения");
        }
        $rest = str_after($stored, $code . "|");
        $sep = strpos($rest, "|");
        $uname = ($sep > 0) ? substr($rest, 0, $sep) : $ticket["username"];
        $uEmail = ($sep > 0) ? substr($rest, $sep + 1) : "";

        cache_del("sup_code:" . $ticketId);
        cache_set("sup_verified:" . $ticketId, $uname . "|" . $uEmail, 900);

        $tu = orm_table("support_tickets");
        $tu->where("id", $ticketId);
        $tu->update([
            "bot_step" => "await_reset",
            "ip" => $effIp,
            "country" => $info["country"],
            "city" => $info["city"],
            "updated_at" => now_ms()
        ]);

        support_add_message(
            $ticketId,
            $responderName,
            $responderRole,
            "✅ Код подтверждён! Теперь заполните форму сброса пароля ниже.\n\nПосле сохранения автоматически:\n• обновится ваш IP регистрации на реальный IP (" . $effIp . ")\n• снимется 15-минутный бан IP\n• вернётся ваша почта (" . $uEmail . ") и включится 2FA обратно"
        );
        $tJson = support_broadcast_ticket($ticketId);
        return "{\"ok\":\"true\",\"ticket\":" . $tJson . "}";
    }

    // Step 3: Complete reset -> change registration_ip via tracker, unban IP, restore email 2FA, set new passwords
    if ($action === "complete_reset") {
        $verified = cache_get("sup_verified:" . $ticketId);
        if ($verified === "") {
            return json_error("expired", "Сессия подтверждения истекла — начните шаг подтверждения снова");
        }
        $sep = strpos($verified, "|");
        $uname = ($sep > 0) ? substr($verified, 0, $sep) : $ticket["username"];
        $uEmail = ($sep > 0) ? substr($verified, $sep + 1) : "";

        $np = trim($newPassword);
        $ncp = trim($newCloudPassword);
        if (strlen($np) < 6) {
            return json_error("validation_error", "Новый пароль аккаунта должен содержать минимум 6 символов");
        }
        if ($ncp !== "" && strlen($ncp) < 6) {
            return json_error("validation_error", "Новый облачный пароль должен содержать минимум 6 символов");
        }

        // Update user: registration_ip -> tracker IP, password, restore email + enable 2FA (if email present)!
        $uu = orm_table("users");
        $uu->where("username", $uname);
        if ($uEmail !== "") {
            if ($ncp !== "") {
                $uu->update([
                    "password_hash" => auth_hash_password($np),
                    "cloud_password_hash" => auth_hash_password($ncp),
                    "registration_ip" => $effIp,
                    "email" => $uEmail,
                    "two_fa_enabled" => "true",
                    "two_fa_mode" => "email"
                ]);
            } else {
                $uu->update([
                    "password_hash" => auth_hash_password($np),
                    "registration_ip" => $effIp,
                    "email" => $uEmail,
                    "two_fa_enabled" => "true",
                    "two_fa_mode" => "email"
                ]);
            }
        } else {
            if ($ncp !== "") {
                $uu->update([
                    "password_hash" => auth_hash_password($np),
                    "cloud_password_hash" => auth_hash_password($ncp),
                    "registration_ip" => $effIp
                ]);
            } else {
                $uu->update([
                    "password_hash" => auth_hash_password($np),
                    "registration_ip" => $effIp
                ]);
            }
        }

        // Lift 15-minute IP ban for both current IP and ticket IP
        cache_del("ip_login_ban:" . $effIp);
        if ($ticket["ip"] !== "") {
            cache_del("ip_login_ban:" . $ticket["ip"]);
        }
        cache_del("sup_verified:" . $ticketId);

        $tu = orm_table("support_tickets");
        $tu->where("id", $ticketId);
        $tu->update([
            "status" => "resolved",
            "bot_step" => "done",
            "ip" => $effIp,
            "country" => $info["country"],
            "city" => $info["city"],
            "updated_at" => now_ms()
        ]);

        $emailLine = ($uEmail !== "") ? ("• Почта " . $uEmail . " и 2FA восстановлены и активны\n") : "";
        support_add_message(
            $ticketId,
            $responderName,
            $responderRole,
            "🎉 Аккаунт @" . $uname . " успешно восстановлен!\n\n"
            . "• Новый IP регистрации: " . $effIp . "\n"
            . "• Блокировка IP снята\n"
            . $emailLine
            . "• Новый пароль установлен\n\nТеперь вы можете войти в аккаунт."
        );
        vondic_bot_notify(
            $uname,
            "✅ Восстановление через поддержку выполнено.\nНовый IP регистрации: " . $effIp . (($uEmail !== "") ? (". Почта (" . $uEmail . ") и 2FA снова активны.") : "."),
            "Аккаунт восстановлен через поддержку"
        );
        log_info("Поддержка восстановила @" . $uname . " и обновила registration_ip=" . $effIp);

        $tJson = support_broadcast_ticket($ticketId);
        return "{\"ok\":\"true\",\"recovered\":\"true\",\"ticket\":" . $tJson . "}";
    }

    return json_error("validation_error", "Неизвестное действие бота поддержки");
}

function support_service_admin_action(
    string $token,
    string $ticketId,
    string $action,
    string $value1,
    string $value2
): string {
    $admin = auth_get_user($token);
    if ($admin === "" || !auth_is_admin($admin)) {
        return json_error("forbidden", "Доступ разрешён только администраторам");
    }

    $tq = orm_table("support_tickets");
    $tq->where("id", $ticketId);
    $tq->limit(1);
    $ticket = pg_first_row($tq->selectJson());
    if ($ticket["id"] === "") {
        return json_error("not_found", "Заявка не найдена");
    }

    $targetUser = ($value1 !== "" && $action === "bind_user")
        ? pg_ident(str_replace("@", "", trim($value1)))
        : $ticket["username"];

    if ($action === "bind_user") {
        if ($targetUser === "") {
            return json_error("validation_error", "Укажите @username");
        }
        $tu = orm_table("support_tickets");
        $tu->where("id", $ticketId);
        $tu->update(["username" => $targetUser, "updated_at" => now_ms()]);
        support_add_message($ticketId, "Админ @" . $admin, "system", "🔗 Заявка привязана к аккаунту @" . $targetUser . ".");
        return "{\"ok\":\"true\",\"ticket\":" . support_broadcast_ticket($ticketId) . "}";
    }

    if ($action === "set_status") {
        $st = ($value1 === "closed" || $value1 === "resolved") ? $value1 : "open";
        $tu = orm_table("support_tickets");
        $tu->where("id", $ticketId);
        $tu->update(["status" => $st, "updated_at" => now_ms()]);
        $lbl = ($st === "open") ? "открыта заново" : (($st === "resolved") ? "помечена решённой" : "закрыта");
        support_add_message($ticketId, "Админ @" . $admin, "system", "Статус заявки: " . $lbl . ".");
        return "{\"ok\":\"true\",\"ticket\":" . support_broadcast_ticket($ticketId) . "}";
    }

    if ($action === "unban_ip") {
        $ipTarget = (trim($value1) !== "") ? trim($value1) : $ticket["ip"];
        if ($ipTarget === "") {
            return json_error("validation_error", "IP не указан");
        }
        cache_del("ip_login_ban:" . $ipTarget);
        support_add_message($ticketId, "Админ @" . $admin, "system", "🔓 Блокировка IP " . $ipTarget . " (15 мин) снята администратором.");
        return "{\"ok\":\"true\",\"ticket\":" . support_broadcast_ticket($ticketId) . "}";
    }

    if ($action === "send_identity_form") {
        $tu = orm_table("support_tickets");
        $tu->where("id", $ticketId);
        $tu->update(["bot_step" => "await_identity", "updated_at" => now_ms()]);
        support_add_message(
            $ticketId,
            "Админ @" . $admin,
            "system",
            "🪪 Администратор запросил подтверждение личности: укажите ваш @username и прошлую почту 2FA в форме ниже."
        );
        return "{\"ok\":\"true\",\"ticket\":" . support_broadcast_ticket($ticketId) . "}";
    }

    if ($targetUser === "") {
        return json_error("validation_error", "К заявке не привязан @username (сначала привяжите аккаунт)");
    }

    if ($action === "send_email_code") {
        $uq = orm_table("users");
        $uq->select("email");
        $uq->where("username", $targetUser);
        $uq->limit(1);
        $u = pg_first_row($uq->selectJson());
        $targetEmail = (trim($value1) !== "" && str_contains($value1, "@")) ? trim($value1) : $u["email"];
        if ($targetEmail === "") {
            return json_error("validation_error", "У пользователя нет почты — укажите email в поле ниже");
        }
        $code = gen_code_6();
        cache_set("sup_code:" . $ticketId, $code . "|" . $targetUser . "|" . $targetEmail, 600);
        mail_send(
            $targetEmail,
            "Vondic Поддержка: код подтверждения от администратора",
            "Здравствуйте, @" . $targetUser . "!\n\nАдминистратор поддержки Vondic отправил вам код подтверждения для восстановления аккаунта.\n\nВаш 6-значный код: " . $code . "\nКод действует 10 минут."
        );
        $tu = orm_table("support_tickets");
        $tu->where("id", $ticketId);
        $tu->update(["bot_step" => "await_code", "updated_at" => now_ms()]);
        support_add_message(
            $ticketId,
            "Админ @" . $admin,
            "system",
            "📧 Администратор отправил 6-значный код подтверждения на " . $targetEmail . ". Введите код в форме ниже."
        );
        return "{\"ok\":\"true\",\"ticket\":" . support_broadcast_ticket($ticketId) . "}";
    }

    if ($action === "send_reset_form") {
        $uq = orm_table("users");
        $uq->select("email");
        $uq->where("username", $targetUser);
        $uq->limit(1);
        $u = pg_first_row($uq->selectJson());
        $targetEmail = (trim($value1) !== "" && str_contains($value1, "@")) ? trim($value1) : $u["email"];

        cache_set("sup_verified:" . $ticketId, $targetUser . "|" . $targetEmail, 900);
        $tu = orm_table("support_tickets");
        $tu->where("id", $ticketId);
        $tu->update(["bot_step" => "await_reset", "updated_at" => now_ms()]);
        support_add_message(
            $ticketId,
            "Админ @" . $admin,
            "system",
            "🔐 Администратор открыл для @" . $targetUser . " форму сброса пароля и обновления IP регистрации. Заполните форму ниже."
        );
        return "{\"ok\":\"true\",\"ticket\":" . support_broadcast_ticket($ticketId) . "}";
    }

    if ($action === "full_recovery") {
        $newIp = $ticket["ip"];
        $uq = orm_table("users");
        $uq->select("email");
        $uq->where("username", $targetUser);
        $uq->limit(1);
        $u = pg_first_row($uq->selectJson());
        $targetEmail = (trim($value1) !== "" && str_contains($value1, "@")) ? trim($value1) : $u["email"];

        $uu = orm_table("users");
        $uu->where("username", $targetUser);
        if ($targetEmail !== "") {
            $uu->update([
                "registration_ip" => $newIp,
                "email" => $targetEmail,
                "two_fa_enabled" => "true",
                "two_fa_mode" => "email"
            ]);
        } else {
            $uu->update([
                "registration_ip" => $newIp
            ]);
        }
        if ($newIp !== "") {
            cache_del("ip_login_ban:" . $newIp);
        }
        cache_set("sup_verified:" . $ticketId, $targetUser . "|" . $targetEmail, 900);
        $tu = orm_table("support_tickets");
        $tu->where("id", $ticketId);
        $tu->update(["bot_step" => "await_reset", "updated_at" => now_ms()]);

        $emailTxt = ($targetEmail !== "") ? ("\n• Почта " . $targetEmail . " и 2FA восстановлены и включены") : "";
        support_add_message(
            $ticketId,
            "Админ @" . $admin,
            "system",
            "⚡ Администратор выполнил полное восстановление для @" . $targetUser . ":\n• IP регистрации обновлён на " . $newIp . "\n• 15-минутный бан IP снят" . $emailTxt . "\n• Открыта форма смены пароля ниже"
        );
        vondic_bot_notify(
            $targetUser,
            "🛠 Администратор поддержки обновил ваш IP регистрации (" . $newIp . "), снял блокировку, восстановил 2FA и открыл форму смены пароля в тикете.",
            "Поддержка открыла восстановление аккаунта"
        );
        return "{\"ok\":\"true\",\"ticket\":" . support_broadcast_ticket($ticketId) . "}";
    }

    if ($action === "update_reg_ip") {
        $newIp = (trim($value1) !== "") ? trim($value1) : $ticket["ip"];
        if ($newIp === "") {
            return json_error("validation_error", "Не удалось определить IP");
        }
        $uu = orm_table("users");
        $uu->where("username", $targetUser);
        $uu->update(["registration_ip" => $newIp]);
        cache_del("ip_login_ban:" . $newIp);
        support_add_message($ticketId, "Админ @" . $admin, "system", "🌐 IP регистрации аккаунта @" . $targetUser . " обновлён на " . $newIp . " (бан снят).");
        vondic_bot_notify($targetUser, "🛠 Администратор поддержки обновил IP регистрации вашего аккаунта на " . $newIp . ".", "IP регистрации обновлён поддержкой");
        return "{\"ok\":\"true\",\"ticket\":" . support_broadcast_ticket($ticketId) . "}";
    }

    if ($action === "restore_2fa_email") {
        $newEmail = trim($value1);
        $uu = orm_table("users");
        $uu->where("username", $targetUser);
        if ($newEmail !== "" && str_contains($newEmail, "@")) {
            $uu->update([
                "email" => $newEmail,
                "two_fa_enabled" => "true",
                "two_fa_mode" => "email"
            ]);
            support_add_message($ticketId, "Админ @" . $admin, "system", "✉️ Почта аккаунта @" . $targetUser . " обновлена на " . $newEmail . " и включена 2FA.");
        } else {
            $uu->update([
                "two_fa_enabled" => "true",
                "two_fa_mode" => "email"
            ]);
            support_add_message($ticketId, "Админ @" . $admin, "system", "✉️ Почтовая 2FA аккаунта @" . $targetUser . " восстановлена и включена.");
        }
        vondic_bot_notify($targetUser, "🛠 Администратор поддержки восстановил почтовую 2FA на вашем аккаунте.", "2FA восстановлена поддержкой");
        return "{\"ok\":\"true\",\"ticket\":" . support_broadcast_ticket($ticketId) . "}";
    }

    if ($action === "reset_password") {
        $customPass = trim($value1);
        if ($customPass === "") {
            $customPass = "Vnd_" . substr(sha256_hex(gen_id("admpw") . ":" . to_string(now_ms())), 0, 12);
        }
        if (strlen($customPass) < 6) {
            return json_error("validation_error", "Пароль должен содержать минимум 6 символов");
        }
        $uu = orm_table("users");
        $uu->where("username", $targetUser);
        $uu->update(["password_hash" => auth_hash_password($customPass)]);
        support_add_message($ticketId, "Админ @" . $admin, "system", "🔑 Пароль аккаунта @" . $targetUser . " сброшен администратором. Временный пароль: " . $customPass);
        vondic_bot_notify($targetUser, "🔑 Администратор поддержки сбросил ваш пароль. Новый временный пароль: ||" . $customPass . "||", "Пароль сброшен поддержкой");
        return "{\"ok\":\"true\",\"temp_password\":\"" . $customPass . "\",\"ticket\":" . support_broadcast_ticket($ticketId) . "}";
    }

    if ($action === "clear_cloud_password") {
        $uu = orm_table("users");
        $uu->where("username", $targetUser);
        $uu->update(["cloud_password_hash" => ""]);
        support_add_message($ticketId, "Админ @" . $admin, "system", "☁️ Облачный пароль аккаунта @" . $targetUser . " сброшен администратором.");
        vondic_bot_notify($targetUser, "☁️ Администратор поддержки сбросил ваш облачный пароль. Вы можете задать новый в Настройках.", "Облачный пароль сброшен");
        return "{\"ok\":\"true\",\"ticket\":" . support_broadcast_ticket($ticketId) . "}";
    }

    return json_error("validation_error", "Неизвестное действие администратора");
}
