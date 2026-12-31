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

// VPHP Framework v2.0 — Parameterized Routing: /api/users/{id}/posts/{post_id}
function route_match(Request $req, string $method, string $pattern): bool {
    if ($req->method !== $method) {
        return false;
    }
    $pSegs = explode("/", trim($pattern));
    $rSegs = explode("/", trim($req->path));
    if (count($pSegs) !== count($rSegs)) {
        return false;
    }
    $n = count($pSegs);
    for ($i = 0; $i < $n; $i = $i + 1) {
        $ps = $pSegs[$i];
        $rs = $rSegs[$i];
        if (str_starts_with($ps, "{") && str_ends_with($ps, "}")) {
            if ($rs === "") {
                return false;
            }
            continue;
        }
        if ($ps !== $rs) {
            return false;
        }
    }
    return true;
}

function route_param(Request $req, string $pattern, string $name): string {
    $pSegs = explode("/", trim($pattern));
    $rSegs = explode("/", trim($req->path));
    if (count($pSegs) !== count($rSegs)) {
        return "";
    }
    $needle = "{" . $name . "}";
    $n = count($pSegs);
    for ($i = 0; $i < $n; $i = $i + 1) {
        if ($pSegs[$i] === $needle) {
            return $rSegs[$i];
        }
    }
    return "";
}

function route_get(Request $req, string $pattern): bool {
    return route_match($req, "GET", $pattern);
}

function route_post(Request $req, string $pattern): bool {
    return route_match($req, "POST", $pattern);
}

function route_put(Request $req, string $pattern): bool {
    return route_match($req, "PUT", $pattern);
}

function route_patch(Request $req, string $pattern): bool {
    return route_match($req, "PATCH", $pattern);
}

function route_delete(Request $req, string $pattern): bool {
    return route_match($req, "DELETE", $pattern);
}
