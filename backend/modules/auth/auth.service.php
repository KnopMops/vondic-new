<?php

function auth_is_admin(string $username): bool {
    if ($username === "") {
        return false;
    }
    $q = orm_table("users");
    $q->select("role");
    $q->where("username", $username);
    $q->limit(1);
    $row = pg_first_row($q->selectJson());
    return $row["role"] === "admin";
}

function auth_effective_ip(array $info): string {
    $ip = $info["ip"];
    if ($ip === "") {
        $ip = req_client_ip();
    }
    return trim($ip);
}

function auth_ban_ip_15m(string $ip, string $reason): void {
    $cleanIp = trim($ip);
    if ($cleanIp === "") {
        return;
    }
    $untilMs = now_ms() + 900000;
    cache_set("ip_login_ban:" . $cleanIp, to_string($untilMs), 900);
    log_security("IP заблокирован на 15 минут для входа в любой аккаунт: ip={$cleanIp} reason={$reason}");
}

function auth_is_ip_banned(string $ip): bool {
    $cleanIp = trim($ip);
    if ($cleanIp === "") {
        return false;
    }
    return cache_get("ip_login_ban:" . $cleanIp) !== "";
}

function auth_emergency_lockdown(string $username, string $attackerIp, string $reason): void {
    $uq = orm_table("users");
    $uq->select("id, username, two_fa_enabled, two_fa_mode");
    $uq->where("username", $username);
    $uq->limit(1);
    $u = pg_first_row($uq->selectJson());
    if ($u["id"] === "") {
        if ($attackerIp !== "") {
            auth_ban_ip_15m($attackerIp, $reason);
        }
        return;
    }

    // 1. Block attacker IP for 15 minutes from logging into ANY account
    if ($attackerIp !== "") {
        auth_ban_ip_15m($attackerIp, $reason . " (@" . $username . ")");
    }

    // 2. Rotate account password to a strong system-generated password
    $rawRand = sha256_hex(gen_id("syspw") . ":" . $username . ":" . to_string(now_ms()));
    $sysPassword = "Vnd_" . substr($rawRand, 0, 14);
    $newHash = auth_hash_password($sysPassword);

    // 3. If 2FA was enabled -> remove old email 2FA and replace with system 2FA (codes via Vondic bot only)
    $had2fa = ($u["two_fa_enabled"] === "t" || $u["two_fa_enabled"] === "true");
    $uu = orm_table("users");
    $uu->where("username", $username);
    if ($had2fa) {
        $uu->update([
            "password_hash" => $newHash,
            "two_fa_enabled" => "true",
            "two_fa_mode" => "system"
        ]);
    } else {
        $uu->update([
            "password_hash" => $newHash
        ]);
    }

    // 4. Send hidden spoiler message from system bot Vondic + recovery link
    $siteOrigin = env_get("CORS_ORIGIN");
    if ($siteOrigin === "") {
        $siteOrigin = "https://vondic.ru";
    }
    $recoveryUrl = $siteOrigin . "/recovery";

    $twoFaLine = $had2fa
        ? "• Старая 2FA по почте удалена и заменена на системную (коды входа теперь приходят только в чат Вондик)\n"
        : "";
    $ipLine = ($attackerIp !== "")
        ? ("• IP-адрес " . $attackerIp . " заблокирован для входа в любой аккаунт на 15 минут\n")
        : "";

    $msg = "🚨 Сработала экстренная защита аккаунта!\n"
        . "Причина: " . $reason . "\n\n"
        . $ipLine
        . "• Пароль аккаунта изменён на системный (нажмите, чтобы открыть): ||" . $sysPassword . "||\n"
        . $twoFaLine
        . "\nЧтобы сменить почту, пароль или облачный пароль (после подтверждения личности по IP регистрации), перейдите на страницу восстановления:\n"
        . $recoveryUrl . "\n\n"
        . "[bot_ui:{\"inline\":[[{\"text\":\"🛡 Восстановить аккаунт\",\"url\":\"" . $recoveryUrl . "\",\"style\":\"primary\"}]]}]";

    vondic_bot_notify($username, $msg, "🚨 Экстренная защита: пароль сброшен на системный");
}

