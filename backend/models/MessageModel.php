<?php

class MessageModel {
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
