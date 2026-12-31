<?php

// =============================================================================
// 1. TOTP (RFC 6238 HMAC-SHA1 via PostgreSQL pgcrypto) — Google Auth / 1Password
// =============================================================================

function totp_hex_digit(string $ch): int {
    $low = strtolower($ch);
    if ($low === "0") { return 0; }
    if ($low === "1") { return 1; }
    if ($low === "2") { return 2; }
    if ($low === "3") { return 3; }
    if ($low === "4") { return 4; }
    if ($low === "5") { return 5; }
    if ($low === "6") { return 6; }
    if ($low === "7") { return 7; }
    if ($low === "8") { return 8; }
    if ($low === "9") { return 9; }
    if ($low === "a") { return 10; }
    if ($low === "b") { return 11; }
    if ($low === "c") { return 12; }
    if ($low === "d") { return 13; }
    if ($low === "e") { return 14; }
    if ($low === "f") { return 15; }
    return 0;
}

function totp_hex40_to_base32(string $hex40): string {
    $alpha = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
    $out = "";
    for ($g = 0; $g < 8; $g++) {
        $chunk = substr($hex40, $g * 5, 5);
        $v = 0;
        for ($i = 0; $i < 5; $i++) {
            $v = ($v * 16) + totp_hex_digit(substr($chunk, $i, 1));
        }
        $c0 = ($v / 32768) % 32;
        $c1 = ($v / 1024) % 32;
        $c2 = ($v / 32) % 32;
        $c3 = $v % 32;
        $out .= substr($alpha, $c0, 1) . substr($alpha, $c1, 1) . substr($alpha, $c2, 1) . substr($alpha, $c3, 1);
    }
    return $out;
}

function totp_verify_stored_secret(string $storedSecret, string $codeRaw): bool {
    $code = trim($codeRaw);
    if (strlen($code) !== 6) {
        return false;
    }
    $sep = strpos($storedSecret, "|");
    if ($sep <= 0) {
        return false;
    }
    $hexKey = substr($storedSecret, $sep + 1);
    if (strlen($hexKey) !== 40) {
        return false;
    }
    // Check T-1, T, T+1 (30-second window tolerance) using standard RFC 6238 HMAC-SHA1 in pgcrypto
    $offsets = ["-1", "0", "1"];
    foreach ($offsets as $off) {
        $row = pg_first_row(pg_exec_params(
            "WITH h AS ("
            . "  SELECT hmac(decode(lpad(to_hex((floor(extract(epoch from now())/30)::bigint) + ($2)::bigint), 16, '0'), 'hex'), decode($1, 'hex'), 'sha1') AS d"
            . "), o AS ("
            . "  SELECT (get_byte(d, 19) & 15) AS pos, d FROM h"
            . ") "
            . "SELECT lpad(("
            . "  (((get_byte(d, pos) & 127) << 24) | ((get_byte(d, pos + 1) & 255) << 16) | ((get_byte(d, pos + 2) & 255) << 8) | (get_byte(d, pos + 3) & 255)) % 1000000"
            . ")::text, 6, '0') AS code FROM o",
            [$hexKey, $off]
        ));
        if ($row["code"] !== "" && $row["code"] === $code) {
            return true;
        }
    }
    return false;
}

function auth_service_totp_setup(string $token): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $hex40 = substr(sha256_hex(gen_id("totp") . ":" . $me . ":" . to_string(now_ms()) . ":" . jwt_secret()), 0, 40);
    $base32 = totp_hex40_to_base32($hex40);
    $stored = $base32 . "|" . $hex40;
    cache_set("totp_pending:" . $me, $stored, 600);
    $otpauth = "otpauth://totp/Vondic:@" . $me . "?secret=" . $base32 . "&issuer=Vondic&algorithm=SHA1&digits=6&period=30";
    return json_ok([
        "secret" => $base32,
        "otpauth_uri" => $otpauth,
        "username" => $me
    ]);
}

