<?php

require_once "oauth.service.php";

function oauth_controller_register_client(Request $req): string {
    return oauth_service_register_client(
        trim($req->param("name")),
        trim($req->param("redirect_uri"))
    );
}

function oauth_controller_authorize(Request $req): string {
    return oauth_service_authorize(
        $req->query("client_id"),
        $req->query("token")
    );
}

function oauth_controller_token(Request $req): string {
    return oauth_service_exchange_token(
        $req->param("code"),
        $req->param("client_id"),
        $req->param("client_secret")
    );
}

function oauth_controller_userinfo(Request $req): string {
    return oauth_service_userinfo($req->query("token"));
}
