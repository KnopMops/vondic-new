<?php

require_once "channels.service.php";

function channels_controller_create(Request $req): string {
    return channels_service_create(
        $req->param("token"),
        trim($req->param("slug")),
        trim($req->param("title")),
        trim($req->param("description")),
        trim($req->param("is_private"))
    );
}

function channels_controller_list(Request $req): string {
    return channels_service_list();
}

function channels_controller_subscribe(Request $req): string {
    return channels_service_subscribe($req->token(), trim($req->param("slug")));
}

function channels_controller_unsubscribe(Request $req): string {
    return channels_service_unsubscribe($req->token(), trim($req->param("slug")));
}

function channels_controller_my_subscriptions(Request $req): string {
    return channels_service_my_subscriptions($req->token());
}

function channels_controller_my_requests(Request $req): string {
    return channels_service_my_requests($req->token());
}

function channels_controller_cancel_request(Request $req): string {
    return channels_service_cancel_request($req->token(), trim($req->param("slug")));
}

function channels_controller_publish(Request $req): string {
    $schedStr = trim($req->param("scheduled_at"));
    $schedAt = ($schedStr !== "") ? to_int($schedStr) : 0;
    return channels_service_publish($req->token(), trim($req->param("slug")), trim($req->param("text")), $schedAt);
}

function channels_controller_posts(Request $req): string {
    $beforeStr = trim($req->query("before_ts"));
    $limitStr = trim($req->query("limit"));
    $beforeTs = ($beforeStr !== "") ? to_int($beforeStr) : 0;
    $lim = ($limitStr !== "") ? to_int($limitStr) : 25;
    return channels_service_posts($req->query("slug"), $beforeTs, $lim, $req->token());
}

function channels_controller_news_feed(Request $req): string {
    $beforeStr = trim($req->param("before_ts"));
    $limitStr = trim($req->param("limit"));
    $beforeTs = ($beforeStr !== "") ? to_int($beforeStr) : 0;
    $lim = ($limitStr !== "") ? to_int($limitStr) : 20;
    return channels_service_news_feed($req->token(), $beforeTs, $lim);
}

function channels_controller_update(Request $req): string {
    return channels_service_update(
        $req->token(),
        trim($req->param("slug")),
        trim($req->param("title")),
        trim($req->param("description")),
        trim($req->param("avatar_url")),
        trim($req->param("is_private"))
    );
}

function channels_controller_delete(Request $req): string {
    return channels_service_delete($req->token(), trim($req->param("slug")));
}

function channels_controller_delete_post(Request $req): string {
    return channels_service_delete_post($req->token(), trim($req->param("post_id")));
}

function channels_controller_react_post(Request $req): string {
    return channels_service_react_post($req->token(), trim($req->param("post_id")), trim($req->param("emoji")));
}

function channels_controller_view_post(Request $req): string {
    return channels_service_view_post($req->token(), trim($req->param("post_id")));
}

function channels_controller_add_comment(Request $req): string {
    return channels_service_add_comment(
        $req->token(),
        trim($req->param("post_id")),
        trim($req->param("slug")),
        trim($req->param("text"))
    );
}

function channels_controller_list_comments(Request $req): string {
    return channels_service_list_comments(trim($req->param("post_id")));
}

function channels_controller_scheduled_posts(Request $req): string {
    return channels_service_scheduled_posts($req->token(), trim($req->param("slug")));
}

function channels_controller_publish_now(Request $req): string {
    return channels_service_publish_now($req->token(), trim($req->param("post_id")));
}

function channels_controller_analytics(Request $req): string {
    return channels_service_analytics($req->token(), trim($req->param("slug")));
}

function channels_controller_set_discussion(Request $req): string {
    return channels_service_set_discussion(
        $req->token(),
        trim($req->param("slug")),
        trim($req->param("chat_id")),
        trim($req->param("auto_create"))
    );
}

function channels_controller_archive(Request $req): string {
    return channels_service_archive(
        $req->token(),
        trim($req->param("slug")),
        trim($req->param("archived"))
    );
}
