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
    if (route_is($req, "POST", "/bot/editMessage") || route_is($req, "PUT", "/bot/editMessage")) {
        return bots_controller_edit_message($req);
    }
    if (route_is($req, "POST", "/bot/deleteMessage") || route_is($req, "DELETE", "/bot/deleteMessage")) {
        return bots_controller_delete_message($req);
    }
    if (route_is($req, "POST", "/bot/answerCallbackQuery")) {
        return bots_controller_answer_callback($req);
    }
    if (route_is($req, "POST", "/bot/setWebhook")) {
        return bots_controller_set_webhook($req);
    }
    if (route_is($req, "POST", "/bot/deleteWebhook")) {
        return bots_controller_delete_webhook($req);
    }
    if (route_is($req, "POST", "/bot/getWebhookInfo") || route_is($req, "GET", "/bot/getWebhookInfo")) {
        return bots_controller_get_webhook_info($req);
    }
    if (route_is($req, "POST", "/bot/sendPhoto")) {
        return bots_controller_send_photo($req);
    }
    if (route_is($req, "POST", "/bot/sendDocument")) {
        return bots_controller_send_document($req);
    }
    if (route_is($req, "POST", "/bot/sendVoice")) {
        return bots_controller_send_voice($req);
    }
    if (route_is($req, "POST", "/bot/sendPoll")) {
        return bots_controller_send_poll($req);
    }
    if (route_is($req, "POST", "/bot/sendChannelPost")) {
        return bots_controller_send_channel_post($req);
    }
    if (route_is($req, "POST", "/bot/answerInlineQuery")) {
        return bots_controller_answer_inline_query($req);
    }
    if (route_is($req, "POST", "/bot/kickMember")) {
        return bots_controller_kick_member($req);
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
    if (route_is($req, "POST", "/api/bots/inline")) {
        return bots_controller_inline_query($req);
    }
    if (route_is($req, "POST", "/api/bots/inline/results") || route_is($req, "GET", "/api/bots/inline/results")) {
        return bots_controller_get_inline_results($req);
    }
    if (route_is($req, "POST", "/api/bots/add-to-chat")) {
        return bots_controller_add_to_chat($req);
    }
    if (route_is($req, "POST", "/api/bots/add-to-channel")) {
        return bots_controller_add_to_channel($req);
    }
    return "";
}