function auth_service_totp_enable(string $token, string $code): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $pending = cache_get("totp_pending:" . $me);
    if ($pending === "") {
        return json_error("expired", "Сначала запросите QR-код настройки TOTP");
    }
    if (!totp_verify_stored_secret($pending, $code)) {
        return json_error("invalid_code", "Неверный 6-значный код из приложения-аутентификатора");
    }
    $u = orm_table("users");
    $u->where("username", $me);
    $u->update([
        "totp_secret" => $pending,
        "totp_enabled" => "true"
    ]);
    cache_del("totp_pending:" . $me);
    vondic_bot_notify($me, "🔐 Включён TOTP-аутентификатор (Google Authenticator / 1Password) для вашего аккаунта.", "Включён TOTP-аутентификатор");
    return json_ok(["totp_enabled" => "true"]);
}

function auth_service_totp_disable(string $token, string $code): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $uq = orm_table("users");
    $uq->select("totp_secret, totp_enabled");
    $uq->where("username", $me);
    $uq->limit(1);
    $uRow = pg_first_row($uq->selectJson());
    if ($uRow["totp_enabled"] === "t" || $uRow["totp_enabled"] === "true") {
        if ($code !== "" && !totp_verify_stored_secret($uRow["totp_secret"], $code)) {
            return json_error("invalid_code", "Неверный код аутентификатора");
        }
    }
    $u = orm_table("users");
    $u->where("username", $me);
    $u->update([
        "totp_secret" => "",
        "totp_enabled" => "false"
    ]);
    vondic_bot_notify($me, "⚠️ TOTP-аутентификатор отключён для вашего аккаунта.", "TOTP отключён");
    return json_ok(["totp_enabled" => "false"]);
}

function auth_service_totp_status(string $token): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $uq = orm_table("users");
    $uq->select("totp_enabled");
    $uq->where("username", $me);
    $uq->limit(1);
    $row = pg_first_row($uq->selectJson());
    $on = ($row["totp_enabled"] === "t" || $row["totp_enabled"] === "true") ? "true" : "false";
    return json_ok(["totp_enabled" => $on]);
}

// =============================================================================
// 2. Passkeys (WebAuthn / FIDO2)
// =============================================================================

function auth_service_passkey_reg_options(string $token): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $uq = orm_table("users");
    $uq->select("id, username, display_name");
    $uq->where("username", $me);
    $uq->limit(1);
    $u = pg_first_row($uq->selectJson());
    // 32 hex chars (divisible by 4, all in base64url alphabet) round-trip cleanly through WebAuthn base64url!
    $challenge = substr(sha256_hex(gen_id("pkreg") . ":" . $me . ":" . to_string(now_ms())), 0, 32);
    cache_set("pk_reg_ch:" . $me, $challenge, 300);
    return json_ok([
        "challenge" => $challenge,
        "user_id" => $u["id"],
        "username" => $me,
        "display_name" => ($u["display_name"] !== "") ? $u["display_name"] : $me,
        "rp_name" => "Vondic"
    ]);
}

function auth_service_passkey_reg_verify(
    string $token,
    string $credentialId,
    string $publicKey,
    string $clientDataJsonText,
    string $deviceName = "Passkey"
): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $expectedCh = cache_get("pk_reg_ch:" . $me);
    if ($expectedCh === "") {
        return json_error("expired", "Challenge регистрации истёк, попробуйте снова");
    }
    if (!str_contains($clientDataJsonText, $expectedCh) || !str_contains($clientDataJsonText, "webauthn.create")) {
        return json_error("invalid_challenge", "Проверка WebAuthn challenge не пройдена");
    }
    cache_del("pk_reg_ch:" . $me);

    $cid = trim($credentialId);
    if ($cid === "") {
        return json_error("validation_error", "Отсутствует credential_id");
    }
    $id = gen_id("pk");
    $safeName = sanitize_text($deviceName);
    if ($safeName === "") {
        $safeName = req_device() . " · " . req_browser();
    }
    $now = now_ms();
    $ins = orm_table("webauthn_credentials");
    $ins->insert([
        "id" => $id,
        "username" => $me,
        "credential_id" => $cid,
        "public_key" => $publicKey,
        "device_name" => $safeName,
        "sign_count" => "0",
        "created_at" => $now,
        "last_used" => $now
    ]);
    vondic_bot_notify($me, "🔑 Добавлен новый Passkey («" . $safeName . "») для входа без пароля.", "Добавлен Passkey");
    return json_created([
        "id" => $id,
        "credential_id" => $cid,
        "device_name" => $safeName,
        "created_at" => $now
    ]);
}

