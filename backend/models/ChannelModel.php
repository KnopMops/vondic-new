<?php

class ChannelModel {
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
