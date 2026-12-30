<?php

// Combine all NestJS-style module routers
require_once "modules/auth/auth.routes.php";
require_once "modules/oauth/oauth.routes.php";
require_once "modules/users/users.routes.php";
require_once "modules/friends/friends.routes.php";
require_once "modules/chats/chats.routes.php";
require_once "modules/channels/channels.routes.php";
require_once "modules/calls/calls.routes.php";
require_once "modules/keys/keys.routes.php";
require_once "modules/bots/bots.routes.php";
require_once "modules/search/search.routes.php";
require_once "modules/tracker/tracker.routes.php";
require_once "modules/public_api/public_api.routes.php";
require_once "modules/polls/polls.routes.php";
require_once "modules/folders/folders.routes.php";
require_once "modules/privacy/privacy.routes.php";
require_once "modules/stories/stories.routes.php";
require_once "modules/push/push.routes.php";

function handle(string $method, string $path, string $body): string {
    $req = new Request($method, $path, $body);

    if (route_is($req, "GET", "/")) {
        return html_page(cfg("title"), "<h1>" . cfg("title") . " API</h1>");
    }

    if (route_is($req, "GET", "/health")) {
        return "{\"status\":\"ok\",\"service\":\"vondic\",\"kafka\":" . kafka_status() . "}";
    }

    $res = auth_routes($req);
    if ($res !== "") { return $res; }

    $res = oauth_routes($req);
    if ($res !== "") { return $res; }

    $res = users_routes($req);
    if ($res !== "") { return $res; }

    $res = friends_routes($req);
    if ($res !== "") { return $res; }

    $res = chats_routes($req);
    if ($res !== "") { return $res; }

    $res = channels_routes($req);
    if ($res !== "") { return $res; }

    $res = calls_routes($req);
    if ($res !== "") { return $res; }

    $res = keys_routes($req);
    if ($res !== "") { return $res; }

    $res = bots_routes($req);
    if ($res !== "") { return $res; }

    $res = search_routes($req);
    if ($res !== "") { return $res; }

    $res = tracker_routes($req);
    if ($res !== "") { return $res; }

    $res = public_api_routes($req);
    if ($res !== "") { return $res; }

    $res = polls_routes($req);
    if ($res !== "") { return $res; }

    $res = folders_routes($req);
    if ($res !== "") { return $res; }

    $res = privacy_routes($req);
    if ($res !== "") { return $res; }

    $res = stories_routes($req);
    if ($res !== "") { return $res; }

    $res = push_routes($req);
    if ($res !== "") { return $res; }

    // Live Online Presence
    if (route_is($req, "GET", "/api/presence")) {
        return ws_online_users();
    }

    // Lightweight GraphQL endpoint (channels / calls)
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
