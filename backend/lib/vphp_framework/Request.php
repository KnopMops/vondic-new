<?php

class Request {
    public string $method;
    public string $path;
    public string $body;

    public function __construct(string $method, string $path, string $body) {
        $this->method = $method;
        $this->path = $path;
        $this->body = $body;
    }

    public function isGet(): bool {
        return $this->method === "GET";
    }

    public function isPost(): bool {
        return $this->method === "POST";
    }

    public function json(): array {
        return json_decode($this->body);
    }
}
