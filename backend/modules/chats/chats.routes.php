<?php

require_once "chats.controller.php";

function chats_routes(Request $req): string {
    if (route_is($req, "POST", "/api/chats")) {
        return chats_controller_create($req);
    }
    if (route_is($req, "POST", "/api/chats/direct")) {
        return chats_controller_direct($req);
    }
    if (route_is($req, "POST", "/api/chats/list") || route_is($req, "GET", "/api/chats")) {
        return chats_controller_list($req);
    }
    if (route_is($req, "POST", "/api/chats/messages")) {
        return chats_controller_send_message($req);
    }
    if (route_is($req, "POST", "/api/chats/messages/list") || route_is($req, "GET", "/api/chats/messages")) {
        return chats_controller_get_messages($req);
    }
    if (route_is($req, "PUT", "/api/chats/messages")) {
        return chats_controller_edit_message($req);
    }
    if (route_is($req, "DELETE", "/api/chats/messages")) {
        return chats_controller_delete_message($req);
    }
    if (route_is($req, "POST", "/api/chats/messages/react")) {
        return chats_controller_react_message($req);
    }
    if (route_is($req, "POST", "/api/chats/messages/pin")) {
        return chats_controller_pin_message($req);
    }
    if (route_is($req, "POST", "/api/chats/pins")) {
        return chats_controller_list_pins($req);
    }
    if (route_is($req, "POST", "/api/chats/read")) {
        return chats_controller_mark_read($req);
    }
    if (route_is($req, "POST", "/api/chats/typing")) {
        return chats_controller_typing($req);
    }
    if (route_is($req, "POST", "/api/chats/link-preview")) {
        return chats_controller_link_preview($req);
    }
    if (route_is($req, "POST", "/api/chats/unread")) {
        return chats_controller_unread_counts($req);
    }
    if (route_is($req, "PUT", "/api/chats/update")) {
        return chats_controller_update($req);
    }
    if (route_is($req, "POST", "/api/chats/members/add")) {
        return chats_controller_add_member($req);
    }
    if (route_is($req, "POST", "/api/chats/members/remove")) {
        return chats_controller_remove_member($req);
    }
    if (route_is($req, "DELETE", "/api/chats")) {
        return chats_controller_delete($req);
    }
    if (route_is($req, "POST", "/api/chats/invite/create")) {
        return chats_controller_create_invite($req);
    }
    if (route_is($req, "POST", "/api/chats/join")) {
        return chats_controller_join_by_code($req);
    }
    if (route_is($req, "POST", "/api/chats/roles")) {
        return chats_controller_update_roles($req);
    }
    if (route_is($req, "POST", "/api/chats/secret")) {
        return chats_controller_create_secret($req);
    }
    if (route_is($req, "POST", "/api/chats/ttl")) {
        return chats_controller_set_ttl($req);
    }
    if (route_is($req, "POST", "/api/chats/scheduled")) {
        return chats_controller_list_scheduled($req);
    }
    if (route_is($req, "POST", "/api/chats/export")) {
        return chats_controller_export($req);
    }
    if (route_is($req, "POST", "/api/chats/mentions")) {
        return chats_controller_mentions($req);
    }
    if (route_is($req, "POST", "/api/chats/topics/create")) {
        return chats_controller_create_topic($req);
    }
    if (route_is($req, "POST", "/api/chats/topics/list")) {
        return chats_controller_list_topics($req);
    }
    if (route_is($req, "PUT", "/api/chats/topics/update") || route_is($req, "POST", "/api/chats/topics/update")) {
        return chats_controller_update_topic($req);
    }
    if (route_is($req, "DELETE", "/api/chats/topics") || route_is($req, "POST", "/api/chats/topics/delete")) {
        return chats_controller_delete_topic($req);
    }
    if (route_is($req, "POST", "/api/chats/archive")) {
        return chats_controller_archive($req);
    }
    if (route_is($req, "POST", "/api/chats/mark-unread")) {
        return chats_controller_mark_unread($req);
    }
    if (route_is($req, "POST", "/api/chats/clear-history")) {
        return chats_controller_clear_history($req);
    }
    if (route_is($req, "POST", "/api/chats/messages/bulk-delete")) {
        return chats_controller_bulk_delete($req);
    }
    if (route_is($req, "POST", "/api/chats/messages/checklist-toggle")) {
        return chats_controller_checklist_toggle($req);
    }
    if (route_is($req, "POST", "/api/chats/permissions")) {
        return chats_controller_set_permissions($req);
    }
    if (route_is($req, "POST", "/api/chats/mute")) {
        return chats_controller_mute_member($req);
    }
    if (route_is($req, "POST", "/api/chats/mutes")) {
        return chats_controller_list_mutes($req);
    }
    if (route_is($req, "POST", "/api/chats/audit")) {
        return chats_controller_audit_log($req);
    }
    if (route_is($req, "POST", "/api/chats/drafts") || route_is($req, "GET", "/api/chats/drafts")) {
        return chats_controller_get_drafts($req);
    }
    if (route_is($req, "POST", "/api/chats/drafts/save")) {
        return chats_controller_save_draft($req);
    }
    if (route_is($req, "POST", "/api/chats/antispam")) {
        return chats_controller_set_antispam($req);
    }
    if (route_is($req, "POST", "/api/chats/captcha/status")) {
        return chats_controller_captcha_status($req);
    }
    if (route_is($req, "POST", "/api/chats/captcha/verify")) {
        return chats_controller_verify_captcha($req);
    }
    if (route_is($req, "POST", "/api/chats/reminders/create")) {
        return chats_controller_create_reminder($req);
    }
    if (route_is($req, "POST", "/api/chats/reminders/list")) {
        return chats_controller_list_reminders($req);
    }
    if (route_is($req, "POST", "/api/chats/reminders/delete")) {
        return chats_controller_delete_reminder($req);
    }
    if (route_is($req, "POST", "/api/live/start")) {
        return live_controller_start($req);
    }
    if (route_is($req, "POST", "/api/live/active")) {
        return live_controller_active($req);
    }
    if (route_is($req, "POST", "/api/live/join")) {
        return live_controller_join($req);
    }
    if (route_is($req, "POST", "/api/live/leave")) {
        return live_controller_leave($req);
    }
    if (route_is($req, "POST", "/api/live/hand")) {
        return live_controller_hand($req);
    }
    if (route_is($req, "POST", "/api/live/speaker")) {
        return live_controller_speaker($req);
    }
    if (route_is($req, "POST", "/api/live/end")) {
        return live_controller_end($req);
    }
    if (route_is($req, "POST", "/api/admin/search")) {
        return admin_controller_search($req);
    }
    if (route_is($req, "POST", "/api/admin/ban")) {
        return admin_controller_ban($req);
    }
    return "";
}
