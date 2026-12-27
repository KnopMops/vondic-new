<?php

class CallRoomModel {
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
