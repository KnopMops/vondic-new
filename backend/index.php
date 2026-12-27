<?php

// Framework
require_once "lib/vphp_framework/vphp.php";

// Database
require_once "database/migrations.php";

// Models
require_once "models/UserModel.php";
require_once "models/OAuthClientModel.php";
require_once "models/ChannelModel.php";
require_once "models/MessageModel.php";
require_once "models/CallRoomModel.php";

// Modules (NestJS-style: service + controller)
require_once "modules/auth/auth.controller.php";
require_once "modules/oauth/oauth.controller.php";
require_once "modules/users/users.controller.php";
require_once "modules/friends/friends.controller.php";
require_once "modules/search/search.controller.php";

function handle(string $method, string $path, string $body): string {
    $req = new Request($method, $path, $body);

    if (route_is($req, "GET", "/")) {
        return html_page(cfg("title"), "<h1>Hello World — " . cfg("title") . "</h1>");
    }

    // Auth Module
    if (route_is($req, "POST", "/api/auth/register")) {
        return auth_controller_register($req);
    }
    if (route_is($req, "POST", "/api/auth/login")) {
        return auth_controller_login($req);
    }
    if (route_is($req, "GET", "/api/auth/me")) {
        return auth_controller_me($req);
    }
    if (route_is($req, "POST", "/api/auth/logout")) {
        return auth_controller_logout($req);
    }

    // OAuth 2.0 Module
    if (route_is($req, "POST", "/oauth/clients")) {
        return oauth_controller_register_client($req);
    }
    if (route_is($req, "GET", "/oauth/authorize")) {
        return oauth_controller_authorize($req);
    }
    if (route_is($req, "POST", "/oauth/token")) {
        return oauth_controller_token($req);
    }
    if (route_is($req, "GET", "/oauth/userinfo")) {
        return oauth_controller_userinfo($req);
    }

    // Users Module
    if (route_is($req, "GET", "/api/users/me")) {
        return users_controller_me($req);
    }
    if (route_is($req, "PUT", "/api/users/me")) {
        return users_controller_update_me($req);
    }
    if (route_prefix($req, "GET", "/api/users/")) {
        return users_controller_by_username($req);
    }

    // Friends Module
    if (route_is($req, "POST", "/api/friends/request")) {
        return friends_controller_request($req);
    }
    if (route_is($req, "POST", "/api/friends/accept")) {
        return friends_controller_accept($req);
    }
    if (route_is($req, "GET", "/api/friends")) {
        return friends_controller_list($req);
    }

    // Global Search Module
    if (route_is($req, "GET", "/api/search")) {
        return search_controller_global($req);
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
