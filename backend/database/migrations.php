<?php

function db_migrate(): void {
    pg_sql("CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, display_name TEXT NOT NULL, password_hash TEXT NOT NULL, created_at BIGINT NOT NULL)");
    pg_sql("CREATE TABLE IF NOT EXISTS oauth_clients (client_id TEXT PRIMARY KEY, client_secret TEXT NOT NULL, name TEXT NOT NULL, redirect_uri TEXT NOT NULL, created_at BIGINT NOT NULL)");
    pg_sql("CREATE TABLE IF NOT EXISTS channels (slug TEXT PRIMARY KEY, title TEXT NOT NULL, subscribers INT NOT NULL DEFAULT 0, verified BOOLEAN NOT NULL DEFAULT FALSE, created_at BIGINT NOT NULL)");
    pg_sql("CREATE TABLE IF NOT EXISTS messages (id TEXT PRIMARY KEY, chat_id TEXT NOT NULL, author TEXT NOT NULL, text TEXT NOT NULL, ts BIGINT NOT NULL)");
    echo "[vondic] Миграции PostgreSQL применены (таблицы: users, oauth_clients, channels, messages)\n";
}
