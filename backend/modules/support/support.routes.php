<?php

require_once "support.controller.php";

function support_routes(Request $req): string {
    if (route_is($req, "POST", "/api/support/tickets/create")) {
        return support_controller_create($req);
    }
    if (route_is($req, "POST", "/api/support/tickets/list")) {
        return support_controller_list($req);
    }
    if (route_is($req, "POST", "/api/support/tickets/get")) {
        return support_controller_get($req);
    }
    if (route_is($req, "POST", "/api/support/tickets/reply")) {
        return support_controller_reply($req);
    }
    if (route_is($req, "POST", "/api/support/bot/step")) {
        return support_controller_bot_step($req);
    }
    if (route_is($req, "POST", "/api/support/admin/action")) {
        return support_controller_admin_action($req);
    }
    return "";
}
