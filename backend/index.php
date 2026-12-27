<?php

require_once "lib/vphp_framework/vphp.php";
require_once "migrations.php";
require_once "auth.php";
require_once "oauth.php";

function handle(string $method, string $path, string $body): string {
    $req = new Request($method, $path, $body);

    if (route_is($req, "GET", "/")) {
        return html_page(cfg("title"), "<h1>Hello World — " . cfg("title") . "</h1>");
    }

    // Core Auth (JWT + Argon2id)
    if (route_is($req, "POST", "/api/auth/register")) {
        return auth_handle_register($req);
    }
    if (route_is($req, "POST", "/api/auth/login")) {
        return auth_handle_login($req);
    }
    if (route_is($req, "GET", "/api/auth/me")) {
        return auth_handle_me($req);
    }
    if (route_is($req, "POST", "/api/auth/logout")) {
        return auth_handle_logout($req);
    }

    // OAuth 2.0 Provider (Unified SSO for Vondic & third-party sites)
    if (route_is($req, "POST", "/oauth/clients")) {
        return oauth_register_client($req);
    }
    if (route_is($req, "GET", "/oauth/authorize")) {
        return oauth_authorize($req);
    }
    if (route_is($req, "POST", "/oauth/token")) {
        return oauth_exchange_token($req);
    }
    if (route_is($req, "GET", "/oauth/userinfo")) {
        return oauth_userinfo($req);
    }

    return json_not_found($method, $path);
}

env_load(".env");
$pgOk = pg_init_from_env();
if ($pgOk) {
    echo "[vondic] Подключено к PostgreSQL\n";
    db_migrate();
} else {
    echo "[vondic] PostgreSQL недоступен, работаем на встроенном Store + LRU кэше\n";
}

$port = env_int("APP_PORT");
if ($port === 0) {
    $port = cfg_int("port");
}
vphp_http_serve($port, "handle");
