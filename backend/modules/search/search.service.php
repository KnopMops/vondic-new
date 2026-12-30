<?php

function search_service_global(string $query): string {
    $q = str_replace("@", "", trim($query));
    if ($q === "") {
        return json_ok(["users" => "[]", "channels" => "[]"]);
    }

    $uq = orm_table("users");
    $uq->select("id, username, display_name, bio, avatar_url");
    $uq->whereLike("username", $q);
    $uq->orWhereLike("display_name", $q);
    $uq->limit(20);
    $usersJson = $uq->selectJson();

    $cq = orm_table("channels");
    $cq->select("slug, title, description, avatar_url, owner, subscribers, verified, is_private");
    $cq->whereLike("title", $q);
    $cq->orWhereLike("slug", $q);
    $cq->limit(20);
    $channelsJson = $cq->selectJson();

    return "{\"users\":" . $usersJson . ",\"channels\":" . $channelsJson . "}";
}
