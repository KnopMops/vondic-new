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
    if ($poolSize >= 2) {
        pg_set_pool_size($poolSize);
    }
    $sslMode = trim(env_get("PG_SSLMODE"));
    $sslRootCert = trim(env_get("PG_SSLROOTCERT"));
    if ($sslMode !== "" || $sslRootCert !== "") {
        pg_set_sslmode($sslMode !== "" ? $sslMode : "prefer", $sslRootCert);
    }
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
    $s = trim($jsonArray);
    if ($s === "" || $s === "[]" || substr($s, 0, 1) !== "[") {
        return [];
    }
    $n = strlen($s);
    $start = -1;
    $depth = 0;
    $in_str = false;
    $esc = false;
    for ($i = 1; $i < $n; $i++) {
        $c = substr($s, $i, 1);
        if ($in_str) {
            if ($esc) {
                $esc = false;
            } elseif ($c === "\\") {
                $esc = true;
            } elseif ($c === "\"") {
                $in_str = false;
            }
            continue;
        }
        if ($c === "\"") {
            $in_str = true;
        } elseif ($c === "{") {
            if ($start === -1) {
                $start = $i;
            }
            $depth++;
        } elseif ($c === "}") {
            $depth--;
            if ($depth === 0 && $start !== -1) {
                return json_decode(substr($s, $start, $i - $start + 1));
            }
        }
    }
    return [];
}
