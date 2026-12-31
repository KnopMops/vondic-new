<?php

require_once "chats.service.php";
require_once "chats_tg_parity.service.php";
require_once "chats_v25.service.php";

function chats_controller_create(Request $req): string {
    return chats_service_create(
        $req->token(),
        trim($req->param("title")),
        $req->param("is_group"),
        trim($req->param("description")),
        trim($req->param("avatar_url")),
        trim($req->param("members"))
    );
}

function chats_controller_direct(Request $req): string {
    return chats_service_direct($req->param("token"), $req->param("peer_username"));
}

function chats_controller_list(Request $req): string {
    return chats_service_list($req->token());
}

function chats_controller_send_message(Request $req): string {
    $schedStr = trim($req->param("scheduled_at"));
    $schedAt = ($schedStr !== "") ? to_int($schedStr) : 0;
    return chats_service_send_message(
        $req->token(),
        trim($req->param("chat_id")),
        trim($req->param("text")),
        trim($req->param("reply_to_id")),
        trim($req->param("reply_author")),
        trim($req->param("reply_preview")),
        trim($req->param("forwarded_from")),
        trim($req->param("is_e2ee")),
        $schedAt,
        trim($req->param("topic_id")),
        trim($req->param("silent"))
    );
}

function chats_controller_get_messages(Request $req): string {
    $cid = trim($req->param("chat_id"));
    if ($cid === "") {
        $cid = $req->query("chat_id");
    }
    $beforeStr = trim($req->param("before_ts"));
    $limitStr = trim($req->param("limit"));
    $topicId = trim($req->param("topic_id"));
    if ($topicId === "") {
        $topicId = trim($req->query("topic_id"));
    }
    $beforeTs = ($beforeStr !== "") ? to_int($beforeStr) : 0;
    $lim = ($limitStr !== "") ? to_int($limitStr) : 50;
    return chats_service_get_messages($req->token(), $cid, $beforeTs, $lim, $topicId);
}

function chats_controller_pin_message(Request $req): string {
    return chats_service_pin_message(
        $req->token(),
        trim($req->param("message_id")),
        trim($req->param("pinned")),
        trim($req->param("scope"))
    );
}

function chats_controller_list_pins(Request $req): string {
    return chats_service_list_pins($req->token(), trim($req->param("chat_id")));
}

function chats_controller_mark_read(Request $req): string {
    return chats_service_mark_read($req->token(), trim($req->param("chat_id")));
}

function chats_controller_typing(Request $req): string {
    return chats_service_typing($req->token(), trim($req->param("chat_id")), trim($req->param("action")));
}

function chats_controller_link_preview(Request $req): string {
    return chats_service_link_preview($req->token(), trim($req->param("url")));
}

function chats_controller_unread_counts(Request $req): string {
    return chats_service_unread_counts($req->token());
}

function chats_controller_edit_message(Request $req): string {
    return chats_service_edit_message($req->param("token"), trim($req->param("message_id")), trim($req->param("text")));
}

function chats_controller_delete_message(Request $req): string {
    return chats_service_delete_message($req->param("token"), trim($req->param("message_id")));
}

function chats_controller_react_message(Request $req): string {
    return chats_service_react_message($req->token(), trim($req->param("message_id")), trim($req->param("emoji")));
}

function chats_controller_update(Request $req): string {
    return chats_service_update(
        $req->token(),
        trim($req->param("chat_id")),
        trim($req->param("title")),
        trim($req->param("description")),
        trim($req->param("avatar_url")),
        trim($req->param("wallpaper")),
        trim($req->param("accent_color")),
        trim($req->param("pinned")),
        trim($req->param("muted"))
    );
}

function chats_controller_add_member(Request $req): string {
    return chats_service_add_member($req->token(), trim($req->param("chat_id")), trim($req->param("username")));
}

function chats_controller_remove_member(Request $req): string {
    return chats_service_remove_member($req->token(), trim($req->param("chat_id")), trim($req->param("username")));
}

function chats_controller_delete(Request $req): string {
    return chats_service_delete($req->token(), trim($req->param("chat_id")));
}

function chats_controller_create_invite(Request $req): string {
    return chats_service_create_invite($req->token(), trim($req->param("chat_id")));
}

function chats_controller_join_by_code(Request $req): string {
    return chats_service_join_by_code($req->token(), trim($req->param("code")));
}

function chats_controller_update_roles(Request $req): string {
    $slowStr = trim($req->param("slow_mode_sec"));
    return chats_service_update_roles(
        $req->token(),
        trim($req->param("chat_id")),
        trim($req->param("action")),
        trim($req->param("username")),
        ($slowStr !== "") ? to_int($slowStr) : 0,
        trim($req->param("public_slug"))
    );
}

function chats_controller_create_secret(Request $req): string {
    $ttlStr = trim($req->param("ttl_seconds"));
    return chats_service_create_secret($req->token(), trim($req->param("peer_username")), ($ttlStr !== "") ? to_int($ttlStr) : 60);
}

