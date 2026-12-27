<?php

function oauth_register_client(Request $req): string {
    $name = trim($req->param("name"));
    $redirectUri = trim($req->param("redirect_uri"));
    if ($name === "" || $redirectUri === "") {
        return json_error("validation_error", "name and redirect_uri are required");
    }

    $clientId = gen_id("vapp");
    $clientSecret = hash_str($clientId . "_" . now_ms() . "_secret");

    $clients = new Store("oauth_clients");
    $clients->set($clientId, json_encode([
        "client_id" => $clientId,
        "client_secret" => $clientSecret,
        "name" => $name,
        "redirect_uri" => $redirectUri
    ]));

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
        return json_error("unauthorized", "Login to Vondic first");
    }

    $clients = new Store("oauth_clients");
    $rawClient = $clients->get($clientId);
    if ($rawClient === "") {
        return json_error("invalid_client", "Unknown client_id");
    }

    $code = gen_id("vcode");
    cache_set("oauth_code:" . $code, json_encode([
        "client_id" => $clientId,
        "username" => $username
    ]), 60);

    $client = json_decode($rawClient);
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

    $clients = new Store("oauth_clients");
    $rawClient = $clients->get($clientId);
    if ($rawClient === "") {
        return json_error("invalid_client", "Unknown client_id");
    }
    $client = json_decode($rawClient);
    if ($client["client_secret"] !== $clientSecret) {
        return json_error("invalid_client", "Wrong client_secret");
    }

    $rawCode = cache_get("oauth_code:" . $code);
    if ($rawCode === "") {
        return json_error("invalid_grant", "Authorization code expired or used");
    }
    cache_del("oauth_code:" . $code);

    $grant = json_decode($rawCode);
    if ($grant["client_id"] !== $clientId) {
        return json_error("invalid_grant", "Code does not belong to this client");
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
        return json_error("unauthorized", "Invalid access_token");
    }
    $users = new Store("users");
    $raw = $users->get($username);
    if ($raw === "") {
        return json_ok(["username" => $username]);
    }
    $u = json_decode($raw);
    return json_ok([
        "id" => $u["id"],
        "username" => $u["username"],
        "display_name" => $u["display_name"]
    ]);
}
