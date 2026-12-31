<?php

class Request {
    public string $method;
    public string $path;
    public string $rawPath;
    public string $body;

    public function __construct(string $method, string $path, string $body) {
        $this->method = $method;
        $this->rawPath = $path;
        $this->path = path_clean($path);
        $this->body = $body;
    }

    public function isGet(): bool {
        return $this->method === "GET";
    }

    public function isPost(): bool {
        return $this->method === "POST";
    }

    public function isPut(): bool {
        return $this->method === "PUT";
    }

    public function isDelete(): bool {
        return $this->method === "DELETE";
    }

    public function isPatch(): bool {
        return $this->method === "PATCH";
    }

    public function input(string $key, string $defaultVal = ""): string {
        $v = trim($this->param($key));
        if ($v !== "") {
            return $v;
        }
        $q = trim($this->query($key));
        if ($q !== "") {
            return $q;
        }
        return $defaultVal;
    }

    public function intInput(string $key, int $defaultVal = 0): int {
        $v = $this->input($key);
        return ($v !== "") ? to_int($v) : $defaultVal;
    }

    public function boolInput(string $key): bool {
        $v = strtolower($this->input($key));
        return $v === "true" || $v === "1" || $v === "yes";
    }

    public function has(string $key): bool {
        return $this->input($key) !== "";
    }

    public function ip(): string {
        return req_client_ip();
    }

    public function userAgent(): string {
        return req_user_agent();
    }

    public function json(): array {
        return json_decode($this->body);
    }

    public function param(string $key): string {
        $data = json_decode($this->body);
        return $data[$key];
    }

    public function token(): string {
        $t = trim($this->param("token"));
        if ($t !== "") {
            return $t;
        }
        $hdr = trim(req_auth_token());
        if ($hdr !== "") {
            return $hdr;
        }
        return "";
    }

    public function apiKey(): string {
        $k = trim(req_api_key());
        if ($k !== "") {
            return $k;
        }
        return trim($this->param("api_key"));
    }

    public function query(string $key): string {
        return query_get($this->rawPath, $key);
    }

    public function pathStartsWith(string $prefix): bool {
        return str_starts_with($this->path, $prefix);
    }

    public function pathTail(string $prefix): string {
        return str_after($this->path, $prefix);
    }
}
