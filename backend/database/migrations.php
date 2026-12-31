<?php

function db_migration_applied(string $ver): bool {
    $q = orm_table("schema_migrations");
    $q->select("version");
    $q->where("version", $ver);
    $q->limit(1);
    $row = pg_first_row($q->selectJson());
    return $row["version"] === $ver;
}

function db_migration_mark(string $ver): void {
    $ins = orm_table("schema_migrations");
    $ins->insert([
        "version" => $ver,
        "applied_at" => now_ms()
    ]);
}

function db_migrate(): void {
    pg_sql("CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY, applied_at BIGINT NOT NULL)");

    if (!db_migration_applied("v1_core_schema")) {
        pg_sql("CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, display_name TEXT NOT NULL, password_hash TEXT NOT NULL, bio TEXT NOT NULL DEFAULT '', avatar_url TEXT NOT NULL DEFAULT '', created_at BIGINT NOT NULL)");
        pg_sql("ALTER TABLE users ADD COLUMN IF NOT EXISTS bio TEXT NOT NULL DEFAULT ''");
        pg_sql("ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url TEXT NOT NULL DEFAULT ''");
        pg_sql("ALTER TABLE users ADD COLUMN IF NOT EXISTS email TEXT NOT NULL DEFAULT ''");
        pg_sql("ALTER TABLE users ADD COLUMN IF NOT EXISTS theme TEXT NOT NULL DEFAULT 'dark'");
        pg_sql("ALTER TABLE users ADD COLUMN IF NOT EXISTS accent_color TEXT NOT NULL DEFAULT '#2D81E0'");
        pg_sql("ALTER TABLE users ADD COLUMN IF NOT EXISTS two_fa_enabled BOOLEAN NOT NULL DEFAULT FALSE");
        pg_sql("ALTER TABLE users ADD COLUMN IF NOT EXISTS setup_complete BOOLEAN NOT NULL DEFAULT FALSE");
        pg_sql("CREATE TABLE IF NOT EXISTS oauth_clients (client_id TEXT PRIMARY KEY, client_secret TEXT NOT NULL, name TEXT NOT NULL, redirect_uri TEXT NOT NULL, created_at BIGINT NOT NULL)");
        pg_sql("CREATE TABLE IF NOT EXISTS friendships (id TEXT PRIMARY KEY, user_name TEXT NOT NULL, friend_name TEXT NOT NULL, status TEXT NOT NULL, created_at BIGINT NOT NULL)");
        pg_sql("CREATE TABLE IF NOT EXISTS chats (id TEXT PRIMARY KEY, title TEXT NOT NULL, is_group BOOLEAN NOT NULL DEFAULT FALSE, members TEXT NOT NULL DEFAULT '', created_by TEXT NOT NULL, created_at BIGINT NOT NULL)");
        pg_sql("ALTER TABLE chats ADD COLUMN IF NOT EXISTS members TEXT NOT NULL DEFAULT ''");
        pg_sql("CREATE TABLE IF NOT EXISTS channels (slug TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', owner TEXT NOT NULL DEFAULT '', subscribers INT NOT NULL DEFAULT 0, verified BOOLEAN NOT NULL DEFAULT FALSE, created_at BIGINT NOT NULL)");
        pg_sql("ALTER TABLE channels ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT ''");
        pg_sql("ALTER TABLE channels ADD COLUMN IF NOT EXISTS owner TEXT NOT NULL DEFAULT ''");
        pg_sql("CREATE TABLE IF NOT EXISTS channel_posts (id TEXT PRIMARY KEY, channel_slug TEXT NOT NULL, author TEXT NOT NULL, text TEXT NOT NULL, views INT NOT NULL DEFAULT 1, created_at BIGINT NOT NULL)");
        pg_sql("CREATE TABLE IF NOT EXISTS messages (id TEXT PRIMARY KEY, chat_id TEXT NOT NULL, author TEXT NOT NULL, text TEXT NOT NULL, reactions TEXT NOT NULL DEFAULT '', ts BIGINT NOT NULL)");
        pg_sql("ALTER TABLE messages ADD COLUMN IF NOT EXISTS reactions TEXT NOT NULL DEFAULT ''");
        pg_sql("CREATE TABLE IF NOT EXISTS call_rooms (id TEXT PRIMARY KEY, title TEXT NOT NULL, codec TEXT NOT NULL DEFAULT 'opus-48khz-hd', host TEXT NOT NULL, participants INT NOT NULL DEFAULT 1, created_at BIGINT NOT NULL)");
        pg_sql("CREATE TABLE IF NOT EXISTS device_prekeys (username TEXT PRIMARY KEY, identity_key TEXT NOT NULL, signed_prekey TEXT NOT NULL, updated_at BIGINT NOT NULL)");
        pg_sql("CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id TEXT NOT NULL, username TEXT NOT NULL, device TEXT NOT NULL DEFAULT 'Vondic Web', created_at BIGINT NOT NULL)");
        pg_sql("ALTER TABLE sessions ADD COLUMN IF NOT EXISTS ip TEXT NOT NULL DEFAULT ''");
        pg_sql("ALTER TABLE sessions ADD COLUMN IF NOT EXISTS country TEXT NOT NULL DEFAULT ''");
        pg_sql("ALTER TABLE sessions ADD COLUMN IF NOT EXISTS country_code TEXT NOT NULL DEFAULT ''");
        pg_sql("ALTER TABLE sessions ADD COLUMN IF NOT EXISTS city TEXT NOT NULL DEFAULT ''");
        pg_sql("ALTER TABLE sessions ADD COLUMN IF NOT EXISTS browser TEXT NOT NULL DEFAULT ''");
        pg_sql("ALTER TABLE sessions ADD COLUMN IF NOT EXISTS user_agent TEXT NOT NULL DEFAULT ''");
        pg_sql("ALTER TABLE sessions ADD COLUMN IF NOT EXISTS last_active BIGINT NOT NULL DEFAULT 0");
        pg_sql("CREATE TABLE IF NOT EXISTS bots (id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, display_name TEXT NOT NULL, owner TEXT NOT NULL, token TEXT UNIQUE NOT NULL, webhook_url TEXT NOT NULL DEFAULT '', created_at BIGINT NOT NULL)");
        pg_sql("CREATE TABLE IF NOT EXISTS bot_updates (update_id BIGINT PRIMARY KEY, bot_username TEXT NOT NULL, kind TEXT NOT NULL, chat_id TEXT NOT NULL, from_user TEXT NOT NULL, payload TEXT NOT NULL, ts BIGINT NOT NULL)");
        pg_sql("INSERT INTO users (id, username, display_name, password_hash, bio, setup_complete, created_at) VALUES ('sys_botfather', 'BotFather', 'BotFather', 'system_locked', 'Официальный бот для создания и управления ботами Vondic', TRUE, 1) ON CONFLICT (username) DO NOTHING");
        db_migration_mark("v1_core_schema");
        log_info("Миграция v1_core_schema применена");
    }

    if (!db_migration_applied("v2_chat_personalization")) {
        pg_sql("ALTER TABLE chats ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT ''");
        pg_sql("ALTER TABLE chats ADD COLUMN IF NOT EXISTS avatar_url TEXT NOT NULL DEFAULT ''");
        pg_sql("ALTER TABLE chats ADD COLUMN IF NOT EXISTS wallpaper TEXT NOT NULL DEFAULT 'default'");
        pg_sql("ALTER TABLE chats ADD COLUMN IF NOT EXISTS accent_color TEXT NOT NULL DEFAULT ''");
        pg_sql("ALTER TABLE chats ADD COLUMN IF NOT EXISTS pinned BOOLEAN NOT NULL DEFAULT FALSE");
        pg_sql("ALTER TABLE chats ADD COLUMN IF NOT EXISTS muted BOOLEAN NOT NULL DEFAULT FALSE");
        db_migration_mark("v2_chat_personalization");
        log_info("Миграция v2_chat_personalization применена");
    }

    if (!db_migration_applied("v3_public_api_keys")) {
        pg_sql("ALTER TABLE oauth_clients ADD COLUMN IF NOT EXISTS owner TEXT NOT NULL DEFAULT ''");
        pg_sql("ALTER TABLE oauth_clients ADD COLUMN IF NOT EXISTS api_key TEXT NOT NULL DEFAULT ''");
        db_migration_mark("v3_public_api_keys");
        log_info("Миграция v3_public_api_keys применена");
    }

    if (!db_migration_applied("v4_user_api_key")) {
        pg_sql("ALTER TABLE users ADD COLUMN IF NOT EXISTS api_key TEXT NOT NULL DEFAULT ''");
        db_migration_mark("v4_user_api_key");
        log_info("Миграция v4_user_api_key применена");
    }

    if (!db_migration_applied("v5_chat_ux")) {
        pg_sql("ALTER TABLE messages ADD COLUMN IF NOT EXISTS reply_to_id TEXT NOT NULL DEFAULT ''");
        pg_sql("ALTER TABLE messages ADD COLUMN IF NOT EXISTS reply_author TEXT NOT NULL DEFAULT ''");
        pg_sql("ALTER TABLE messages ADD COLUMN IF NOT EXISTS reply_preview TEXT NOT NULL DEFAULT ''");
        pg_sql("ALTER TABLE messages ADD COLUMN IF NOT EXISTS forwarded_from TEXT NOT NULL DEFAULT ''");
        pg_sql("ALTER TABLE messages ADD COLUMN IF NOT EXISTS pinned BOOLEAN NOT NULL DEFAULT FALSE");
        pg_sql("ALTER TABLE messages ADD COLUMN IF NOT EXISTS read_by TEXT NOT NULL DEFAULT ''");
        db_migration_mark("v5_chat_ux");
        log_info("Миграция v5_chat_ux применена");
    }

    if (!db_migration_applied("v6_channels_groups")) {
        pg_sql("ALTER TABLE channel_posts ADD COLUMN IF NOT EXISTS reactions TEXT NOT NULL DEFAULT ''");
        pg_sql("ALTER TABLE channel_posts ADD COLUMN IF NOT EXISTS comments_count INT NOT NULL DEFAULT 0");
        pg_sql("CREATE TABLE IF NOT EXISTS channel_comments (id TEXT PRIMARY KEY, post_id TEXT NOT NULL, channel_slug TEXT NOT NULL, author TEXT NOT NULL, text TEXT NOT NULL, created_at BIGINT NOT NULL)");
        pg_sql("CREATE TABLE IF NOT EXISTS polls (id TEXT PRIMARY KEY, target_id TEXT NOT NULL, target_type TEXT NOT NULL, question TEXT NOT NULL, options_json TEXT NOT NULL, is_quiz BOOLEAN NOT NULL DEFAULT FALSE, correct_idx INT NOT NULL DEFAULT -1, created_by TEXT NOT NULL, created_at BIGINT NOT NULL)");
        pg_sql("CREATE TABLE IF NOT EXISTS poll_votes (id TEXT PRIMARY KEY, poll_id TEXT NOT NULL, username TEXT NOT NULL, option_idx INT NOT NULL, created_at BIGINT NOT NULL)");
        pg_sql("ALTER TABLE chats ADD COLUMN IF NOT EXISTS invite_code TEXT NOT NULL DEFAULT ''");
        pg_sql("ALTER TABLE chats ADD COLUMN IF NOT EXISTS public_slug TEXT NOT NULL DEFAULT ''");
        pg_sql("ALTER TABLE chats ADD COLUMN IF NOT EXISTS admins TEXT NOT NULL DEFAULT ''");
        pg_sql("ALTER TABLE chats ADD COLUMN IF NOT EXISTS banned TEXT NOT NULL DEFAULT ''");
        pg_sql("ALTER TABLE chats ADD COLUMN IF NOT EXISTS slow_mode_sec INT NOT NULL DEFAULT 0");
        pg_sql("CREATE TABLE IF NOT EXISTS chat_folders (id TEXT PRIMARY KEY, username TEXT NOT NULL, title TEXT NOT NULL, chat_ids TEXT NOT NULL DEFAULT '', created_at BIGINT NOT NULL)");
        db_migration_mark("v6_channels_groups");
        log_info("Миграция v6_channels_groups применена");
    }

    if (!db_migration_applied("v7_privacy_e2ee_media")) {
        pg_sql("CREATE TABLE IF NOT EXISTS blocked_users (id TEXT PRIMARY KEY, blocker TEXT NOT NULL, blocked TEXT NOT NULL, created_at BIGINT NOT NULL)");
        pg_sql("ALTER TABLE users ADD COLUMN IF NOT EXISTS privacy_last_seen TEXT NOT NULL DEFAULT 'everyone'");
        pg_sql("ALTER TABLE users ADD COLUMN IF NOT EXISTS privacy_messages TEXT NOT NULL DEFAULT 'everyone'");
        pg_sql("ALTER TABLE users ADD COLUMN IF NOT EXISTS privacy_calls TEXT NOT NULL DEFAULT 'everyone'");
        pg_sql("ALTER TABLE users ADD COLUMN IF NOT EXISTS privacy_avatar TEXT NOT NULL DEFAULT 'everyone'");
        pg_sql("ALTER TABLE users ADD COLUMN IF NOT EXISTS notif_sound BOOLEAN NOT NULL DEFAULT TRUE");
        pg_sql("ALTER TABLE users ADD COLUMN IF NOT EXISTS notif_mute_until BIGINT NOT NULL DEFAULT 0");
        pg_sql("ALTER TABLE chats ADD COLUMN IF NOT EXISTS is_secret BOOLEAN NOT NULL DEFAULT FALSE");
        pg_sql("ALTER TABLE chats ADD COLUMN IF NOT EXISTS ttl_seconds INT NOT NULL DEFAULT 0");
        pg_sql("ALTER TABLE messages ADD COLUMN IF NOT EXISTS expires_at BIGINT NOT NULL DEFAULT 0");
        pg_sql("ALTER TABLE messages ADD COLUMN IF NOT EXISTS is_e2ee BOOLEAN NOT NULL DEFAULT FALSE");
        db_migration_mark("v7_privacy_e2ee_media");
        log_info("Миграция v7_privacy_e2ee_media применена");
    }

    if (!db_migration_applied("v8_ecosystem")) {
        pg_sql("ALTER TABLE messages ADD COLUMN IF NOT EXISTS scheduled_at BIGINT NOT NULL DEFAULT 0");
        pg_sql("CREATE TABLE IF NOT EXISTS stories (id TEXT PRIMARY KEY, author TEXT NOT NULL, media_url TEXT NOT NULL DEFAULT '', caption TEXT NOT NULL DEFAULT '', bg_color TEXT NOT NULL DEFAULT '#0077FF', views INT NOT NULL DEFAULT 0, created_at BIGINT NOT NULL, expires_at BIGINT NOT NULL)");
        db_migration_mark("v8_ecosystem");
        log_info("Миграция v8_ecosystem применена");
    }

    if (!db_migration_applied("v9_db_indexes")) {
        pg_sql("CREATE INDEX IF NOT EXISTS idx_messages_chat_ts ON messages (chat_id, ts DESC)");
        pg_sql("CREATE INDEX IF NOT EXISTS idx_messages_author ON messages (author)");
        pg_sql("CREATE INDEX IF NOT EXISTS idx_messages_scheduled ON messages (chat_id, scheduled_at) WHERE scheduled_at > 0");
        pg_sql("CREATE INDEX IF NOT EXISTS idx_messages_expires ON messages (chat_id, expires_at) WHERE expires_at > 0");
        pg_sql("CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions (username, created_at DESC)");
        pg_sql("CREATE INDEX IF NOT EXISTS idx_friendships_pair ON friendships (user_name, friend_name, status)");
        pg_sql("CREATE INDEX IF NOT EXISTS idx_channel_posts_slug_ts ON channel_posts (channel_slug, created_at DESC)");
        pg_sql("CREATE INDEX IF NOT EXISTS idx_channel_comments_post ON channel_comments (post_id, created_at ASC)");
        pg_sql("CREATE INDEX IF NOT EXISTS idx_polls_target ON polls (target_id, created_at DESC)");
        pg_sql("CREATE INDEX IF NOT EXISTS idx_poll_votes_poll ON poll_votes (poll_id, username)");
        pg_sql("CREATE INDEX IF NOT EXISTS idx_stories_expires ON stories (expires_at DESC)");
        pg_sql("CREATE INDEX IF NOT EXISTS idx_blocked_pair ON blocked_users (blocker, blocked)");
        pg_sql("CREATE INDEX IF NOT EXISTS idx_oauth_owner ON oauth_clients (owner)");
        pg_sql("CREATE INDEX IF NOT EXISTS idx_oauth_apikey ON oauth_clients (api_key)");
        pg_sql("CREATE INDEX IF NOT EXISTS idx_users_apikey ON users (api_key)");
        db_migration_mark("v9_db_indexes");
        log_info("Миграция v9_db_indexes применена (15 индексов PostgreSQL)");
    }

    if (!db_migration_applied("v10_channel_subscriptions")) {
        pg_sql("CREATE TABLE IF NOT EXISTS channel_subscriptions (id TEXT PRIMARY KEY, channel_slug TEXT NOT NULL, username TEXT NOT NULL, created_at BIGINT NOT NULL)");
        pg_sql("CREATE INDEX IF NOT EXISTS idx_ch_subs_user ON channel_subscriptions (username, channel_slug)");
        pg_sql("CREATE INDEX IF NOT EXISTS idx_ch_subs_slug ON channel_subscriptions (channel_slug)");
        db_migration_mark("v10_channel_subscriptions");
        log_info("Миграция v10_channel_subscriptions применена");
    }

    if (!db_migration_applied("v11_reactions_and_pins")) {
        pg_sql("CREATE TABLE IF NOT EXISTS user_reactions (id TEXT PRIMARY KEY, target_type TEXT NOT NULL, target_id TEXT NOT NULL, username TEXT NOT NULL, emoji TEXT NOT NULL, created_at BIGINT NOT NULL)");
        pg_sql("CREATE INDEX IF NOT EXISTS idx_user_reactions_target ON user_reactions (target_type, target_id, created_at ASC)");
        pg_sql("CREATE TABLE IF NOT EXISTS pinned_messages (id TEXT PRIMARY KEY, chat_id TEXT NOT NULL, message_id TEXT NOT NULL, pinned_by TEXT NOT NULL, scope TEXT NOT NULL DEFAULT 'all', created_at BIGINT NOT NULL)");
        pg_sql("CREATE INDEX IF NOT EXISTS idx_pinned_chat ON pinned_messages (chat_id, created_at ASC)");
        db_migration_mark("v11_reactions_and_pins");
        log_info("Миграция v11_reactions_and_pins применена");
    }

    if (!db_migration_applied("v12_channel_avatar")) {
        pg_sql("ALTER TABLE channels ADD COLUMN IF NOT EXISTS avatar_url TEXT NOT NULL DEFAULT ''");
        db_migration_mark("v12_channel_avatar");
        log_info("Миграция v12_channel_avatar применена");
    }

    if (!db_migration_applied("v13_call_lifecycle")) {
        pg_sql("ALTER TABLE call_rooms ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'calling'");
        pg_sql("ALTER TABLE call_rooms ADD COLUMN IF NOT EXISTS is_group BOOLEAN NOT NULL DEFAULT FALSE");
        pg_sql("ALTER TABLE call_rooms ADD COLUMN IF NOT EXISTS active_members TEXT NOT NULL DEFAULT ''");
        pg_sql("ALTER TABLE call_rooms ADD COLUMN IF NOT EXISTS ended_at BIGINT NOT NULL DEFAULT 0");
        db_migration_mark("v13_call_lifecycle");
        log_info("Миграция v13_call_lifecycle применена");
    }

    if (!db_migration_applied("v14_web_push")) {
        pg_sql("CREATE TABLE IF NOT EXISTS push_subscriptions (id TEXT PRIMARY KEY, username TEXT NOT NULL, endpoint TEXT UNIQUE NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL, user_agent TEXT NOT NULL DEFAULT '', created_at BIGINT NOT NULL)");
        pg_sql("CREATE INDEX IF NOT EXISTS idx_push_subs_user ON push_subscriptions (username)");
        db_migration_mark("v14_web_push");
        log_info("Миграция v14_web_push применена");
    }

    if (!db_migration_applied("v15_system_bot_private_channels_botmod")) {
        pg_sql("INSERT INTO users (id, username, display_name, password_hash, bio, avatar_url, setup_complete, created_at) VALUES ('sys_vondic', 'Vondic', 'Вондик', 'system_locked', 'Официальный системный бот Vondic: уведомления о входах, коды подтверждения и заявки в каналы', '/logo.png', TRUE, 1) ON CONFLICT (username) DO NOTHING");
        pg_sql("ALTER TABLE bots ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT ''");
        pg_sql("ALTER TABLE bots ADD COLUMN IF NOT EXISTS avatar_url TEXT NOT NULL DEFAULT ''");
        pg_sql("ALTER TABLE bots ADD COLUMN IF NOT EXISTS commands TEXT NOT NULL DEFAULT ''");
        pg_sql("ALTER TABLE channels ADD COLUMN IF NOT EXISTS is_private BOOLEAN NOT NULL DEFAULT FALSE");
        pg_sql("CREATE TABLE IF NOT EXISTS channel_join_requests (id TEXT PRIMARY KEY, channel_slug TEXT NOT NULL, username TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', created_at BIGINT NOT NULL)");
        pg_sql("CREATE INDEX IF NOT EXISTS idx_ch_req_slug ON channel_join_requests (channel_slug, status)");
        pg_sql("CREATE INDEX IF NOT EXISTS idx_ch_req_user ON channel_join_requests (username, status)");
        db_migration_mark("v15_system_bot_private_channels_botmod");
        log_info("Миграция v15_system_bot_private_channels_botmod применена");
    }

    if (!db_migration_applied("v16_cloud_password_and_recovery")) {
        pg_sql("ALTER TABLE users ADD COLUMN IF NOT EXISTS cloud_password_hash TEXT NOT NULL DEFAULT ''");
        pg_sql("ALTER TABLE users ADD COLUMN IF NOT EXISTS registration_ip TEXT NOT NULL DEFAULT ''");
        db_migration_mark("v16_cloud_password_and_recovery");
        log_info("Миграция v16_cloud_password_and_recovery применена");
    }

    if (!db_migration_applied("v17_system_2fa_lockdown")) {
        pg_sql("ALTER TABLE users ADD COLUMN IF NOT EXISTS two_fa_mode TEXT NOT NULL DEFAULT 'email'");
        db_migration_mark("v17_system_2fa_lockdown");
        log_info("Миграция v17_system_2fa_lockdown применена");
    }

    if (!db_migration_applied("v18_roles_and_support")) {
        pg_sql("ALTER TABLE users ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'user'");
        pg_sql("CREATE TABLE IF NOT EXISTS support_tickets (id TEXT PRIMARY KEY, username TEXT NOT NULL DEFAULT '', guest_key TEXT NOT NULL DEFAULT '', category TEXT NOT NULL DEFAULT 'custom', status TEXT NOT NULL DEFAULT 'open', bot_step TEXT NOT NULL DEFAULT '', ip TEXT NOT NULL DEFAULT '', country TEXT NOT NULL DEFAULT '', city TEXT NOT NULL DEFAULT '', subject TEXT NOT NULL DEFAULT '', created_at BIGINT NOT NULL, updated_at BIGINT NOT NULL)");
        pg_sql("CREATE INDEX IF NOT EXISTS idx_support_tickets_status ON support_tickets (status, updated_at DESC)");
        pg_sql("CREATE INDEX IF NOT EXISTS idx_support_tickets_user ON support_tickets (username, updated_at DESC)");
        pg_sql("CREATE TABLE IF NOT EXISTS support_messages (id TEXT PRIMARY KEY, ticket_id TEXT NOT NULL, sender TEXT NOT NULL, sender_role TEXT NOT NULL DEFAULT 'user', text TEXT NOT NULL, created_at BIGINT NOT NULL)");
        pg_sql("CREATE INDEX IF NOT EXISTS idx_support_msgs_ticket ON support_messages (ticket_id, created_at ASC)");
        db_migration_mark("v18_roles_and_support");
        log_info("Миграция v18_roles_and_support применена");
    }

    if (!db_migration_applied("v19_roles_strict_db_only")) {
        pg_sql("UPDATE users SET role = 'user' WHERE role <> 'user' OR role IS NULL OR role = ''");
        db_migration_mark("v19_roles_strict_db_only");
        log_info("Миграция v19_roles_strict_db_only применена (все роли сброшены в user; admin назначается только через БД)");
    }

    if (!db_migration_applied("v20_bots_v2")) {
        pg_sql("ALTER TABLE bots ADD COLUMN IF NOT EXISTS webhook_secret TEXT NOT NULL DEFAULT ''");
        pg_sql("ALTER TABLE bots ADD COLUMN IF NOT EXISTS allow_groups BOOLEAN NOT NULL DEFAULT TRUE");
        pg_sql("ALTER TABLE bots ADD COLUMN IF NOT EXISTS allow_inline BOOLEAN NOT NULL DEFAULT TRUE");
        pg_sql("CREATE TABLE IF NOT EXISTS bot_inline_results (query_id TEXT PRIMARY KEY, bot_username TEXT NOT NULL, results_json TEXT NOT NULL DEFAULT '[]', created_at BIGINT NOT NULL)");
        pg_sql("CREATE INDEX IF NOT EXISTS idx_bot_updates_bot_id ON bot_updates (bot_username, update_id ASC)");
        db_migration_mark("v20_bots_v2");
        log_info("Миграция v20_bots_v2 применена (webhooks, inline queries, bot group permissions)");
    }

    if (!db_migration_applied("v21_stickers_topics_mentions_analytics")) {
        pg_sql("CREATE TABLE IF NOT EXISTS sticker_packs (slug TEXT PRIMARY KEY, title TEXT NOT NULL, author TEXT NOT NULL, cover_url TEXT NOT NULL DEFAULT '', is_public BOOLEAN NOT NULL DEFAULT TRUE, installs INT NOT NULL DEFAULT 1, created_at BIGINT NOT NULL)");
        pg_sql("CREATE TABLE IF NOT EXISTS stickers (id TEXT PRIMARY KEY, pack_slug TEXT NOT NULL, url TEXT NOT NULL, emoji TEXT NOT NULL DEFAULT '✨', label TEXT NOT NULL DEFAULT '', sort_order INT NOT NULL DEFAULT 0, created_at BIGINT NOT NULL)");
        pg_sql("CREATE INDEX IF NOT EXISTS idx_stickers_pack ON stickers (pack_slug, sort_order ASC)");
        pg_sql("CREATE TABLE IF NOT EXISTS user_sticker_packs (id TEXT PRIMARY KEY, username TEXT NOT NULL, pack_slug TEXT NOT NULL, created_at BIGINT NOT NULL)");
        pg_sql("CREATE INDEX IF NOT EXISTS idx_user_packs_user ON user_sticker_packs (username, created_at DESC)");
        pg_sql("CREATE TABLE IF NOT EXISTS chat_topics (id TEXT PRIMARY KEY, chat_id TEXT NOT NULL, title TEXT NOT NULL, icon TEXT NOT NULL DEFAULT '💬', color TEXT NOT NULL DEFAULT '#2D81E0', created_by TEXT NOT NULL, is_closed BOOLEAN NOT NULL DEFAULT FALSE, pinned BOOLEAN NOT NULL DEFAULT FALSE, created_at BIGINT NOT NULL)");
        pg_sql("CREATE INDEX IF NOT EXISTS idx_chat_topics_chat ON chat_topics (chat_id, pinned DESC, created_at ASC)");
        pg_sql("ALTER TABLE messages ADD COLUMN IF NOT EXISTS topic_id TEXT NOT NULL DEFAULT ''");
        pg_sql("ALTER TABLE messages ADD COLUMN IF NOT EXISTS mentions TEXT NOT NULL DEFAULT ''");
        pg_sql("CREATE INDEX IF NOT EXISTS idx_messages_topic ON messages (chat_id, topic_id, ts DESC)");
        pg_sql("ALTER TABLE channel_posts ADD COLUMN IF NOT EXISTS scheduled_at BIGINT NOT NULL DEFAULT 0");
        pg_sql("CREATE INDEX IF NOT EXISTS idx_channel_posts_sched ON channel_posts (channel_slug, scheduled_at) WHERE scheduled_at > 0");
        pg_sql("CREATE TABLE IF NOT EXISTS channel_stats_daily (id TEXT PRIMARY KEY, channel_slug TEXT NOT NULL, day_key TEXT NOT NULL, views INT NOT NULL DEFAULT 0, new_subs INT NOT NULL DEFAULT 0, unsubs INT NOT NULL DEFAULT 0, reactions INT NOT NULL DEFAULT 0, comments INT NOT NULL DEFAULT 0)");
        pg_sql("CREATE INDEX IF NOT EXISTS idx_channel_stats_slug_day ON channel_stats_daily (channel_slug, day_key DESC)");
        pg_sql("CREATE INDEX IF NOT EXISTS idx_fts_users ON users USING GIN (to_tsvector('simple', coalesce(username,'') || ' ' || coalesce(display_name,'') || ' ' || coalesce(bio,'')))");
        pg_sql("CREATE INDEX IF NOT EXISTS idx_fts_channels ON channels USING GIN (to_tsvector('simple', coalesce(slug,'') || ' ' || coalesce(title,'') || ' ' || coalesce(description,'')))");
        pg_sql("CREATE INDEX IF NOT EXISTS idx_fts_posts ON channel_posts USING GIN (to_tsvector('simple', coalesce(text,'')))");
        db_migration_mark("v21_stickers_topics_mentions_analytics");
        log_info("Миграция v21_stickers_topics_mentions_analytics применена");
    }

    if (!db_migration_applied("v22_calls_v2")) {
        pg_sql("ALTER TABLE call_rooms ADD COLUMN IF NOT EXISTS chat_id TEXT NOT NULL DEFAULT ''");
        pg_sql("ALTER TABLE call_rooms ADD COLUMN IF NOT EXISTS invited_users TEXT NOT NULL DEFAULT ''");
        pg_sql("ALTER TABLE call_rooms ADD COLUMN IF NOT EXISTS with_video BOOLEAN NOT NULL DEFAULT FALSE");
        pg_sql("ALTER TABLE call_rooms ADD COLUMN IF NOT EXISTS e2ee_enabled BOOLEAN NOT NULL DEFAULT FALSE");
        pg_sql("ALTER TABLE call_rooms ADD COLUMN IF NOT EXISTS recording_active BOOLEAN NOT NULL DEFAULT FALSE");
        pg_sql("CREATE INDEX IF NOT EXISTS idx_call_rooms_host_ts ON call_rooms (host, created_at DESC)");
        db_migration_mark("v22_calls_v2");
        log_info("Миграция v22_calls_v2 применена");
    }

    if (!db_migration_applied("v23_security_e2ee_totp_passkeys_qr")) {
        pg_sql("CREATE EXTENSION IF NOT EXISTS pgcrypto");
        pg_sql("ALTER TABLE device_prekeys ADD COLUMN IF NOT EXISTS one_time_prekeys TEXT NOT NULL DEFAULT '[]'");
        pg_sql("ALTER TABLE device_prekeys ADD COLUMN IF NOT EXISTS key_fingerprint TEXT NOT NULL DEFAULT ''");
        pg_sql("ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_secret TEXT NOT NULL DEFAULT ''");
        pg_sql("ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_enabled BOOLEAN NOT NULL DEFAULT FALSE");
        pg_sql("CREATE TABLE IF NOT EXISTS webauthn_credentials (id TEXT PRIMARY KEY, username TEXT NOT NULL, credential_id TEXT UNIQUE NOT NULL, public_key TEXT NOT NULL, device_name TEXT NOT NULL DEFAULT 'Passkey', sign_count INT NOT NULL DEFAULT 0, created_at BIGINT NOT NULL, last_used BIGINT NOT NULL DEFAULT 0)");
        pg_sql("CREATE INDEX IF NOT EXISTS idx_webauthn_user ON webauthn_credentials (username, created_at DESC)");
        pg_sql("CREATE TABLE IF NOT EXISTS qr_login_sessions (id TEXT PRIMARY KEY, secret TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', username TEXT NOT NULL DEFAULT '', token TEXT NOT NULL DEFAULT '', device_info TEXT NOT NULL DEFAULT '', expires_at BIGINT NOT NULL, created_at BIGINT NOT NULL)");
        pg_sql("CREATE INDEX IF NOT EXISTS idx_qr_login_exp ON qr_login_sessions (expires_at)");
        db_migration_mark("v23_security_e2ee_totp_passkeys_qr");
        log_info("Миграция v23_security_e2ee_totp_passkeys_qr применена");
    }

    if (!db_migration_applied("v24_telegram_parity")) {
        pg_sql("ALTER TABLE chats ADD COLUMN IF NOT EXISTS archived BOOLEAN NOT NULL DEFAULT FALSE");
        pg_sql("ALTER TABLE chats ADD COLUMN IF NOT EXISTS marked_unread BOOLEAN NOT NULL DEFAULT FALSE");
        pg_sql("ALTER TABLE chats ADD COLUMN IF NOT EXISTS permissions_json TEXT NOT NULL DEFAULT '{}'");
        pg_sql("ALTER TABLE messages ADD COLUMN IF NOT EXISTS silent BOOLEAN NOT NULL DEFAULT FALSE");
        pg_sql("CREATE TABLE IF NOT EXISTS chat_mutes (id TEXT PRIMARY KEY, chat_id TEXT NOT NULL, username TEXT NOT NULL, muted_until BIGINT NOT NULL, reason TEXT NOT NULL DEFAULT '', muted_by TEXT NOT NULL, created_at BIGINT NOT NULL)");
        pg_sql("CREATE INDEX IF NOT EXISTS idx_chat_mutes_lookup ON chat_mutes (chat_id, username)");
        pg_sql("CREATE TABLE IF NOT EXISTS chat_audit_log (id TEXT PRIMARY KEY, chat_id TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL DEFAULT '', details TEXT NOT NULL DEFAULT '', created_at BIGINT NOT NULL)");
        pg_sql("CREATE INDEX IF NOT EXISTS idx_chat_audit_chat ON chat_audit_log (chat_id, created_at DESC)");
        pg_sql("ALTER TABLE channels ADD COLUMN IF NOT EXISTS discussion_chat_id TEXT NOT NULL DEFAULT ''");
        pg_sql("ALTER TABLE chat_folders ADD COLUMN IF NOT EXISTS share_code TEXT NOT NULL DEFAULT ''");
        pg_sql("ALTER TABLE users ADD COLUMN IF NOT EXISTS emoji_status TEXT NOT NULL DEFAULT ''");
        pg_sql("ALTER TABLE users ADD COLUMN IF NOT EXISTS emoji_status_until BIGINT NOT NULL DEFAULT 0");
        pg_sql("ALTER TABLE users ADD COLUMN IF NOT EXISTS inactivity_months INT NOT NULL DEFAULT 0");
        pg_sql("ALTER TABLE users ADD COLUMN IF NOT EXISTS privacy_forward TEXT NOT NULL DEFAULT 'everyone'");
        pg_sql("ALTER TABLE users ADD COLUMN IF NOT EXISTS privacy_exceptions_json TEXT NOT NULL DEFAULT '{}'");
        db_migration_mark("v24_telegram_parity");
        log_info("Миграция v24_telegram_parity применена");
    }

    if (!db_migration_applied("v25_ux_rooms_moderation_bans")) {
        pg_sql("ALTER TABLE users ADD COLUMN IF NOT EXISTS is_banned BOOLEAN NOT NULL DEFAULT FALSE");
        pg_sql("ALTER TABLE users ADD COLUMN IF NOT EXISTS banned_at BIGINT NOT NULL DEFAULT 0");
        pg_sql("ALTER TABLE users ADD COLUMN IF NOT EXISTS banned_reason TEXT NOT NULL DEFAULT ''");
        pg_sql("ALTER TABLE bots ADD COLUMN IF NOT EXISTS is_banned BOOLEAN NOT NULL DEFAULT FALSE");
        pg_sql("ALTER TABLE chats ADD COLUMN IF NOT EXISTS is_banned BOOLEAN NOT NULL DEFAULT FALSE");
        pg_sql("ALTER TABLE chats ADD COLUMN IF NOT EXISTS banned_reason TEXT NOT NULL DEFAULT ''");
        pg_sql("ALTER TABLE chats ADD COLUMN IF NOT EXISTS antispam_json TEXT NOT NULL DEFAULT '{}'");
        pg_sql("CREATE TABLE IF NOT EXISTS link_previews (url_hash TEXT PRIMARY KEY, url TEXT NOT NULL, domain TEXT NOT NULL DEFAULT '', title TEXT NOT NULL DEFAULT '', description TEXT NOT NULL DEFAULT '', image TEXT NOT NULL DEFAULT '', fetched_at BIGINT NOT NULL)");
        pg_sql("CREATE TABLE IF NOT EXISTS chat_drafts (id TEXT PRIMARY KEY, username TEXT NOT NULL, chat_id TEXT NOT NULL, draft_text TEXT NOT NULL DEFAULT '', updated_at BIGINT NOT NULL)");
        pg_sql("CREATE INDEX IF NOT EXISTS idx_chat_drafts_user ON chat_drafts (username, updated_at DESC)");
        pg_sql("CREATE TABLE IF NOT EXISTS live_rooms (id TEXT PRIMARY KEY, target_type TEXT NOT NULL, target_id TEXT NOT NULL, title TEXT NOT NULL, host TEXT NOT NULL, speakers TEXT NOT NULL DEFAULT '', listeners TEXT NOT NULL DEFAULT '', raised_hands TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'live', created_at BIGINT NOT NULL, ended_at BIGINT NOT NULL DEFAULT 0)");
        pg_sql("CREATE INDEX IF NOT EXISTS idx_live_rooms_target ON live_rooms (target_type, target_id, status)");
        pg_sql("CREATE TABLE IF NOT EXISTS group_captcha_verified (id TEXT PRIMARY KEY, chat_id TEXT NOT NULL, username TEXT NOT NULL, verified_at BIGINT NOT NULL)");
        pg_sql("CREATE INDEX IF NOT EXISTS idx_group_captcha_lookup ON group_captcha_verified (chat_id, username)");
        pg_sql("CREATE TABLE IF NOT EXISTS saved_reminders (id TEXT PRIMARY KEY, username TEXT NOT NULL, text TEXT NOT NULL, remind_at BIGINT NOT NULL, delivered BOOLEAN NOT NULL DEFAULT FALSE, created_at BIGINT NOT NULL)");
        pg_sql("CREATE INDEX IF NOT EXISTS idx_saved_reminders_due ON saved_reminders (username, delivered, remind_at ASC)");
        db_migration_mark("v25_ux_rooms_moderation_bans");
        log_info("Миграция v25_ux_rooms_moderation_bans применена");
    }

    if (!db_migration_applied("v26_channel_ban_and_deleted_bots")) {
        pg_sql("ALTER TABLE channels ADD COLUMN IF NOT EXISTS is_banned BOOLEAN NOT NULL DEFAULT FALSE");
        pg_sql("ALTER TABLE channels ADD COLUMN IF NOT EXISTS banned_reason TEXT NOT NULL DEFAULT ''");
        pg_sql("UPDATE chats c SET is_banned = TRUE, title = 'Удаленный аккаунт', avatar_url = '', description = '' WHERE c.is_group = FALSE AND c.id NOT LIKE 'saved_%' AND EXISTS (SELECT 1 FROM unnest(string_to_array(trim(both ',' from c.members), ',')) AS m WHERE m <> '' AND lower(m) NOT IN ('vondic','botfather') AND (NOT EXISTS (SELECT 1 FROM users u WHERE lower(u.username) = lower(m)) OR EXISTS (SELECT 1 FROM users u WHERE lower(u.username) = lower(m) AND u.is_banned = TRUE) OR EXISTS (SELECT 1 FROM bots b WHERE lower(b.username) = lower(m) AND b.is_banned = TRUE)))");
        pg_sql("DELETE FROM messages WHERE chat_id IN (SELECT id FROM chats WHERE is_banned = TRUE)");
        db_migration_mark("v26_channel_ban_and_deleted_bots");
        log_info("Миграция v26_channel_ban_and_deleted_bots применена");
    }

    if (!db_migration_applied("v27_channel_archive")) {
        pg_sql("ALTER TABLE channel_subscriptions ADD COLUMN IF NOT EXISTS archived BOOLEAN NOT NULL DEFAULT FALSE");
        db_migration_mark("v27_channel_archive");
        log_info("Миграция v27_channel_archive применена");
    }

    log_info("Схема PostgreSQL актуальна (versioned migrations)");
}