function auth_ensure_registration_ip(string $username, string $fallbackIp): string {
    $uq = orm_table("users");
    $uq->select("registration_ip");
    $uq->where("username", $username);
    $uq->limit(1);
    $u = pg_first_row($uq->selectJson());
    if ($u["registration_ip"] !== "") {
        return $u["registration_ip"];
    }
    // Backfill registration_ip from the oldest tracked session (or current IP if none)
    $sq = orm_table("sessions");
    $sq->select("ip");
    $sq->where("username", $username);
    $sq->whereNeq("ip", "");
    $sq->orderBy("created_at", "ASC");
    $sq->limit(1);
    $s = pg_first_row($sq->selectJson());
    $regIp = ($s["ip"] !== "") ? $s["ip"] : $fallbackIp;
    if ($regIp !== "") {
        $uu = orm_table("users");
        $uu->where("username", $username);
        $uu->update(["registration_ip" => $regIp]);
    }
    return $regIp;
}

function auth_service_register(string $username, string $password, string $display): string {
    $cleanUser = pg_ident(str_replace(" ", "", str_replace(",", "", $username)));
    if ($cleanUser === "" || strlen($cleanUser) < 3 || strlen($cleanUser) > 32) {
        return json_error("validation_error", "Имя пользователя должно быть от 3 до 32 символов (латиница, цифры, _)");
    }
    if ($password === "" || strlen($password) < 6) {
        return json_error("validation_error", "Пароль должен содержать минимум 6 символов");
    }

    $q = orm_table("users");
    $q->where("username", $cleanUser);
    $q->limit(1);
    $existing = pg_first_row($q->selectJson());
    if ($existing["id"] !== "") {
        return json_error("user_exists", "Это имя пользователя уже занято");
    }

    $info = auth_collect_tracker_info();
    $regIp = auth_effective_ip($info);

    $safeDisplay = sanitize_text($display) ?? $cleanUser;
    $uid = gen_id("usr");
    $hash = auth_hash_password($password);
    $ins = orm_table("users");
    $ins->insert([
        "id" => $uid,
        "username" => $cleanUser,
        "display_name" => $safeDisplay,
        "password_hash" => $hash,
        "registration_ip" => $regIp,
        "role" => "user",
        "two_fa_mode" => "email",
        "setup_complete" => "false",
        "created_at" => now_ms()
    ]);

    $token = auth_issue_token_with_info($uid, $cleanUser, $info);
    log_info("Регистрация нового пользователя @{$cleanUser} (ip={$regIp})");
    return json_created([
        "id" => $uid,
        "username" => $cleanUser,
        "token" => $token,
        "setup_complete" => "false"
    ]);
}

