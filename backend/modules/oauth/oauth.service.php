<?php

function oauth_service_register_client(string $name, string $redirectUri, string $owner = ""): string {
    $safeName = sanitize_text($name);
    $safeUri = safe_url($redirectUri);
    if ($safeName === "" || $safeUri === "") {
        return json_error("validation_error", "Укажите название приложения и корректный redirect_uri (https:// или http://)");
    }

    $clientId = gen_id("vapp");
    $clientSecret = "sec_" . hash_str($clientId . "_" . now_ms() . "_secret");
    $apiKey = "vkey_" . sha256_hex($clientId . "_" . $clientSecret . "_" . now_ms());

    $ins = orm_table("oauth_clients");
    $ins->insert([
        "client_id" => $clientId,
        "client_secret" => $clientSecret,
        "api_key" => $apiKey,
        "owner" => $owner,
        "name" => $safeName,
        "redirect_uri" => $safeUri,
        "created_at" => now_ms()
    ]);

    return json_created([
        "client_id" => $clientId,
        "client_secret" => $clientSecret,
        "api_key" => $apiKey,
        "owner" => $owner,
        "name" => $safeName,
        "redirect_uri" => $safeUri
    ]);
}

function oauth_service_create_app(string $token, string $name, string $redirectUri): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    return oauth_service_register_client($name, $redirectUri, $me);
}

function oauth_service_list_apps(string $token): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $q = orm_table("oauth_clients");
    $q->select("client_id, client_secret, api_key, name, redirect_uri, owner, created_at");
    $q->where("owner", $me);
    $q->orderBy("created_at", "DESC");
    $q->limit(30);
    return $q->selectJson();
}

function oauth_service_delete_app(string $token, string $clientId): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $q = orm_table("oauth_clients");
    $q->select("api_key");
    $q->where("client_id", $clientId);
    $q->where("owner", $me);
    $q->limit(1);
    $row = pg_first_row($q->selectJson());
    if ($row["api_key"] !== "") {
        cache_del("apikey:" . sha256_hex($row["api_key"]));
    }
    $d = orm_table("oauth_clients");
    $d->where("client_id", $clientId);
    $d->where("owner", $me);
    $d->delete();
    return json_ok(["deleted" => "true", "client_id" => $clientId]);
}

function oauth_service_get_api_key(string $token, bool $regenerate = false): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $q = orm_table("users");
    $q->select("api_key");
    $q->where("username", $me);
    $q->limit(1);
    $row = pg_first_row($q->selectJson());
    $current = $row["api_key"];

    if ($current === "" || $regenerate) {
        if ($current !== "") {
            cache_del("apikey:" . sha256_hex($current));
        }
        $current = "vkey_" . sha256_hex("user_" . $me . "_" . now_ms() . "_" . gen_id("k"));
        $u = orm_table("users");
        $u->where("username", $me);
        $u->update(["api_key" => $current]);
    }
    return json_ok(["api_key" => $current, "username" => $me]);
}

function oauth_verify_api_key(string $apiKey): bool {
    if ($apiKey === "") {
        return false;
    }
    $ck = "apikey:" . sha256_hex($apiKey);
    if (cache_get($ck) === "1") {
        return true;
    }
    $q = orm_table("oauth_clients");
    $q->select("client_id");
    $q->where("api_key", $apiKey);
    $q->limit(1);
    $row = pg_first_row($q->selectJson());
    if ($row["client_id"] !== "") {
        cache_set($ck, "1", 60);
        return true;
    }
    $uq = orm_table("users");
    $uq->select("username");
    $uq->where("api_key", $apiKey);
    $uq->limit(1);
    $urow = pg_first_row($uq->selectJson());
    if ($urow["username"] !== "") {
        cache_set($ck, "1", 60);
        return true;
    }
    return false;
}

function oauth_service_authorize(string $clientId, string $token): string {
    $username = auth_get_user($token);
    if ($username === "") {
        return json_error("unauthorized", "Сначала выполните вход в аккаунт Vondic");
    }

    $q = orm_table("oauth_clients");
    $q->where("client_id", $clientId);
    $q->limit(1);
    $client = pg_first_row($q->selectJson());
    if ($client["client_id"] === "") {
        return json_error("invalid_client", "Неизвестный client_id");
    }

    $code = gen_id("vcode");
    cache_set("oauth_code:" . $code, json_encode([
        "client_id" => $clientId,
        "username" => $username
    ]), 60);

    return json_ok([
        "code" => $code,
        "redirect_uri" => $client["redirect_uri"] . "?code=" . $code,
        "expires_in" => "60"
    ]);
}

function oauth_service_exchange_token(string $code, string $clientId, string $clientSecret): string {
    $q = orm_table("oauth_clients");
    $q->where("client_id", $clientId);
    $q->limit(1);
    $client = pg_first_row($q->selectJson());
    if ($client["client_id"] === "") {
        return json_error("invalid_client", "Неизвестный client_id");
    }
    if ($client["client_secret"] !== $clientSecret) {
        return json_error("invalid_client", "Неверный client_secret");
    }

    $rawCode = cache_get("oauth_code:" . $code);
    if ($rawCode === "") {
        return json_error("invalid_grant", "Код авторизации истёк или уже использован");
    }
    cache_del("oauth_code:" . $code);

    $grant = json_decode($rawCode);
    if ($grant["client_id"] !== $clientId) {
        return json_error("invalid_grant", "Код авторизации выдан другому приложению");
    }

    $username = $grant["username"];
    $accessToken = auth_issue_token("oauth_" . $username, $username);
    return json_ok([
        "token_type" => "Bearer",
        "access_token" => $accessToken,
        "expires_in" => "86400",
        "scope" => "profile"
    ]);
}

function oauth_service_userinfo(string $token): string {
    $username = auth_get_user($token);
    if ($username === "") {
        return json_error("unauthorized", "Недействительный access_token");
    }
    $q = orm_table("users");
    $q->where("username", $username);
    $q->limit(1);
    $u = pg_first_row($q->selectJson());
    if ($u["id"] === "") {
        return json_ok(["username" => $username]);
    }
    return json_ok([
        "authenticated" => "true",
        "id" => $u["id"],
        "username" => $u["username"],
        "display_name" => $u["display_name"],
        "avatar_url" => $u["avatar_url"]
    ]);
}
