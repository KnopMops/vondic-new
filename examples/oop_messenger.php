<?php

class Channel {
    public string $title;
    public int $subscribers;
    public array $posts;

    public function __construct(string $title, int $subscribers) {
        $this->title = $title;
        $this->subscribers = $subscribers;
        $this->posts = [];
    }

    public function publish(string $text): void {
        $this->posts[] = $text;
    }

    public function summary(): string {
        return json_encode([
            "title" => $this->title,
            "subscribers" => $this->subscribers,
            "post_count" => count($this->posts)
        ]);
    }
}

$ch = new Channel("Design & Tech", 48200);
$ch->publish("Vondic v1.0 launched with native VPHP backend!");
$ch->publish("Discord-grade 48kHz voice calls are now live.");

echo "Channel JSON: " . $ch->summary() . "\n";
echo "Posts:\n";
foreach ($ch->posts as $i => $post) {
    echo "  [" . $i . "] " . $post . "\n";
}

$parsed = json_decode($ch->summary());
echo "Decoded title: " . $parsed["title"] . "\n";
