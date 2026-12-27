<?php

require_once "lib/vphp_framework/vphp.php";

function handle(string $method, string $path, string $body): string {
    $req = new Request($method, $path, $body);

    if (route_is($req, "GET", "/")) {
        $title = cfg("title");
        return "<!DOCTYPE html><html lang='ru'><head><meta charset='UTF-8'><title>" . $title . "</title></head><body><h1>Hello World</h1></body></html>";
    }

    return json_not_found($method, $path);
}

vphp_http_serve(cfg_int("port"), "handle");
