<?php

class OrmQuery {
    public string $table;
    public string $columns;
    public string $whereClause;
    public string $orderClause;
    public int $limitVal;

    public function __construct(string $table) {
        $this->table = $table;
        $this->columns = "*";
        $this->whereClause = "";
        $this->orderClause = "";
        $this->limitVal = 0;
    }

    public function select(string $cols): void {
        $this->columns = $cols;
    }

    public function where(string $col, string $val): void {
        $cond = $col . " = '" . pg_escape($val) . "'";
        if ($this->whereClause === "") {
            $this->whereClause = " WHERE " . $cond;
        } else {
            $this->whereClause .= " AND " . $cond;
        }
    }

    public function whereNeq(string $col, string $val): void {
        $cond = $col . " <> '" . pg_escape($val) . "'";
        if ($this->whereClause === "") {
            $this->whereClause = " WHERE " . $cond;
        } else {
            $this->whereClause .= " AND " . $cond;
        }
    }

    public function orWhere(string $col, string $val): void {
        $cond = $col . " = '" . pg_escape($val) . "'";
        if ($this->whereClause === "") {
            $this->whereClause = " WHERE " . $cond;
        } else {
            $this->whereClause .= " OR " . $cond;
        }
    }

    public function whereGt(string $col, int $val): void {
        $cond = $col . " > " . $val;
        if ($this->whereClause === "") {
            $this->whereClause = " WHERE " . $cond;
        } else {
            $this->whereClause .= " AND " . $cond;
        }
    }

    public function whereLike(string $col, string $pattern): void {
        $cond = $col . " ILIKE '%" . pg_escape($pattern) . "%'";
        if ($this->whereClause === "") {
            $this->whereClause = " WHERE " . $cond;
        } else {
            $this->whereClause .= " AND " . $cond;
        }
    }

    public function orWhereLike(string $col, string $pattern): void {
        $cond = $col . " ILIKE '%" . pg_escape($pattern) . "%'";
        if ($this->whereClause === "") {
            $this->whereClause = " WHERE " . $cond;
        } else {
            $this->whereClause .= " OR " . $cond;
        }
    }

    public function orderBy(string $col, string $dir): void {
        $this->orderClause = " ORDER BY " . $col . " " . $dir;
    }

    public function limit(int $n): void {
        $this->limitVal = $n;
    }

    public function selectJson(): string {
        $sql = "SELECT " . $this->columns . " FROM " . $this->table . $this->whereClause . $this->orderClause;
        if ($this->limitVal > 0) {
            $sql .= " LIMIT " . $this->limitVal;
        }
        return pg_query_json($sql);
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
            $cols .= $k;
            $vals .= "'" . pg_escape($v) . "'";
        }
        $sql = "INSERT INTO " . $this->table . " (" . $cols . ") VALUES (" . $vals . ") RETURNING *";
        return pg_query_json($sql);
    }

    public function update(array $data): string {
        $sets = "";
        $first = true;
        foreach ($data as $k => $v) {
            if (!$first) {
                $sets .= ", ";
            }
            $first = false;
            $sets .= $k . " = '" . pg_escape($v) . "'";
        }
        $sql = "UPDATE " . $this->table . " SET " . $sets . $this->whereClause . " RETURNING *";
        return pg_query_json($sql);
    }

    public function increment(string $col, int $delta): string {
        $sql = "UPDATE " . $this->table . " SET " . $col . " = " . $col . " + " . $delta . $this->whereClause;
        return pg_query_json($sql);
    }

    public function decrement(string $col, int $delta): string {
        $sql = "UPDATE " . $this->table . " SET " . $col . " = GREATEST(" . $col . " - " . $delta . ", 0)" . $this->whereClause;
        return pg_query_json($sql);
    }

    public function delete(): string {
        $sql = "DELETE FROM " . $this->table . $this->whereClause;
        return pg_query_json($sql);
    }
}

function orm_table(string $table): OrmQuery {
    return new OrmQuery($table);
}
