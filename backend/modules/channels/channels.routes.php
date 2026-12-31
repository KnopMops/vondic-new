<?php

require_once "channels.controller.php";

function channels_routes(Request $req): string {
    if (route_is($req, "POST", "/api/channels")) {
        return channels_controller_create($req);
    }
    if (route_is($req, "GET", "/api/channels")) {
        return channels_controller_list($req);
    }
    if (route_is($req, "POST", "/api/channels/subscribe")) {
        return channels_controller_subscribe($req);
    }
    if (route_is($req, "POST", "/api/channels/unsubscribe")) {
        return channels_controller_unsubscribe($req);
    }
    if (route_is($req, "POST", "/api/channels/subscriptions")) {
        return channels_controller_my_subscriptions($req);
    }
    if (route_is($req, "POST", "/api/channels/requests/my")) {
        return channels_controller_my_requests($req);
    }
    if (route_is($req, "POST", "/api/channels/requests/cancel")) {
        return channels_controller_cancel_request($req);
    }
    if (route_is($req, "POST", "/api/channels/posts")) {
        return channels_controller_publish($req);
    }
    if (route_is($req, "GET", "/api/channels/posts")) {
        return channels_controller_posts($req);
    }
    if (route_is($req, "POST", "/api/channels/feed")) {
        return channels_controller_news_feed($req);
    }
    if (route_is($req, "PUT", "/api/channels/update")) {
        return channels_controller_update($req);
    }
    if (route_is($req, "DELETE", "/api/channels")) {
        return channels_controller_delete($req);
    }
    if (route_is($req, "DELETE", "/api/channels/posts")) {
        return channels_controller_delete_post($req);
    }
    if (route_is($req, "POST", "/api/channels/posts/react")) {
        return channels_controller_react_post($req);
    }
    if (route_is($req, "POST", "/api/channels/posts/view")) {
        return channels_controller_view_post($req);
    }
    if (route_is($req, "POST", "/api/channels/posts/comments")) {
        return channels_controller_add_comment($req);
    }
    if (route_is($req, "POST", "/api/channels/posts/comments/list")) {
        return channels_controller_list_comments($req);
    }
    if (route_is($req, "POST", "/api/channels/posts/scheduled")) {
        return channels_controller_scheduled_posts($req);
    }
    if (route_is($req, "POST", "/api/channels/posts/publish-now")) {
        return channels_controller_publish_now($req);
    }
    if (route_is($req, "POST", "/api/channels/analytics")) {
        return channels_controller_analytics($req);
    }
    if (route_is($req, "POST", "/api/channels/discussion")) {
        return channels_controller_set_discussion($req);
    }
    if (route_is($req, "POST", "/api/channels/archive")) {
        return channels_controller_archive($req);
    }
    return "";
}
