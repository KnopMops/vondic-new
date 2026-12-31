<?php

require_once "folders.service.php";

function folders_routes(Request $req): string {
    if (route_is($req, "POST", "/api/folders/list")) {
        return folders_service_list($req->token());
    }
    if (route_is($req, "POST", "/api/folders/create")) {
        return folders_service_create($req->token(), trim($req->param("title")), trim($req->param("chat_ids")));
    }
    if (route_is($req, "DELETE", "/api/folders")) {
        return folders_service_delete($req->token(), trim($req->param("id")));
    }
    if (route_is($req, "POST", "/api/folders/share")) {
        return folders_service_share($req->token(), trim($req->param("id")));
    }
    if (route_is($req, "POST", "/api/folders/import")) {
        return folders_service_import($req->token(), trim($req->param("code")));
    }
    return "";
}