function auth_service_login(string $username, string $password, string $twoFaCode = "", string $cloudPassword = ""): string {
    $rawIp = req_client_ip();
    $info = auth_collect_tracker_info();
    $effIp = auth_effective_ip($info);

    // Hard 15-minute IP ban for login into ANY account
    if (auth_is_ip_banned($rawIp) || auth_is_ip_banned($effIp)) {
        log_security("Отказ входа с заблокированного на 15 мин IP: user=@{$username} ip={$effIp}");
        return json_error(
            "ip_banned",
            "Вход с вашего IP-адреса ({$effIp}) временно заблокирован для всех аккаунтов на 15 минут из-за подозрительной активности."
        );
    }

    $bfKey = "login_fail:" . $effIp . ":" . strtolower($username);
    $fails = to_int(cache_get($bfKey));
    if ($fails >= 10) {
        log_security("Брутфорс входа заблокирован: user=@{$username} ip={$effIp}");
        return json_error("too_many_attempts", "Слишком много неудачных попыток входа. Повторите через 5 минут.");
    }

    $q = orm_table("users");
    $q->where("username", $username);
    $q->limit(1);
    $user = pg_first_row($q->selectJson());
    if ($user["id"] === "") {
        cache_set($bfKey, to_string($fails + 1), 300);
        return json_error("invalid_credentials", "Пользователь не найден");
    }
    if ($user["is_banned"] === "t" || $user["is_banned"] === "true") {
        return json_error("account_deleted", "Удаленный аккаунт — вход заблокирован администратором");
    }

    if (!auth_verify_password($password, $user["password_hash"])) {
        cache_set($bfKey, to_string($fails + 1), 300);
        log_security("Неверный пароль при входе: user=@{$username} ip={$effIp}");
        return json_error("invalid_credentials", "Неверный пароль");
    }

    auth_ensure_registration_ip($username, $effIp);
    $securityAlert = auth_check_session_anomaly($username, $info, "", true);

    // Enforce mandatory 2FA (TOTP, system 2FA, or mandatory email 2FA whenever email is bound)
    $hasTotp = ($user["totp_enabled"] === "t" || $user["totp_enabled"] === "true") && ($user["totp_secret"] !== "");
    $isSystem2fa = ($user["two_fa_mode"] === "system");
    $hasEmail2fa = ($user["email"] !== "");
    $has2fa = $hasTotp || $isSystem2fa || $hasEmail2fa;
    if ($has2fa) {
        $cleanCode = trim($twoFaCode);
        if ($cleanCode === "") {
            if ($hasTotp) {
                return json_ok([
                    "requires_2fa" => "true",
                    "two_fa_mode" => "totp",
                    "username" => $username,
                    "email" => "",
                    "message" => "Введите 6-значный код из приложения-аутентификатора (Google Authenticator / 1Password)."
                ]);
            }
            $code = gen_code_6();
            cache_set("login_2fa:" . $username, $code, 300);
            if ($isSystem2fa) {
                vondic_bot_notify(
                    $username,
                    "🔑 Системный код 2FA для входа в Vondic: ||" . $code . "||\n\nНикому не сообщайте этот код. Действует 5 минут.\nIP входа: " . $effIp,
                    "Системный код 2FA для входа"
                );
                return json_ok([
                    "requires_2fa" => "true",
                    "two_fa_mode" => "system",
                    "username" => $username,
                    "email" => "",
                    "message" => "Активна системная 2FA. 6-значный код отправлен только в системный чат Вондик."
                ]);
            }
            $uEmail = $user["email"];
            mail_send(
                $uEmail,
                "Vondic: код для входа в аккаунт",
                "Здравствуйте, @{$username}!\n\nВаш 6-значный код для входа в Vondic: {$code}\nКод действует 5 минут. IP входа: {$effIp}."
            );
            vondic_bot_notify(
                $username,
                "🔑 Код для входа в аккаунт Vondic: " . $code . "\n\nНикому не сообщайте этот код. Он действует 5 минут.\nIP входа: " . $effIp,
                "Код для входа в Vondic: " . $code
            );
            return json_ok([
                "requires_2fa" => "true",
                "two_fa_mode" => "email",
                "username" => $username,
                "email" => $uEmail,
                "message" => "Код отправлен на {$uEmail} и в системный чат Вондик"
            ]);
        }
        $totpOk = $hasTotp && totp_verify_stored_secret($user["totp_secret"], $cleanCode);
        $expected = cache_get("login_2fa:" . $username);
        $cacheOk = ($expected !== "" && $expected === $cleanCode);
        if (!$totpOk && !$cacheOk) {
            cache_set($bfKey, to_string($fails + 1), 300);
            log_security("Неверный 2FA-код при входе: user=@{$username} ip={$effIp}");
            return json_error("invalid_2fa_code", "Неверный или истёкший 6-значный код 2FA");
        }
    }

    // If anomaly algorithm suspects a takeover AND user configured a Cloud Password -> require Cloud Password!
    $hasCloudPass = ($user["cloud_password_hash"] !== "");
    if ($securityAlert === "true" && $hasCloudPass) {
        $cleanCloud = trim($cloudPassword);
        if ($cleanCloud === "") {
            return json_ok([
                "requires_cloud_password" => "true",
                "username" => $username,
                "ip" => $effIp,
                "country" => $info["country"],
                "city" => $info["city"],
                "message" => "Обнаружен подозрительный вход с нового IP/страны. Введите облачный пароль для подтверждения."
            ]);
        }
        if (!auth_verify_password($cleanCloud, $user["cloud_password_hash"])) {
            cache_set($bfKey, to_string($fails + 1), 300);
            log_security("Неверный облачный пароль при подозрительном входе: user=@{$username} ip={$effIp}");
            vondic_bot_notify(
                $username,
                "⚠️ Попытка взлома аккаунта заблокирована!\n\nКто-то пытался войти с нового IP (" . $effIp . ", " . $info["device"] . " · " . $info["browser"] . "), но ввёл неверный облачный пароль.",
                "⚠️ Попытка входа заблокирована (неверный облачный пароль)"
            );
            return json_error("invalid_cloud_password", "Неверный облачный пароль. Поменять его можно только через Восстановление аккаунта.");
        }
    }

    if ($has2fa) {
        cache_del("login_2fa:" . $username);
    }
    cache_del($bfKey);

    $token = auth_issue_token_with_info($user["id"], $username, $info);
    $sessionHash = auth_hash_token($token);

    $locText = $info["city"];
    if ($info["country"] !== "") {
        $locText = ($locText !== "") ? ($locText . ", " . $info["country"]) : $info["country"];
    }
    if ($locText === "") {
        $locText = "Не определено";
    }

    $headerLine = ($securityAlert === "true")
        ? "⚠️ Внимание! Возможно, ваш аккаунт был взломан!"
        : "🔐 Выполнен вход в ваш аккаунт Vondic";
    $loginMsg = $headerLine . "\n\n"
        . "Устройство: " . $info["device"] . " · " . $info["browser"] . "\n"
        . "IP-адрес: " . $effIp . "\n"
        . "Локация: " . $locText . "\n\n";
    if ($securityAlert === "true") {
        $loginMsg .= "Вход выполнен с нового IP или страны. Если это были не вы — нажмите «Закрыть сессию»!\n\n";
    }
    $loginMsg .= "[bot_ui:{\"inline\":[[{\"text\":\"Это я\",\"callback_data\":\"sec_confirm:" . $sessionHash . "\",\"style\":\"success\"},{\"text\":\"Закрыть сессию\",\"callback_data\":\"sec_revoke:" . $sessionHash . "\",\"style\":\"danger\"}]]}]";

    $pushTitle = ($securityAlert === "true")
        ? ("⚠️ Возможен взлом аккаунта (IP " . $effIp . ")")
        : ("Новый вход: " . $info["device"] . " (" . $effIp . ")");
    vondic_bot_notify($username, $loginMsg, $pushTitle);

    log_info("Вход выполнен: @{$username} ip=" . $effIp . " (" . $info["device"] . " / " . $info["browser"] . ")");
    $setupFlag = ($user["setup_complete"] === "t" || $user["setup_complete"] === "true");
    $has2faDone = ($user["two_fa_enabled"] === "t" || $user["two_fa_enabled"] === "true") && ($user["email"] !== "");
    $hasCloudDone = ($user["cloud_password_hash"] !== "");
    $done = ($setupFlag && $has2faDone && $hasCloudDone) ? "true" : "false";
    $vpnMsg = ($info["vpn_warning"] === "true") ? "Отключите VPN для корректной работы Vondic" : "";
    return json_ok([
        "id" => $user["id"],
        "username" => $username,
        "token" => $token,
        "setup_complete" => $done,
        "ip" => $effIp,
        "country" => $info["country"],
        "country_code" => $info["country_code"],
        "city" => $info["city"],
        "device" => $info["device"],
        "browser" => $info["browser"],
        "is_russia" => $info["is_russia"],
        "vpn_warning" => $info["vpn_warning"],
        "vpn_message" => $vpnMsg,
        "security_alert" => $securityAlert
    ]);
}

