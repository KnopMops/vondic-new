<?php

class Route {
    public string $method;
    public string $path;

    public function __construct(string $method, string $path) {
        $this->method = $method;
        $this->path = $path;
    }

    public function matches(Request $req): bool {
        return $req->method === $this->method && $req->path === $this->path;
    }
}

function route_is(Request $req, string $method, string $path): bool {
    return $req->method === $method && $req->path === $path;
}

function route_prefix(Request $req, string $method, string $prefix): bool {
    return $req->method === $method && $req->pathStartsWith($prefix);
}
