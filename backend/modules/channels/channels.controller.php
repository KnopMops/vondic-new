<?php

require_once "channels.service.php";

function channels_controller_create(Request $req): string {
    return channels_service_create(
        $req->param("token"),
        trim($req->param("slug")),
        trim($req->param("title")),
        trim($req->param("description"))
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

function channels_controller_publish(Request $req): string {
    return channels_service_publish($req->param("token"), trim($req->param("slug")), trim($req->param("text")));
}

function channels_controller_posts(Request $req): string {
    return channels_service_posts($req->query("slug"));
}

function channels_controller_update(Request $req): string {
    return channels_service_update(
        $req->token(),
        trim($req->param("slug")),
        trim($req->param("title")),
        trim($req->param("description")),
        trim($req->param("avatar_url"))
    );
}

function channels_controller_delete(Request $req): string {
    return channels_service_delete($req->token(), trim($req->param("slug")));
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
