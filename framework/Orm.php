<?php

class OrmQuery {
    public string $table;
    public string $columns;
    public string $whereClause;
    public string $orderClause;
    public int $limitVal;
    public array $whereParams;

    public function __construct(string $table) {
        $this->table = pg_ident($table);
        $this->columns = "*";
        $this->whereClause = "";
        $this->orderClause = "";
        $this->limitVal = 0;
        $this->whereParams = [];
    }

    public function select(string $cols): void {
        $this->columns = pg_ident($cols);
    }

    public function addWhereParam(string $col, string $op, string $val, string $joiner = "AND"): void {
        $this->whereParams[] = $val;
        $idx = count($this->whereParams);
        $cond = pg_ident($col) . " " . $op . " $" . $idx;
        if ($this->whereClause === "") {
            $this->whereClause = " WHERE " . $cond;
        } else {
            $this->whereClause .= " " . $joiner . " " . $cond;
        }
    }

    public function where(string $col, string $val): void {
        $this->addWhereParam($col, "=", $val, "AND");
    }

    public function whereNeq(string $col, string $val): void {
        $this->addWhereParam($col, "<>", $val, "AND");
    }

    public function orWhere(string $col, string $val): void {
        $this->addWhereParam($col, "=", $val, "OR");
    }

    public function whereGt(string $col, int $val): void {
        $cond = pg_ident($col) . " > " . $val;
        if ($this->whereClause === "") {
            $this->whereClause = " WHERE " . $cond;
        } else {
            $this->whereClause .= " AND " . $cond;
        }
    }

    public function whereLt(string $col, int $val): void {
        $cond = pg_ident($col) . " < " . $val;
        if ($this->whereClause === "") {
            $this->whereClause = " WHERE " . $cond;
        } else {
            $this->whereClause .= " AND " . $cond;
        }
    }

    public function whereLte(string $col, int $val): void {
        $cond = pg_ident($col) . " <= " . $val;
        if ($this->whereClause === "") {
            $this->whereClause = " WHERE " . $cond;
        } else {
            $this->whereClause .= " AND " . $cond;
        }
    }

    public function whereLike(string $col, string $pattern): void {
        $this->addWhereParam($col, "ILIKE", "%" . $pattern . "%", "AND");
    }

    public function orWhereLike(string $col, string $pattern): void {
        $this->addWhereParam($col, "ILIKE", "%" . $pattern . "%", "OR");
    }

    public function orderBy(string $col, string $dir): void {
        $safeDir = (strtoupper(trim($dir)) === "DESC") ? "DESC" : "ASC";
        $this->orderClause = " ORDER BY " . pg_ident($col) . " " . $safeDir;
    }

    public function orderByRaw(string $expr): void {
        $this->orderClause = " ORDER BY " . pg_ident($expr);
    }

    public function limit(int $n): void {
        $this->limitVal = $n;
    }

    public function execParams(string $sql, array $params): string {
        if (env_get("LOG_SQL") === "true") {
            log_debug("SQL[P]: " . $sql);
        }
        return pg_exec_params($sql, $params);
    }

    public function selectJson(): string {
        $sql = "SELECT " . $this->columns . " FROM " . $this->table . $this->whereClause . $this->orderClause;
        if ($this->limitVal > 0) {
            $sql .= " LIMIT " . $this->limitVal;
        }
        return $this->execParams($sql, $this->whereParams);
    }

    public function insert(array $data): string {
        $cols = "";
        $placeholders = "";
        $params = [];
        $idx = 0;
        foreach ($data as $k => $v) {
            if ($idx > 0) {
                $cols .= ", ";
                $placeholders .= ", ";
            }
            $idx++;
            $cols .= pg_ident($k);
            $placeholders .= "$" . $idx;
            $params[] = $v;
        }
        $sql = "INSERT INTO " . $this->table . " (" . $cols . ") VALUES (" . $placeholders . ") RETURNING *";
        return $this->execParams($sql, $params);
    }

    public function update(array $data): string {
        // Place WHERE params first so existing $1..$k placeholders in whereClause stay valid!
        $params = [];
        foreach ($this->whereParams as $wp) {
            $params[] = $wp;
        }
        $sets = "";
        $first = true;
        foreach ($data as $k => $v) {
            if (!$first) {
                $sets .= ", ";
            }
            $first = false;
            $params[] = $v;
            $pIdx = count($params);
            $sets .= pg_ident($k) . " = $" . $pIdx;
        }
        $sql = "UPDATE " . $this->table . " SET " . $sets . $this->whereClause . " RETURNING *";
        return $this->execParams($sql, $params);
    }

    public function increment(string $col, int $delta): string {
        $c = pg_ident($col);
        $sql = "UPDATE " . $this->table . " SET " . $c . " = " . $c . " + " . $delta . $this->whereClause;
        return $this->execParams($sql, $this->whereParams);
    }

    public function decrement(string $col, int $delta): string {
        $c = pg_ident($col);
        $sql = "UPDATE " . $this->table . " SET " . $c . " = GREATEST(" . $c . " - " . $delta . ", 0)" . $this->whereClause;
        return $this->execParams($sql, $this->whereParams);
    }

    public function delete(): string {
        $sql = "DELETE FROM " . $this->table . $this->whereClause;
        return $this->execParams($sql, $this->whereParams);
    }
}

function orm_table(string $table): OrmQuery {
    return new OrmQuery($table);
}
