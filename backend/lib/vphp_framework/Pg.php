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
    $poolSize = env_int("PG_POOL_SIZE");
    if ($poolSize < 2) {
        $poolSize = 16;
    }
    pg_set_pool_size($poolSize);

    $sslMode = trim(env_get("PG_SSLMODE"));
    $sslRootCert = trim(env_get("PG_SSLROOTCERT"));
    pg_set_sslmode($sslMode !== "" ? $sslMode : "prefer", $sslRootCert);

    $user = env_get("PG_USER");
    $pass = env_get("PG_PASS");
    $db = env_get("PG_DB");
    return pg_connect($host, $port, $user, $pass, $db);
}

function pg_sql(string $sql): string {
    return pg_query_json($sql);
}

function pg_begin(): void {
    pg_query_json("BEGIN");
}

function pg_commit(): void {
    pg_query_json("COMMIT");
}

function pg_rollback(): void {
    pg_query_json("ROLLBACK");
}

function pg_status(): string {
    return pg_pool_stats();
}

function pg_first_row(string $jsonArray): array {
    if ($jsonArray === "[]" || $jsonArray === "") {
        return [];
    }
    $trimmed = str_replace("[", "", $jsonArray);
    $trimmed = str_replace("]", "", $trimmed);
    return json_decode($trimmed);
}
