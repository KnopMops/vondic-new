<?php

class User {
    public string $id;
    public string $username;
    public string $displayName;
    public bool $online;

    public function __construct(string $id, string $username, string $displayName, bool $online) {
        $this->id = $id;
        $this->username = $username;
        $this->displayName = $displayName;
        $this->online = $online;
    }

    public function toJson(): string {
        return json_encode([
            "id" => $this->id,
            "username" => $this->username,
            "display_name" => $this->displayName,
            "online" => $this->online
        ]);
    }
}

class Channel {
    public string $slug;
    public string $title;
    public int $subscribers;
    public bool $verified;

    public function __construct(string $slug, string $title, int $subscribers, bool $verified) {
        $this->slug = $slug;
        $this->title = $title;
        $this->subscribers = $subscribers;
        $this->verified = $verified;
    }

    public function toJson(): string {
        return json_encode([
            "slug" => $this->slug,
            "title" => $this->title,
            "subscribers" => $this->subscribers,
            "verified" => $this->verified
        ]);
    }
}

class Message {
    public string $id;
    public string $chatId;
    public string $author;
    public string $text;
    public int $ts;

    public function __construct(string $id, string $chatId, string $author, string $text, int $ts) {
        $this->id = $id;
        $this->chatId = $chatId;
        $this->author = $author;
        $this->text = $text;
        $this->ts = $ts;
    }

    public function toJson(): string {
        return json_encode([
            "id" => $this->id,
            "chat_id" => $this->chatId,
            "author" => $this->author,
            "text" => $this->text,
            "ts" => $this->ts
        ]);
    }
}

class CallRoom {
    public string $id;
    public string $title;
    public string $codec;
    public int $participants;

    public function __construct(string $id, string $title, int $participants) {
        $this->id = $id;
        $this->title = $title;
        $this->codec = "opus-48khz-hd";
        $this->participants = $participants;
    }

    public function toJson(): string {
        return json_encode([
            "id" => $this->id,
            "title" => $this->title,
            "codec" => $this->codec,
            "participants" => $this->participants
        ]);
    }
}
