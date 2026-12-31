<?php

require_once "search.service.php";

function search_controller_global(Request $req): string {
    return search_service_global($req->query("q"));
}

function search_controller_messages(Request $req): string {
    $fromTs = ($req->param("from_ts") !== "") ? to_int($req->param("from_ts")) : 0;
    $toTs = ($req->param("to_ts") !== "") ? to_int($req->param("to_ts")) : 0;
    return search_service_messages(
        $req->token(),
        trim($req->param("chat_id")),
        $req->param("q"),
        $req->param("filter"),
        $req->param("author"),
        $fromTs,
        $toTs
    );
}