function auth_service_set_cloud_password(string $token, string $cloudPassword): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $clean = trim($cloudPassword);
    if (strlen($clean) < 6) {
        return json_error("validation_error", "Облачный пароль должен содержать минимум 6 символов");
    }
    $q = orm_table("users");
    $q->select("id, cloud_password_hash");
    $q->where("username", $me);
    $q->limit(1);
    $u = pg_first_row($q->selectJson());
    if ($u["id"] === "") {
        return json_error("not_found", "Пользователь не найден");
    }
    if ($u["cloud_password_hash"] !== "") {
        return json_error("cloud_password_locked", "Облачный пароль уже установлен. Изменить его можно только через Восстановление аккаунта.");
    }

    $info = auth_collect_tracker_info();
    auth_ensure_registration_ip($me, auth_effective_ip($info));

    $uu = orm_table("users");
    $uu->where("username", $me);
    $uu->update(["cloud_password_hash" => auth_hash_password($clean)]);

    vondic_bot_notify(
        $me,
        "🛡 Облачный пароль установлен на вашем аккаунте.\nОн будет запрашиваться при входе с подозрительного IP или другой страны. Сменить его можно только через Восстановление аккаунта.",
        "Облачный пароль активирован"
    );
    return json_ok(["has_cloud_password" => "true"]);
}

