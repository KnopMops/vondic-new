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
    return channels_service_subscribe($req->param("token"), trim($req->param("slug")));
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
        trim($req->param("description"))
    );
}
