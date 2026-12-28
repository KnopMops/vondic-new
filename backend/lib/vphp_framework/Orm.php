<?php

class OrmQuery {
    public string $table;
    public string $columns;
    public string $whereClause;
    public string $orderClause;
    public int $limitVal;

    public function __construct(string $table) {
        $this->table = pg_ident($table);
        $this->columns = "*";
        $this->whereClause = "";
        $this->orderClause = "";
        $this->limitVal = 0;
    }

    public function select(string $cols): void {
        $this->columns = pg_ident($cols);
    }

    public function where(string $col, string $val): void {
        $cond = pg_ident($col) . " = '" . pg_escape($val) . "'";
        if ($this->whereClause === "") {
            $this->whereClause = " WHERE " . $cond;
        } else {
            $this->whereClause .= " AND " . $cond;
        }
    }

    public function whereNeq(string $col, string $val): void {
        $cond = pg_ident($col) . " <> '" . pg_escape($val) . "'";
        if ($this->whereClause === "") {
            $this->whereClause = " WHERE " . $cond;
        } else {
            $this->whereClause .= " AND " . $cond;
        }
    }

    public function orWhere(string $col, string $val): void {
        $cond = pg_ident($col) . " = '" . pg_escape($val) . "'";
        if ($this->whereClause === "") {
            $this->whereClause = " WHERE " . $cond;
        } else {
            $this->whereClause .= " OR " . $cond;
        }
    }

    public function whereGt(string $col, int $val): void {
        $cond = pg_ident($col) . " > " . $val;
        if ($this->whereClause === "") {
            $this->whereClause = " WHERE " . $cond;
        } else {
            $this->whereClause .= " AND " . $cond;
        }
    }

    public function whereLike(string $col, string $pattern): void {
        $cond = pg_ident($col) . " ILIKE '%" . pg_escape($pattern) . "%'";
        if ($this->whereClause === "") {
            $this->whereClause = " WHERE " . $cond;
        } else {
            $this->whereClause .= " AND " . $cond;
        }
    }

    public function orWhereLike(string $col, string $pattern): void {
        $cond = pg_ident($col) . " ILIKE '%" . pg_escape($pattern) . "%'";
        if ($this->whereClause === "") {
            $this->whereClause = " WHERE " . $cond;
        } else {
            $this->whereClause .= " OR " . $cond;
        }
    }

    public function orderBy(string $col, string $dir): void {
        $safeDir = (strtoupper(trim($dir)) === "DESC") ? "DESC" : "ASC";
        $this->orderClause = " ORDER BY " . pg_ident($col) . " " . $safeDir;
    }

    public function limit(int $n): void {
        $this->limitVal = $n;
    }

    public function runSql(string $sql): string {
        if (env_get("LOG_SQL") === "true") {
            log_debug("SQL: " . $sql);
        }
        return pg_query_json($sql);
    }

    public function selectJson(): string {
        $sql = "SELECT " . $this->columns . " FROM " . $this->table . $this->whereClause . $this->orderClause;
        if ($this->limitVal > 0) {
            $sql .= " LIMIT " . $this->limitVal;
        }
        return $this->runSql($sql);
    }

    public function insert(array $data): string {
        $cols = "";
        $vals = "";
        $first = true;
        foreach ($data as $k => $v) {
            if (!$first) {
                $cols .= ", ";
                $vals .= ", ";
            }
            $first = false;
            $cols .= pg_ident($k);
            $vals .= "'" . pg_escape($v) . "'";
        }
        $sql = "INSERT INTO " . $this->table . " (" . $cols . ") VALUES (" . $vals . ") RETURNING *";
        return $this->runSql($sql);
    }

    public function update(array $data): string {
        $sets = "";
        $first = true;
        foreach ($data as $k => $v) {
            if (!$first) {
                $sets .= ", ";
            }
            $first = false;
            $sets .= pg_ident($k) . " = '" . pg_escape($v) . "'";
        }
        $sql = "UPDATE " . $this->table . " SET " . $sets . $this->whereClause . " RETURNING *";
        return $this->runSql($sql);
    }

    public function increment(string $col, int $delta): string {
        $c = pg_ident($col);
        $sql = "UPDATE " . $this->table . " SET " . $c . " = " . $c . " + " . $delta . $this->whereClause;
        return $this->runSql($sql);
    }

    public function decrement(string $col, int $delta): string {
        $c = pg_ident($col);
        $sql = "UPDATE " . $this->table . " SET " . $c . " = GREATEST(" . $c . " - " . $delta . ", 0)" . $this->whereClause;
        return $this->runSql($sql);
    }

    public function delete(): string {
        $sql = "DELETE FROM " . $this->table . $this->whereClause;
        return $this->runSql($sql);
    }
}

function orm_table(string $table): OrmQuery {
    return new OrmQuery($table);
}
