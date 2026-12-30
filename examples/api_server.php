<?php

class ChannelInfo {
    public string $slug;
    public string $title;
    public int $subs;

    public function __construct(string $slug, string $title, int $subs) {
        $this->slug = $slug;
        $this->title = $title;
        $this->subs = $subs;
    }

    public function toJson(): string {
        return json_encode([
            "slug" => $this->slug,
            "title" => $this->title,
            "subscribers" => $this->subs
        ]);
    }
}

function handle_request(string $method, string $path, string $body): string {
    if ($path === "/health") {
        return json_encode([
            "status" => "ok",
            "compiler" => "vphpc-rust",
            "runtime" => "native-cpp20"
        ]);
    }

    if ($path === "/api/channel") {
        $ch = new ChannelInfo("design_tech", "Design & Tech", 48200);
        return $ch->toJson();
    }

    if ($method === "POST" && $path === "/api/echo") {
        $data = json_decode($body);
        return json_encode([
            "received" => "true",
            "text" => $data["text"]
        ]);
    }

    return json_encode([
        "error" => "not_found",
        "method" => $method,
        "path" => $path
    ]);
}

vphp_http_serve(8080, "handle_request");