function chats_controller_set_ttl(Request $req): string {
    return chats_service_set_ttl($req->token(), trim($req->param("chat_id")), to_int(trim($req->param("ttl_seconds"))));
}

function chats_controller_list_scheduled(Request $req): string {
    return chats_service_list_scheduled($req->token(), trim($req->param("chat_id")));
}

function chats_controller_export(Request $req): string {
    return chats_service_export($req->token(), trim($req->param("chat_id")));
}

function chats_controller_mentions(Request $req): string {
    return chats_service_mention_counts($req->token());
}

function chats_controller_create_topic(Request $req): string {
    return chats_service_create_topic(
        $req->token(),
        trim($req->param("chat_id")),
        $req->param("title"),
        $req->param("icon"),
        $req->param("color")
    );
}

function chats_controller_list_topics(Request $req): string {
    return chats_service_list_topics($req->token(), trim($req->param("chat_id")));
}

function chats_controller_update_topic(Request $req): string {
    return chats_service_update_topic(
        $req->token(),
        trim($req->param("topic_id")),
        $req->param("title"),
        $req->param("is_closed"),
        $req->param("pinned")
    );
}

function chats_controller_delete_topic(Request $req): string {
    return chats_service_delete_topic($req->token(), trim($req->param("topic_id")));
}

function chats_controller_archive(Request $req): string {
    return chats_service_archive($req->token(), trim($req->param("chat_id")), trim($req->param("archived")));
}

function chats_controller_mark_unread(Request $req): string {
    return chats_service_mark_unread($req->token(), trim($req->param("chat_id")), trim($req->param("unread")));
}

function chats_controller_clear_history(Request $req): string {
    return chats_service_clear_history($req->token(), trim($req->param("chat_id")));
}

function chats_controller_bulk_delete(Request $req): string {
    return chats_service_bulk_delete($req->token(), trim($req->param("chat_id")), $req->param("message_ids"));
}

function chats_controller_checklist_toggle(Request $req): string {
    return chats_service_checklist_toggle($req->token(), trim($req->param("message_id")), to_int($req->param("item_index")));
}

function chats_controller_set_permissions(Request $req): string {
    return chats_service_set_permissions($req->token(), trim($req->param("chat_id")), $req->param("permissions_json"));
}

function chats_controller_mute_member(Request $req): string {
    return chats_service_mute_member(
        $req->token(),
        trim($req->param("chat_id")),
        $req->param("username"),
        to_int($req->param("duration_sec")),
        $req->param("reason")
    );
}

function chats_controller_list_mutes(Request $req): string {
    return chats_service_list_mutes($req->token(), trim($req->param("chat_id")));
}

function chats_controller_audit_log(Request $req): string {
    return chats_service_audit_log($req->token(), trim($req->param("chat_id")));
}

function chats_controller_get_drafts(Request $req): string {
    return chats_service_get_drafts($req->token());
}

function chats_controller_save_draft(Request $req): string {
    return chats_service_save_draft($req->token(), trim($req->param("chat_id")), $req->param("draft_text"));
}

function chats_controller_set_antispam(Request $req): string {
    return chats_service_set_antispam($req->token(), trim($req->param("chat_id")), $req->param("antispam_json"));
}

function chats_controller_captcha_status(Request $req): string {
    return chats_service_captcha_status($req->token(), trim($req->param("chat_id")));
}

function chats_controller_verify_captcha(Request $req): string {
    return chats_service_verify_captcha($req->token(), trim($req->param("chat_id")));
}

function chats_controller_create_reminder(Request $req): string {
    return chats_service_create_reminder($req->token(), $req->param("text"), to_int($req->param("remind_at")));
}

function chats_controller_list_reminders(Request $req): string {
    return chats_service_list_reminders($req->token());
}

function chats_controller_delete_reminder(Request $req): string {
    return chats_service_delete_reminder($req->token(), trim($req->param("id")));
}

function live_controller_start(Request $req): string {
    return live_service_start($req->token(), trim($req->param("target_type")), trim($req->param("target_id")), $req->param("title"));
}

function live_controller_active(Request $req): string {
    return live_service_active($req->token(), trim($req->param("target_type")), trim($req->param("target_id")));
}

function live_controller_join(Request $req): string {
    return live_service_join($req->token(), trim($req->param("room_id")));
}

function live_controller_leave(Request $req): string {
    return live_service_leave($req->token(), trim($req->param("room_id")));
}

function live_controller_hand(Request $req): string {
    return live_service_raise_hand($req->token(), trim($req->param("room_id")), trim($req->param("raised")));
}

function live_controller_speaker(Request $req): string {
    return live_service_set_speaker($req->token(), trim($req->param("room_id")), $req->param("username"), trim($req->param("grant")));
}

function live_controller_end(Request $req): string {
    return live_service_end($req->token(), trim($req->param("room_id")));
}

function admin_controller_search(Request $req): string {
    return admin_service_search($req->token(), $req->param("q"));
}

function admin_controller_ban(Request $req): string {
    return admin_service_ban_entity(
        $req->token(),
        trim($req->param("target_type")),
        trim($req->param("target_id")),
        $req->param("reason")
    );
}
