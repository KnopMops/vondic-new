<?php

function auth_hash_password(string $password): string {
    return argon2id_native_hash($password, "");
}

function auth_verify_password(string $password, string $storedHash): bool {
    return password_verify_hash($password, $storedHash);
}

function auth_collect_tracker_info(): array {
    $rawIp = req_client_ip();
    $geo = geoip_lookup($rawIp);
    $ip = $geo["ip"];
    if ($ip === "") {
        $ip = $rawIp;
    }
    $isRussia = $geo["is_russia"];
    $vpnWarning = "false";
    if ($isRussia === "false") {
        $vpnWarning = "true";
    }
    return [
        "ip" => $ip,
        "country" => $geo["country"],
        "country_code" => $geo["country_code"],
        "city" => $geo["city"],
        "is_russia" => $isRussia,
        "vpn_warning" => $vpnWarning,
        "device" => req_device(),
        "browser" => req_browser(),
        "user_agent" => req_user_agent()
    ];
}

function auth_hash_token(string $token): string {
    return sha256_hex($token);
}

function auth_check_session_anomaly(string $username, array $info, string $excludeToken, bool $forceSend): string {
    $newIp = $info["ip"];
    $newCc = $info["country_code"];
    if ($newIp === "") {
        return "false";
    }
    $excludeHash = "";
    if ($excludeToken !== "") {
        $excludeHash = auth_hash_token($excludeToken);
    }

    // Check if account already has any other tracked session with an IP
    $qPrev = orm_table("sessions");
    $qPrev->select("token, ip, country, country_code, city, device, browser");
    $qPrev->where("username", $username);
    $qPrev->whereNeq("ip", "");
    if ($excludeHash !== "") {
        $qPrev->whereNeq("token", $excludeHash);
    }
    $qPrev->orderBy("created_at", "DESC");
    $qPrev->limit(1);
    $prev = pg_first_row($qPrev->selectJson());
    if ($prev["token"] === "") {
        return "false";
    }

    // Check if ANY other existing session already matches BOTH this IP and country_code
    $qMatch = orm_table("sessions");
    $qMatch->select("token");
    $qMatch->where("username", $username);
    $qMatch->where("ip", $newIp);
    if ($newCc !== "") {
        $qMatch->where("country_code", $newCc);
    }
    if ($excludeHash !== "") {
        $qMatch->whereNeq("token", $excludeHash);
    }
    $qMatch->limit(1);
    $matched = pg_first_row($qMatch->selectJson());
    if ($matched["token"] !== "") {
        return "false";
    }

    // Mismatch detected! Notify user by email (throttled for /web visits, always sent on login)
    $throttleKey = "sec_alert:" . $username . ":" . $newIp . ":" . $newCc;
    if ($forceSend || cache_get($throttleKey) === "") {
        cache_set($throttleKey, "1", 3600);
        $uq = orm_table("users");
        $uq->select("email");
        $uq->where("username", $username);
        $uq->limit(1);
        $uRow = pg_first_row($uq->selectJson());
        $email = $uRow["email"];

        $msg = "Внимание! Возможно, ваш аккаунт @" . $username . " был взломан.\n\n"
            . "Зафиксирован вход с нового IP-адреса или страны, не совпадающих с вашими другими сессиями:\n"
            . "IP-адрес: " . $newIp . "\n"
            . "Страна и город: " . $info["country"] . ", " . $info["city"] . " (" . $newCc . ")\n"
            . "Устройство: " . $info["device"] . "\n"
            . "Браузер: " . $info["browser"] . "\n"
            . "Предыдущая сессия: " . $prev["ip"] . " (" . $prev["country"] . ", " . $prev["city"] . ")\n\n"
            . "Если это были не вы, немедленно смените пароль и завершите неизвестные сессии в Настройках Vondic.";

        if ($email !== "") {
            mail_send($email, "Vondic Безопасность: возможен взлом аккаунта @" . $username, $msg);
        } else {
            echo "[vondic-security] Аномальный вход @" . $username . " | IP=" . $newIp . " (" . $info["country"] . ", " . $info["city"] . ") | Почта не привязана\n";
        }

        // Also alert in system bot Vondic on /web session anomaly (login sends its own message with exact new sessionHash)
        if (!$forceSend && $excludeHash !== "") {
            $locTxt = $info["city"];
            if ($info["country"] !== "") {
                $locTxt = ($locTxt !== "") ? ($locTxt . ", " . $info["country"]) : $info["country"];
            }
            if ($locTxt === "") {
                $locTxt = "Не определено";
            }
            $botAlert = "⚠️ Внимание! Возможно, ваш аккаунт @" . $username . " был взломан!\n\n"
                . "Зафиксирована активность с нового IP или страны:\n"
                . "IP-адрес: " . $newIp . "\n"
                . "Локация: " . $locTxt . "\n"
                . "Устройство: " . $info["device"] . " · " . $info["browser"] . "\n\n"
                . "[bot_ui:{\"inline\":[[{\"text\":\"Это я\",\"callback_data\":\"sec_confirm:" . $excludeHash . "\",\"style\":\"success\"},{\"text\":\"Закрыть сессию\",\"callback_data\":\"sec_revoke:" . $excludeHash . "\",\"style\":\"danger\"}]]}]";
            vondic_bot_notify($username, $botAlert, "⚠️ Возможен взлом аккаунта (IP " . $newIp . ")");
        }
    }
    return "true";
}

