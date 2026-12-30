<?php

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

    $safeDisplay = sanitize_text($display) ?? $cleanUser;
    $uid = gen_id("usr");
    $hash = auth_hash_password($password);
    $ins = orm_table("users");
    $ins->insert([
        "id" => $uid,
        "username" => $cleanUser,
        "display_name" => $safeDisplay,
        "password_hash" => $hash,
        "setup_complete" => "false",
        "created_at" => now_ms()
    ]);

    $token = auth_issue_token($uid, $cleanUser);
    log_info("Регистрация нового пользователя @{$cleanUser} (ip=" . req_client_ip() . ")");
    return json_created([
        "id" => $uid,
        "username" => $cleanUser,
        "token" => $token,
        "setup_complete" => "false"
    ]);
}

function auth_service_login(string $username, string $password, string $twoFaCode = ""): string {
    $ip = req_client_ip();
    $bfKey = "login_fail:" . $ip . ":" . strtolower($username);
    $fails = to_int(cache_get($bfKey));
    if ($fails >= 10) {
        log_security("Брутфорс входа заблокирован: user=@{$username} ip={$ip}");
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

    if (!auth_verify_password($password, $user["password_hash"])) {
        cache_set($bfKey, to_string($fails + 1), 300);
        log_security("Неверный пароль при входе: user=@{$username} ip={$ip}");
        return json_error("invalid_credentials", "Неверный пароль");
    }

    // Enforce 2FA email code if enabled on account!
    $has2fa = ($user["two_fa_enabled"] === "t" || $user["two_fa_enabled"] === "true") && $user["email"] !== "";
    if ($has2fa) {
        $cleanCode = trim($twoFaCode);
        if ($cleanCode === "") {
            $code = gen_code_6();
            cache_set("login_2fa:" . $username, $code, 300);
            $uEmail = $user["email"];
            mail_send(
                $uEmail,
                "Vondic: код для входа в аккаунт",
                "Здравствуйте, @{$username}!\n\nВаш 6-значный код для входа в Vondic: {$code}\nКод действует 5 минут. IP входа: {$ip}."
            );
            vondic_bot_notify(
                $username,
                "🔑 Код для входа в аккаунт Vondic: " . $code . "\n\nНикому не сообщайте этот код. Он действует 5 минут.\nIP входа: " . $ip,
                "Код для входа в Vondic: " . $code
            );
            return json_ok([
                "requires_2fa" => "true",
                "username" => $username,
                "email" => $uEmail,
                "message" => "Код отправлен на {$uEmail} и в системный чат Вондик"
            ]);
        }
        $expected = cache_get("login_2fa:" . $username);
        if ($expected === "" || $expected !== $cleanCode) {
            cache_set($bfKey, to_string($fails + 1), 300);
            log_security("Неверный 2FA-код при входе: user=@{$username} ip={$ip}");
            return json_error("invalid_2fa_code", "Неверный или истёкший 6-значный код 2FA");
        }
        cache_del("login_2fa:" . $username);
    }

    cache_del($bfKey);
    // Tracker on login: IP, GeoIP (country/city), device, browser + cross-session anomaly check
    $info = auth_collect_tracker_info();
    $securityAlert = auth_check_session_anomaly($username, $info, "", true);
    $token = auth_issue_token_with_info($user["id"], $username, $info);

    $locText = $info["city"];
    if ($info["country"] !== "") {
        $locText = ($locText !== "") ? ($locText . ", " . $info["country"]) : $info["country"];
    }
    if ($locText === "") {
        $locText = "Не определено";
    }
    $loginMsg = "🔐 Выполнен вход в ваш аккаунт Vondic\n\n"
        . "Устройство: " . $info["device"] . " · " . $info["browser"] . "\n"
        . "IP-адрес: " . $info["ip"] . "\n"
        . "Локация: " . $locText;
    if ($securityAlert === "true") {
        $loginMsg .= "\n\n⚠️ Обнаружен вход с нового IP или страны! Если это были не вы, срочно завершите сессию в Настройках → Приватность и 2FA.";
    }
    vondic_bot_notify($username, $loginMsg, "Новый вход в аккаунт (" . $info["device"] . ", " . $info["ip"] . ")");

    log_info("Вход выполнен: @{$username} ip=" . $info["ip"] . " (" . $info["device"] . " / " . $info["browser"] . ")");
    $done = ($user["setup_complete"] === "t" || $user["setup_complete"] === "true") ? "true" : "false";
    $vpnMsg = ($info["vpn_warning"] === "true") ? "Отключите VPN для корректной работы Vondic" : "";
    return json_ok([
        "id" => $user["id"],
        "username" => $username,
        "token" => $token,
        "setup_complete" => $done,
        "ip" => $info["ip"],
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
    jwt_revoke_hash($targetHash);
    $q = orm_table("sessions");
    $q->where("username", $me);
    $q->where("token", $targetHash);
    $q->delete();
    return json_ok(["revoked" => "true"]);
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
        "two_fa_enabled" => "true"
    ]);
    return json_ok([
        "two_fa_enabled" => "true",
        "email" => $email
    ]);
}

function auth_service_2fa_disable(string $token): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $q = orm_table("users");
    $q->where("username", $me);
    $q->update(["two_fa_enabled" => "false"]);
    return json_ok(["two_fa_enabled" => "false"]);
}