function auth_service_recovery_start(string $usernameRaw, string $emailRaw = ""): string {
    $username = pg_ident(str_replace("@", "", trim($usernameRaw)));
    if ($username === "") {
        return json_error("validation_error", "Укажите имя пользователя (@username)");
    }
    $q = orm_table("users");
    $q->where("username", $username);
    $q->limit(1);
    $u = pg_first_row($q->selectJson());
    if ($u["id"] === "") {
        return json_error("not_found", "Аккаунт @{$username} не найден");
    }

    $info = auth_collect_tracker_info();
    $curIp = auth_effective_ip($info);
    $regIp = auth_ensure_registration_ip($username, "");
    $isSystem2fa = ($u["two_fa_mode"] === "system");

    // 1. Verify registration IP — on mismatch trigger FULL emergency lockdown + 15-min IP ban!
    if ($regIp === "" || $curIp !== $regIp) {
        log_security("Отказ восстановления @{$username}: текущий IP={$curIp}, IP регистрации={$regIp}");
        auth_emergency_lockdown($username, $curIp, "Неудачная попытка восстановления аккаунта (несовпадение IP регистрации)");
        return json_error(
            "ip_mismatch",
            "Восстановление отклонено: ваш текущий IP ({$curIp}) не совпадает с IP регистрации. Аккаунт переведён в защитный режим, а вход с этого IP заблокирован на 15 минут."
        );
    }

    // 2. Verify email match (if account has email and not currently in system-2FA lockdown)
    if (!$isSystem2fa) {
        if ($u["email"] === "") {
            return json_error("no_email", "К аккаунту не привязана почта. Привяжите почту в Настройках → 2FA.");
        }
        if ($emailRaw !== "" && strtolower(trim($emailRaw)) !== strtolower($u["email"])) {
            auth_emergency_lockdown($username, $curIp, "Неудачная попытка восстановления аккаунта (неверная почта)");
            return json_error(
                "email_mismatch",
                "Указанная почта не совпадает с привязанной. Аккаунт переведён в защитный режим, IP заблокирован на 15 минут."
            );
        }
    }

    $code = gen_code_6();
    cache_set("recovery_code:" . $username, $code . "|" . $curIp, 600);

    if (!$isSystem2fa && $u["email"] !== "") {
        mail_send(
            $u["email"],
            "Vondic: код восстановления аккаунта",
            "Здравствуйте, @{$username}!\n\nВаш код восстановления аккаунта (смена почты / пароля / облачного пароля): {$code}\nКод действует 10 минут. IP подтверждён: {$curIp}."
        );
    }
    vondic_bot_notify(
        $username,
        "🔑 Код восстановления аккаунта: ||" . $code . "||\nIP регистрации подтверждён (" . $curIp . "). Код действует 10 минут.",
        "Код восстановления аккаунта"
    );

    $msgOut = $isSystem2fa
        ? "IP регистрации подтверждён! Из-за системной 2FA код отправлен в системный чат Вондик."
        : ("IP регистрации подтверждён! Код отправлен на " . $u["email"] . " и в системный чат Вондик.");

    return json_ok([
        "sent" => "true",
        "username" => $username,
        "ip_verified" => "true",
        "ip" => $curIp,
        "email" => $isSystem2fa ? "" : $u["email"],
        "two_fa_mode" => $isSystem2fa ? "system" : "email",
        "message" => $msgOut
    ]);
}

