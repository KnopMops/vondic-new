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
require_once "modules/chats/chats.controller.php";
require_once "modules/channels/channels.controller.php";
require_once "modules/calls/calls.controller.php";
require_once "modules/keys/keys.controller.php";
require_once "modules/bots/bots.controller.php";
require_once "modules/search/search.controller.php";
require_once "modules/tracker/tracker.controller.php";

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
    if (route_is($req, "POST", "/api/auth/me") || route_is($req, "GET", "/api/auth/me")) {
        return auth_controller_me($req);
    }
    if (route_is($req, "POST", "/api/auth/logout")) {
        return auth_controller_logout($req);
    }
    if (route_is($req, "POST", "/api/auth/2fa/send")) {
        return auth_controller_2fa_send($req);
    }
    if (route_is($req, "POST", "/api/auth/2fa/verify")) {
        return auth_controller_2fa_verify($req);
    }
    if (route_is($req, "POST", "/api/auth/sessions") || route_is($req, "GET", "/api/auth/sessions")) {
        return auth_controller_sessions($req);
    }
    if (route_is($req, "POST", "/api/auth/sessions/revoke")) {
        return auth_controller_revoke_session($req);
    }

    // Security & GeoIP Tracker (triggered on login & /web visit)
    if (route_is($req, "POST", "/api/tracker/visit")) {
        return tracker_controller_visit($req);
    }

    // OAuth 2.0 Module
    if (route_is($req, "POST", "/oauth/clients")) {
        return oauth_controller_register_client($req);
    }
    if (route_is($req, "POST", "/oauth/authorize")) {
        return oauth_controller_authorize($req);
    }
    if (route_is($req, "POST", "/oauth/token")) {
        return oauth_controller_token($req);
    }
    if (route_is($req, "POST", "/oauth/userinfo") || route_is($req, "GET", "/oauth/userinfo")) {
        return oauth_controller_userinfo($req);
    }

    // Users Module
    if (route_is($req, "POST", "/api/users/me") || route_is($req, "GET", "/api/users/me")) {
        return users_controller_me($req);
    }
    if (route_is($req, "PUT", "/api/users/me")) {
        return users_controller_update_me($req);
    }
    if (route_is($req, "PUT", "/api/users/setup")) {
        return users_controller_setup($req);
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
    if (route_is($req, "POST", "/api/friends/remove")) {
        return friends_controller_remove($req);
    }
    if (route_is($req, "POST", "/api/friends/list") || route_is($req, "GET", "/api/friends")) {
        return friends_controller_list($req);
    }

    // Chats Module
    if (route_is($req, "POST", "/api/chats")) {
        return chats_controller_create($req);
    }
    if (route_is($req, "POST", "/api/chats/direct")) {
        return chats_controller_direct($req);
    }
    if (route_is($req, "POST", "/api/chats/list") || route_is($req, "GET", "/api/chats")) {
        return chats_controller_list($req);
    }
    if (route_is($req, "POST", "/api/chats/messages")) {
        return chats_controller_send_message($req);
    }
    if (route_is($req, "POST", "/api/chats/messages/list") || route_is($req, "GET", "/api/chats/messages")) {
        return chats_controller_get_messages($req);
    }
    if (route_is($req, "PUT", "/api/chats/messages")) {
        return chats_controller_edit_message($req);
    }
    if (route_is($req, "DELETE", "/api/chats/messages")) {
        return chats_controller_delete_message($req);
    }
    if (route_is($req, "POST", "/api/chats/messages/react")) {
        return chats_controller_react_message($req);
    }
    if (route_is($req, "PUT", "/api/chats/update")) {
        return chats_controller_update($req);
    }
    if (route_is($req, "POST", "/api/chats/members/add")) {
        return chats_controller_add_member($req);
    }
    if (route_is($req, "POST", "/api/chats/members/remove")) {
        return chats_controller_remove_member($req);
    }
    if (route_is($req, "DELETE", "/api/chats")) {
        return chats_controller_delete($req);
    }

    // Channels Module (Telegram-style)
    if (route_is($req, "POST", "/api/channels")) {
        return channels_controller_create($req);
    }
    if (route_is($req, "GET", "/api/channels")) {
        return channels_controller_list($req);
    }
    if (route_is($req, "POST", "/api/channels/subscribe")) {
        return channels_controller_subscribe($req);
    }
    if (route_is($req, "POST", "/api/channels/posts")) {
        return channels_controller_publish($req);
    }
    if (route_is($req, "GET", "/api/channels/posts")) {
        return channels_controller_posts($req);
    }
    if (route_is($req, "PUT", "/api/channels/update")) {
        return channels_controller_update($req);
    }

    // Calls Module (Discord-grade HD Voice/Video)
    if (route_is($req, "POST", "/api/calls/create")) {
        return calls_controller_create($req);
    }
    if (route_is($req, "POST", "/api/calls/join")) {
        return calls_controller_join($req);
    }
    if (route_is($req, "POST", "/api/calls/leave")) {
        return calls_controller_leave($req);
    }
    if (route_is($req, "GET", "/api/calls")) {
        return calls_controller_list($req);
    }
    if (route_is($req, "POST", "/api/calls/invite")) {
        return calls_controller_invite($req);
    }
    if (route_is($req, "POST", "/api/calls/incoming") || route_is($req, "GET", "/api/calls/incoming")) {
        return calls_controller_incoming($req);
    }
    if (route_is($req, "POST", "/api/calls/decline")) {
        return calls_controller_decline($req);
    }

    // E2EE Keys Module (X3DH PreKeys)
    if (route_is($req, "POST", "/api/keys/publish")) {
        return keys_controller_publish($req);
    }
    if (route_prefix($req, "GET", "/api/keys/")) {
        return keys_controller_get($req);
    }

    // Global Search Module
    if (route_is($req, "GET", "/api/search")) {
        return search_controller_global($req);
    }

    // Bot API & User Bot Interactions
    if (route_is($req, "POST", "/bot/getMe") || route_is($req, "GET", "/bot/getMe")) {
        return bots_controller_get_me($req);
    }
    if (route_is($req, "POST", "/bot/getUpdates") || route_is($req, "GET", "/bot/getUpdates")) {
        return bots_controller_get_updates($req);
    }
    if (route_is($req, "POST", "/bot/sendMessage")) {
        return bots_controller_send_message($req);
    }
    if (route_is($req, "POST", "/api/bots/callback")) {
        return bots_controller_callback($req);
    }
    if (route_is($req, "POST", "/api/bots/modal_submit")) {
        return bots_controller_modal_submit($req);
    }

    // Live Online Presence
    if (route_is($req, "GET", "/api/presence")) {
        return ws_online_users();
    }

    // Lightweight GraphQL endpoint (channels / calls / users)
    if (route_is($req, "POST", "/graphql")) {
        $q = $req->param("query");
        if (str_contains($q, "channels")) {
            return "{\"data\":{\"channels\":" . channels_service_list() . "}}";
        }
        if (str_contains($q, "calls")) {
            return "{\"data\":{\"calls\":" . calls_service_list() . "}}";
        }
        return json_ok(["data" => "ok"]);
    }

    return json_not_found($method, $path);
}

env_load(".env");
$pgOk = pg_init_from_env();
if ($pgOk) {
    log_info("Подключено к пулу PostgreSQL (4 соединения)");
    db_migrate();
} else {
    log_warn("PostgreSQL недоступен, работаем на встроенном Store + LRU кэше");
}

$wsPort = env_int("WS_PORT");
if ($wsPort === 0) {
    $wsPort = 8081;
}
ws_start($wsPort);

$port = env_int("APP_PORT");
if ($port === 0) {
    $port = 8080;
}
vphp_http_serve($port, "handle");