function auth_issue_token_with_info(string $userId, string $username, array $info): string {
    // 10-year persistent session (Telegram-style, stored as SHA-256 hash in PostgreSQL!)
    $token = jwt_create($userId, $username, 315360000);
    $tokenHash = auth_hash_token($token);
    $now = now_ms();
    $ins = orm_table("sessions");
    $ins->insert([
        "token" => $tokenHash,
        "user_id" => $userId,
        "username" => $username,
        "device" => $info["device"],
        "browser" => $info["browser"],
        "user_agent" => $info["user_agent"],
        "ip" => $info["ip"],
        "country" => $info["country"],
        "country_code" => $info["country_code"],
        "city" => $info["city"],
        "created_at" => $now,
        "last_active" => $now
    ]);
    // Cache active session in Redis for instant zero-latency auth lookup
    rcache_set("sess:" . $tokenHash, $username, 3600);
    return $token;
}

function auth_issue_token(string $userId, string $username): string {
    $info = auth_collect_tracker_info();
    return auth_issue_token_with_info($userId, $username, $info);
}

function auth_user_is_banned(string $username): bool {
    if ($username === "") {
        return false;
    }
    $cached = rcache_get("user_banned:" . $username);
    if ($cached === "1") {
        return true;
    }
    if ($cached === "0") {
        return false;
    }
    $uq = orm_table("users");
    $uq->select("is_banned");
    $uq->where("username", $username);
    $uq->limit(1);
    $u = pg_first_row($uq->selectJson());
    $banned = ($u["is_banned"] === "t" || $u["is_banned"] === "true");
    rcache_set("user_banned:" . $username, $banned ? "1" : "0", 120);
    return $banned;
}

function auth_get_user(string $token): string {
    if ($token === "" || jwt_is_revoked($token)) {
        return "";
    }
    $tokenHash = auth_hash_token($token);
    if (rcache_get("revoked:" . $tokenHash) === "1") {
        return "";
    }
    // Fast-path: Redis session cache (0.1ms, zero PostgreSQL round-trip)
    $cachedUser = rcache_get("sess:" . $tokenHash);
    if ($cachedUser !== "") {
        if (auth_user_is_banned($cachedUser)) {
            return "";
        }
        return $cachedUser;
    }
    $claims = jwt_parse($token);
    $uname = $claims["username"];
    if ($uname === "") {
        return "";
    }
    // Verify session still exists in PostgreSQL (survives restarts & 24h LRU expiry)
    $sq = orm_table("sessions");
    $sq->select("token");
    $sq->where("token", $tokenHash);
    $sq->limit(1);
    $sRow = pg_first_row($sq->selectJson());
    if ($sRow["token"] === "") {
        return "";
    }
    if (auth_user_is_banned($uname)) {
        return "";
    }
    $cacheTtl = 3600;
    if (isset($claims["exp"]) && intval($claims["exp"]) > 0) {
        $remSec = intval((intval($claims["exp"]) - now_ms()) / 1000);
        if ($remSec <= 0) {
            return "";
        }
        if ($remSec < $cacheTtl) {
            $cacheTtl = $remSec;
        }
    }
    rcache_set("sess:" . $tokenHash, $uname, $cacheTtl);
    return $uname;
}

function auth_revoke_token(string $token): void {
    $tokenHash = auth_hash_token($token);
    jwt_revoke($token);
    rcache_del("sess:" . $tokenHash);
    rcache_set("revoked:" . $tokenHash, "1", 86400);
    $q = orm_table("sessions");
    $q->where("token", $tokenHash);
    $q->delete();
}

function vproto_key(): string {
    return env_get("VPROTO_MASTER_KEY");
}

// NestJS-style reusable Auth Guard helper
function guard_auth(Request $req): string {
    return auth_get_user($req->token());
}