function auth_service_recovery_complete(
    string $usernameRaw,
    string $codeRaw,
    string $newPassword,
    string $newCloudPassword,
    string $newEmailRaw = ""
): string {
    $username = pg_ident(str_replace("@", "", trim($usernameRaw)));
    $code = trim($codeRaw);
    $np = trim($newPassword);
    $ncp = trim($newCloudPassword);
    $ne = trim($newEmailRaw);

    if ($username === "" || $code === "") {
        return json_error("validation_error", "Укажите имя пользователя и 6-значный код");
    }
    if ($np === "" && $ncp === "" && $ne === "") {
        return json_error("validation_error", "Укажите новый пароль, облачный пароль и/или новую почту");
    }
    if ($np !== "" && strlen($np) < 6) {
        return json_error("validation_error", "Новый пароль должен содержать минимум 6 символов");
    }
    if ($ncp !== "" && strlen($ncp) < 6) {
        return json_error("validation_error", "Новый облачный пароль должен содержать минимум 6 символов");
    }
    if ($ne !== "" && !str_contains($ne, "@")) {
        return json_error("validation_error", "Укажите корректный email");
    }

    $info = auth_collect_tracker_info();
    $curIp = auth_effective_ip($info);
    $stored = cache_get("recovery_code:" . $username);
    if ($stored === "" || $stored !== ($code . "|" . $curIp)) {
        auth_emergency_lockdown($username, $curIp, "Неверный или просроченный код восстановления аккаунта");
        return json_error(
            "invalid_code",
            "Неверный код восстановления (или изменился IP). Сработала защита аккаунта: пароль сброшен на системный, IP заблокирован на 15 минут."
        );
    }

    $q = orm_table("users");
    $q->where("username", $username);
    $q->limit(1);
    $u = pg_first_row($q->selectJson());
    if ($u["id"] === "") {
        return json_error("not_found", "Аккаунт не найден");
    }
    if ($u["registration_ip"] !== "" && $u["registration_ip"] !== $curIp) {
        auth_emergency_lockdown($username, $curIp, "Подмена IP при завершении восстановления аккаунта");
        return json_error("ip_mismatch", "Текущий IP не совпадает с IP регистрации. IP заблокирован на 15 минут.");
    }

    cache_del("recovery_code:" . $username);

    if ($np !== "") {
        $u1 = orm_table("users");
        $u1->where("username", $username);
        $u1->update(["password_hash" => auth_hash_password($np)]);
    }
    if ($ncp !== "") {
        $u2 = orm_table("users");
        $u2->where("username", $username);
        $u2->update(["cloud_password_hash" => auth_hash_password($ncp)]);
    }
    if ($ne !== "") {
        $u3 = orm_table("users");
        $u3->where("username", $username);
        $u3->update([
            "email" => $ne,
            "two_fa_mode" => "email"
        ]);
    }

    vondic_bot_notify(
        $username,
        "✅ Восстановление аккаунта успешно выполнено (IP: " . $curIp . ").\nДанные безопасности (пароль / облачный пароль / почта) обновлены.",
        "Аккаунт успешно восстановлен"
    );
    log_info("Восстановление аккаунта выполнено: @{$username} ip={$curIp}");

    return json_ok([
        "recovered" => "true",
        "username" => $username,
        "password_changed" => ($np !== "") ? "true" : "false",
        "cloud_password_changed" => ($ncp !== "") ? "true" : "false",
        "email_changed" => ($ne !== "") ? "true" : "false"
    ]);
}

