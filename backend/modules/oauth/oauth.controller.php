<?php

require_once "oauth.service.php";

function oauth_controller_register_client(Request $req): string {
    return oauth_service_register_client(
        trim($req->param("name")),
        trim($req->param("redirect_uri"))
    );
}

function oauth_controller_create_app(Request $req): string {
    return oauth_service_create_app(
        $req->token(),
        trim($req->param("name")),
        trim($req->param("redirect_uri"))
    );
}

function oauth_controller_list_apps(Request $req): string {
    return oauth_service_list_apps($req->token());
}

function oauth_controller_delete_app(Request $req): string {
    return oauth_service_delete_app($req->token(), trim($req->param("client_id")));
}

function oauth_controller_get_api_key(Request $req): string {
    return oauth_service_get_api_key($req->token(), false);
}

function oauth_controller_regenerate_api_key(Request $req): string {
    return oauth_service_get_api_key($req->token(), true);
}

function oauth_controller_authorize(Request $req): string {
    $cid = trim($req->param("client_id"));
    if ($cid === "") {
        $cid = $req->query("client_id");
    }
    return oauth_service_authorize($cid, $req->token());
}

function oauth_controller_token(Request $req): string {
    return oauth_service_exchange_token(
        $req->param("code"),
        $req->param("client_id"),
        $req->param("client_secret")
    );
}

function oauth_controller_userinfo(Request $req): string {
    return oauth_service_userinfo($req->token());
}
