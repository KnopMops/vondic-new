<?php

// VPHP Framework v2.0 — Paginator (Laravel-style cursor/page pagination)
class Paginator {
    public int $page;
    public int $perPage;
    public int $offset;

    public function __construct(int $page, int $perPage, int $maxPerPage = 100) {
        $p = ($page < 1) ? 1 : $page;
        $pp = ($perPage < 1) ? 20 : $perPage;
        if ($pp > $maxPerPage) {
            $pp = $maxPerPage;
        }
        $this->page = $p;
        $this->perPage = $pp;
        $this->offset = ($p - 1) * $pp;
    }

    public function meta(int $total): array {
        $totalPages = ($total <= 0) ? 1 : intdiv($total + $this->perPage - 1, $this->perPage);
        return [
            "page" => strval($this->page),
            "per_page" => strval($this->perPage),
            "total" => strval($total),
            "total_pages" => strval($totalPages),
            "has_next" => ($this->page < $totalPages) ? "true" : "false",
            "has_prev" => ($this->page > 1) ? "true" : "false"
        ];
    }

    public function wrapJson(string $itemsJson, int $total): string {
        $m = $this->meta($total);
        return "{\"items\":" . $itemsJson
            . ",\"meta\":" . json_encode($m) . "}";
    }
}

function paginate_from_request(Request $req, int $defaultPerPage = 20, int $maxPerPage = 100): Paginator {
    $pStr = $req->query("page");
    $ppStr = $req->query("per_page");
    $p = ($pStr !== "") ? to_int($pStr) : 1;
    $pp = ($ppStr !== "") ? to_int($ppStr) : $defaultPerPage;
    return new Paginator($p, $pp, $maxPerPage);
}
