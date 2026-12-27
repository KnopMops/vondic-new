<?php

function oauth_register_client(Request $req): string {
    $name = trim($req->param("name"));
    $redirectUri = trim($req->param("redirect_uri"));
    if ($name === "" || $redirectUri === "") {
        return json_error("validation_error", "Укажите название приложения (name) и redirect_uri");
    }

    $clientId = gen_id("vapp");
    $clientSecret = hash_str($clientId . "_" . now_ms() . "_secret");

    $ins = orm_table("oauth_clients");
    $ins->insert([
        "client_id" => $clientId,
        "client_secret" => $clientSecret,
        "name" => $name,
        "redirect_uri" => $redirectUri,
        "created_at" => now_ms()
    ]);

    return json_created([
        "client_id" => $clientId,
        "client_secret" => $clientSecret,
        "name" => $name,
        "redirect_uri" => $redirectUri
    ]);
}

function oauth_authorize(Request $req): string {
    $clientId = $req->query("client_id");
    $token = $req->query("token");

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

function oauth_exchange_token(Request $req): string {
    $code = $req->param("code");
    $clientId = $req->param("client_id");
    $clientSecret = $req->param("client_secret");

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

function oauth_userinfo(Request $req): string {
    $token = $req->query("token");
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
        "id" => $u["id"],
        "username" => $u["username"],
        "display_name" => $u["display_name"]
    ]);
}
