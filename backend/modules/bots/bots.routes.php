<?php

require_once "bots.controller.php";

function bots_routes(Request $req): string {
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
    if (route_is($req, "POST", "/api/bots/webapp-init")) {
        return bots_controller_webapp_init($req);
    }
    return "";
}