function auth_service_passkey_list(string $token): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $q = orm_table("webauthn_credentials");
    $q->select("id, credential_id, device_name, created_at, last_used");
    $q->where("username", $me);
    $q->orderBy("created_at", "DESC");
    $q->limit(20);
    return $q->selectJson();
}

function auth_service_passkey_delete(string $token, string $passkeyId): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $d = orm_table("webauthn_credentials");
    $d->where("id", $passkeyId);
    $d->where("username", $me);
    $d->delete();
    return json_ok(["id" => $passkeyId, "deleted" => "true"]);
}

function auth_service_passkey_login_options(string $usernameRaw = ""): string {
    $uname = pg_ident(str_replace("@", "", trim($usernameRaw)));
    $chId = gen_id("pkch");
    $challenge = substr(sha256_hex($chId . ":" . to_string(now_ms()) . ":" . jwt_secret()), 0, 32);
    cache_set("pk_login_ch:" . $chId, $challenge, 300);

    $credsJson = "[]";
    if ($uname !== "") {
        $q = orm_table("webauthn_credentials");
        $q->select("credential_id");
        $q->where("username", $uname);
        $q->limit(20);
        $credsJson = $q->selectJson();
    }
    return "{\"challenge_id\":\"" . $chId . "\",\"challenge\":\"" . $challenge . "\",\"credentials\":" . $credsJson . "}";
}

function auth_service_passkey_login_verify(
    string $challengeId,
    string $credentialId,
    string $clientDataJsonText
): string {
    $expectedCh = cache_get("pk_login_ch:" . trim($challengeId));
    if ($expectedCh === "") {
        return json_error("expired", "Сессия входа по Passkey истекла");
    }
    cache_del("pk_login_ch:" . trim($challengeId));

    if (!str_contains($clientDataJsonText, $expectedCh) || !str_contains($clientDataJsonText, "webauthn.get")) {
        return json_error("invalid_challenge", "Недействительный WebAuthn challenge");
    }

    $q = orm_table("webauthn_credentials");
    $q->where("credential_id", trim($credentialId));
    $q->limit(1);
    $cred = pg_first_row($q->selectJson());
    if ($cred["id"] === "") {
        return json_error("not_found", "Passkey не зарегистрирован в Vondic");
    }
    $username = $cred["username"];
    $uq = orm_table("users");
    $uq->where("username", $username);
    $uq->limit(1);
    $user = pg_first_row($uq->selectJson());
    if ($user["id"] === "") {
        return json_error("not_found", "Аккаунт не найден");
    }

    $cu = orm_table("webauthn_credentials");
    $cu->where("id", $cred["id"]);
    $cu->update(["last_used" => now_ms()]);

    $info = auth_collect_tracker_info();
    $token = auth_issue_token_with_info($user["id"], $username, $info);
    vondic_bot_notify($username, "🔑 Выполнен вход по Passkey («" . $cred["device_name"] . "»).\nIP: " . auth_effective_ip($info), "Вход по Passkey");
    return json_ok([
        "id" => $user["id"],
        "username" => $username,
        "token" => $token,
        "setup_complete" => ($user["setup_complete"] === "t" || $user["setup_complete"] === "true") ? "true" : "false"
    ]);
}

// =============================================================================
// 3. QR-Code Login from Another Authorized Device
// =============================================================================

