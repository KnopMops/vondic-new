<?php

require_once "polls.service.php";

function polls_routes(Request $req): string {
    if (route_is($req, "POST", "/api/polls/create")) {
        $cidxStr = trim($req->param("correct_idx"));
        $cidx = ($cidxStr !== "") ? to_int($cidxStr) : -1;
        return polls_service_create(
            $req->token(),
            trim($req->param("target_id")),
            trim($req->param("target_type")),
            trim($req->param("question")),
            trim($req->param("options_json")),
            trim($req->param("is_quiz")),
            $cidx
        );
    }
    if (route_is($req, "POST", "/api/polls/list")) {
        return polls_service_list($req->token(), trim($req->param("target_id")));
    }
    if (route_is($req, "POST", "/api/polls/vote")) {
        return polls_service_vote(
            $req->token(),
            trim($req->param("poll_id")),
            to_int(trim($req->param("option_idx")))
        );
    }
    return "";
}
