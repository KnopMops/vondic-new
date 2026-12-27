<?php

require_once "search.service.php";

function search_controller_global(Request $req): string {
    return search_service_global($req->query("q"));
}