function auth_service_qr_create(): string {
    $now = now_ms();
    // Purge old expired QR sessions
    $del = orm_table("qr_login_sessions");
    $del->whereLt("expires_at", $now);
    $del->delete();

    $qid = gen_id("qr");
    $secret = substr(sha256_hex($qid . ":" . to_string($now) . ":" . jwt_secret()), 0, 24);
    $exp = $now + 180000;
    $info = auth_collect_tracker_info();
    $devLabel = $info["device"] . " · " . $info["browser"] . " (" . $info["ip"] . ")";
    $ins = orm_table("qr_login_sessions");
    $ins->insert([
        "id" => $qid,
        "secret" => $secret,
        "status" => "pending",
        "username" => "",
        "token" => "",
        "device_info" => $devLabel,
        "expires_at" => $exp,
        "created_at" => $now
    ]);
    $payload = "vondic://qr/" . $qid . ":" . $secret;
    return json_created([
        "qr_id" => $qid,
        "secret" => $secret,
        "qr_payload" => $payload,
        "expires_at" => $exp
    ]);
}

function auth_service_qr_status(string $qrId, string $secret): string {
    if ($qrId === "" || $secret === "") {
        return json_error("validation_error", "Укажите qr_id и secret");
    }
    $q = orm_table("qr_login_sessions");
    $q->where("id", $qrId);
    $q->where("secret", $secret);
    $q->limit(1);
    $row = pg_first_row($q->selectJson());
    if ($row["id"] === "") {
        return json_ok(["status" => "expired"]);
    }
    if (to_int($row["expires_at"]) < now_ms()) {
        return json_ok(["status" => "expired"]);
    }
    if ($row["status"] === "approved" && $row["token"] !== "") {
        $tok = $row["token"];
        $uname = $row["username"];
        // Clear token so it can only be claimed once!
        $u = orm_table("qr_login_sessions");
        $u->where("id", $qrId);
        $u->update(["token" => "", "status" => "claimed"]);
        return json_ok([
            "status" => "approved",
            "username" => $uname,
            "token" => $tok
        ]);
    }
    return json_ok(["status" => $row["status"]]);
}

function auth_service_qr_approve(string $userToken, string $qrCodeRaw): string {
    $me = auth_get_user($userToken);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $raw = trim($qrCodeRaw);
    if (str_starts_with($raw, "vondic://qr/")) {
        $raw = str_after($raw, "vondic://qr/");
    }
    $sep = strpos($raw, ":");
    if ($sep <= 0) {
        return json_error("validation_error", "Неверный формат QR-кода (ожидается qr_id:secret)");
    }
    $qrId = trim(substr($raw, 0, $sep));
    $secret = trim(substr($raw, $sep + 1));

    $q = orm_table("qr_login_sessions");
    $q->where("id", $qrId);
    $q->where("secret", $secret);
    $q->limit(1);
    $row = pg_first_row($q->selectJson());
    if ($row["id"] === "" || to_int($row["expires_at"]) < now_ms()) {
        return json_error("expired", "QR-код истёк или недействителен");
    }
    if ($row["status"] !== "pending") {
        return json_error("already_used", "QR-код уже был использован");
    }

    $uq = orm_table("users");
    $uq->select("id, username");
    $uq->where("username", $me);
    $uq->limit(1);
    $user = pg_first_row($uq->selectJson());
    $info = auth_collect_tracker_info();
    $newToken = auth_issue_token_with_info($user["id"], $me, $info);

    $u = orm_table("qr_login_sessions");
    $u->where("id", $qrId);
    $u->update([
        "status" => "approved",
        "username" => $me,
        "token" => $newToken
    ]);

    ws_broadcast("{\"event\":\"auth.qr_approved\",\"data\":" . json_ok([
        "qr_id" => $qrId,
        "username" => $me
    ]) . "}");
    vondic_bot_notify($me, "📱 Подтверждён QR-вход на новом устройстве: " . $row["device_info"], "QR-вход подтверждён");
    return json_ok(["approved" => "true", "device_info" => $row["device_info"]]);
}
