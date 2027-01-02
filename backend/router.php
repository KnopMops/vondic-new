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
require_once "modules/support/support.routes.php";
require_once "modules/stickers/stickers.routes.php";

function handle(string $method, string $path, string $body): string {
    metrics_inc("vondic_api_requests_total");
    $req = new Request($method, $path, $body);
    $ip = $req->ip();

    // Distributed Redis / in-memory DoS & DDoS rate limits per IP
    if (route_is($req, "POST", "/api/auth/login") && !ddos_rate_limit("login:" . $ip, 15)) {
        return res_json(429, ["error" => "rate_limited", "message" => "Слишком много попыток входа. Подождите 1 минуту."]);
    }
    if (route_is($req, "POST", "/api/auth/register") && !ddos_rate_limit("reg:" . $ip, 5)) {
        return res_json(429, ["error" => "rate_limited", "message" => "Слишком много регистраций с вашего IP. Подождите 1 минуту."]);
    }
    if (str_starts_with($req->path, "/api/auth/recovery") && !ddos_rate_limit("rec:" . $ip, 6)) {
        return res_json(429, ["error" => "rate_limited", "message" => "Слишком много запросов восстановления. Подождите 1 минуту."]);
    }
    if (route_is($req, "POST", "/api/support/tickets/create") && !ddos_rate_limit("sup:" . $ip, 10)) {
        return res_json(429, ["error" => "rate_limited", "message" => "Слишком много обращений. Подождите 1 минуту."]);
    }
    if (str_starts_with($req->path, "/api/media/upload")) {
        $u = auth_get_user($req->token());
        $quotaKey = $u !== "" ? ("u:" . $u) : ("ip:" . $ip);
        if (!ddos_daily_quota("upload:" . $quotaKey, 40)) {
            return res_json(429, ["error" => "upload_quota_exceeded", "message" => "Дневной лимит загрузок (40 файлов / 24 ч) исчерпан. Загрузите файл в облако (Яндекс Диск / Google Диск) и отправьте ссылку."]);
        }
    }
    if (str_starts_with($req->path, "/api/") && !ddos_rate_limit("api:" . $ip, 180)) {
        return res_json(429, ["error" => "rate_limited", "message" => "Превышен лимит запросов (DoS-защита). Повторите через минуту."]);
    }

    if (route_is($req, "GET", "/")) {
        return html_page(cfg("title"), "<h1>" . cfg("title") . " API</h1>");
    }

    if (route_is($req, "GET", "/health")) {
        metrics_gauge("vondic_ws_online_users", floatval(count(json_decode(ws_online_users()))));
        return "{\"status\":\"ok\",\"service\":\"vondic\",\"vphp\":\"" . vphp_version() . "\",\"engine\":\"epoll\",\"pg_pool\":" . pg_pool_stats() . ",\"redis_pool\":" . redis_pool_stats() . ",\"kafka\":" . kafka_status() . "}";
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

    $res = support_routes($req);
    if ($res !== "") { return $res; }

    $res = stickers_routes($req);
    if ($res !== "") { return $res; }

    // Live Online Presence (respects users.privacy_last_seen!)
    if (route_is($req, "GET", "/api/presence") || route_is($req, "POST", "/api/presence")) {
        return privacy_service_filter_online($req->token());
    }

    // Compact gRPC-Web RPC transport for mobile bandwidth savings
    if (route_prefix($req, "POST", "/api/grpc/vondic.VondicService/") || route_prefix($req, "POST", "/grpc/vondic.VondicService/")) {
        metrics_inc("vondic_grpc_requests_total");
        $rpcMethod = route_prefix($req, "POST", "/api/grpc/vondic.VondicService/")
            ? trim($req->pathTail("/api/grpc/vondic.VondicService/"))
            : trim($req->pathTail("/grpc/vondic.VondicService/"));
        if ($rpcMethod === "ListChats") {
            return chats_service_list($req->token());
        }
        if ($rpcMethod === "GetMessages") {
            $lim = ($req->param("limit") !== "") ? to_int($req->param("limit")) : 40;
            $bts = ($req->param("before_ts") !== "") ? to_int($req->param("before_ts")) : 0;
            return chats_service_get_messages($req->token(), trim($req->param("chat_id")), $bts, $lim);
        }
        if ($rpcMethod === "SendMessage") {
            return chats_controller_send_message($req);
        }
        if ($rpcMethod === "ListChannels") {
            return channels_service_list();
        }
        if ($rpcMethod === "GetPresence") {
            return privacy_service_filter_online($req->token());
        }
        if ($rpcMethod === "GetFeed") {
            $lim = ($req->param("limit") !== "") ? to_int($req->param("limit")) : 15;
            $bts = ($req->param("before_ts") !== "") ? to_int($req->param("before_ts")) : 0;
            return channels_service_news_feed($req->token(), $bts, $lim);
        }
        return json_error("unimplemented", "Unknown gRPC method: " . $rpcMethod);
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