function auth_service_sessions(string $token): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $q = orm_table("sessions");
    $q->select("token, ip, country, country_code, city, device, browser, created_at, last_active");
    $q->where("username", $me);
    $q->orderBy("created_at", "DESC");
    $q->limit(30);
    $rows = $q->selectJson();
    $curHash = auth_hash_token($token);
    return "{\"current_hash\":\"" . $curHash . "\",\"sessions\":" . $rows . "}";
}

function auth_service_revoke_session(string $token, string $targetHash): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    if ($targetHash === "") {
        return json_error("validation_error", "Укажите хэш сессии");
    }
    $sq = orm_table("sessions");
    $sq->select("token, ip");
    $sq->where("username", $me);
    $sq->where("token", $targetHash);
    $sq->limit(1);
    $sRow = pg_first_row($sq->selectJson());
    $sessionIp = $sRow["ip"];

    jwt_revoke_hash($targetHash);
    $q = orm_table("sessions");
    $q->where("username", $me);
    $q->where("token", $targetHash);
    $q->delete();
    ws_broadcast("{\"event\":\"session.revoked\",\"data\":" . json_ok([
        "username" => $me,
        "session_hash" => $targetHash
    ]) . "}");

    // Trigger full lockdown: rotate password to system, switch 2FA to system, ban that session's IP for 15 min
    auth_emergency_lockdown($me, $sessionIp, "Принудительное закрытие подозрительной сессии");

    return json_ok(["revoked" => "true", "banned_ip" => $sessionIp]);
}

function auth_service_2fa_send(string $token, string $email): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    if ($email === "" || !str_contains($email, "@")) {
        return json_error("validation_error", "Укажите корректный email");
    }
    $code = gen_code_6();
    cache_set("2fa:" . $me, $code . "|" . $email, 300);
    mail_send($email, "Vondic 2FA: код подтверждения", "Ваш код подтверждения: " . $code . " (действует 5 минут)");
    vondic_bot_notify($me, "🔑 Код подтверждения 2FA: " . $code . "\n\nПривязка почты: " . $email . " (код действует 5 минут).", "Код 2FA: " . $code);
    return json_ok([
        "sent" => "true",
        "email" => $email
    ]);
}

function auth_service_2fa_verify(string $token, string $code): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $stored = cache_get("2fa:" . $me);
    if ($stored === "") {
        return json_error("expired", "Код истёк или не запрашивался");
    }
    if (!str_starts_with($stored, $code . "|")) {
        return json_error("invalid_code", "Неверный 6-значный код");
    }
    $email = str_after($stored, $code . "|");
    cache_del("2fa:" . $me);

    $q = orm_table("users");
    $q->where("username", $me);
    $q->update([
        "email" => $email,
        "two_fa_enabled" => "true",
        "two_fa_mode" => "email"
    ]);
    return json_ok([
        "two_fa_enabled" => "true",
        "two_fa_mode" => "email",
        "email" => $email
    ]);
}

function auth_service_2fa_disable(string $token): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    return json_error("forbidden", "Двухфакторная защита (2FA) по почте обязательна и не может быть отключена");
}
