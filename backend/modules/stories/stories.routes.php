<?php

require_once "stories.service.php";

function stories_routes(Request $req): string {
    if (route_is($req, "POST", "/api/stories/create")) {
        return stories_service_create(
            $req->token(),
            trim($req->param("caption")),
            trim($req->param("media_url")),
            trim($req->param("bg_color"))
        );
    }
    if (route_is($req, "POST", "/api/stories/list")) {
        return stories_service_list($req->token());
    }
    if (route_is($req, "POST", "/api/stories/view")) {
        return stories_service_view($req->token(), trim($req->param("story_id")));
    }
    if (route_is($req, "DELETE", "/api/stories")) {
        return stories_service_delete($req->token(), trim($req->param("story_id")));
    }
    return "";
}
