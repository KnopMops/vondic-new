<?php

function search_service_global(string $query): string {
    $q = trim($query);
    if ($q === "") {
        return json_ok(["users" => "[]", "channels" => "[]"]);
    }
    $safe = pg_escape($q);
    $usersJson = pg_sql("SELECT id, username, display_name, bio FROM users WHERE username ILIKE '%" . $safe . "%' OR display_name ILIKE '%" . $safe . "%' LIMIT 20");
    $channelsJson = pg_sql("SELECT slug, title, subscribers, verified FROM channels WHERE title ILIKE '%" . $safe . "%' OR slug ILIKE '%" . $safe . "%' LIMIT 20");
    return "{\"users\":" . $usersJson . ",\"channels\":" . $channelsJson . "}";
}
