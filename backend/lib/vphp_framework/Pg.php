<?php

function pg_init_from_env(): bool {
    $host = env_get("PG_HOST");
    if ($host === "") {
        return false;
    }
    $port = env_int("PG_PORT");
    if ($port === 0) {
        $port = 5432;
    }
    $user = env_get("PG_USER");
    $pass = env_get("PG_PASS");
    $db = env_get("PG_DB");
    return pg_connect($host, $port, $user, $pass, $db);
}

function pg_sql(string $sql): string {
    return pg_query_json($sql);
}

function pg_first_row(string $jsonArray): array {
    if ($jsonArray === "[]" || $jsonArray === "") {
        return [];
    }
    $trimmed = str_replace("[", "", $jsonArray);
    $trimmed = str_replace("]", "", $trimmed);
    return json_decode($trimmed);
}
