<?php
declare(strict_types=1);

namespace Vphp\Tests;

enum Role: string {
    case Admin = "admin";
    case Member = "member";
    case Guest = "guest";
}

class Account {
    public function __construct(
        public readonly string $username,
        public readonly int $level = 1,
        private string $tag = "ok"
    ) {}

    public function summary(): string {
        return $this->username . ":" . to_string($this->level) . ":" . $this->tag;
    }
}

function test_enum_and_match(): void {
    $r = Role::Admin;
    assert_eq($r->name, "Admin", "enum name");
    assert_eq($r->value, "admin", "enum value");
    $label = match ($r) {
        Role::Admin => "super",
        Role::Member, Role::Guest => "regular",
        default => "unknown"
    };
    assert_eq($label, "super", "match enum");
    assert_eq(count(Role::cases()), 3, "enum cases count");
}

function test_constructor_promotion_and_nullsafe(): void {
    $acc = new Account("andrew", 42, "pro");
    assert_eq($acc->username, "andrew", "promoted readonly prop");
    assert_eq($acc->level, 42, "promoted int prop");
    assert_eq($acc->summary(), "andrew:42:pro", "method with promoted private prop");
    assert_eq($acc?->username, "andrew", "nullsafe non-null");
}

function test_closures_and_array_hof(): void {
    $prefix = "v_";
    $mapper = function(string $item) use ($prefix): string {
        return $prefix . strtoupper($item);
    };
    $src = ["a", "bb", "ccc"];
    $mapped = array_map($mapper, $src);
    assert_eq($mapped[0], "v_A", "array_map 0");
    assert_eq($mapped[2], "v_CCC", "array_map 2");

    $filtered = array_filter($src, function(string $x): bool {
        return strlen($x) >= 2;
    });
    assert_eq(count($filtered), 2, "array_filter count");
    assert_eq($filtered[0], "bb", "array_filter item 0");

    $joined = array_reduce($src, function(string $acc, string $item): string {
        return $acc === "" ? $item : ($acc . "-" . $item);
    }, "");
    assert_eq($joined, "a-bb-ccc", "array_reduce");

    $kv = ["host" => "vondic.ru"];
    assert_true(array_key_exists("host", $kv), "array_key_exists true");
    assert_true(!array_key_exists("missing", $kv), "array_key_exists false");
}

function test_try_catch_finally(): void {
    $log = "";
    try {
        $log .= "try;";
        throw new Exception("boom");
    } catch (Exception $e) {
        $log .= "catch:" . $e . ";";
    } finally {
        $log .= "finally";
    }
    assert_eq($log, "try;catch:boom;finally", "try/catch/finally order");
}

function test_regex_stdlib(): void {
    assert_eq(preg_match("/^vondic-[0-9]+$/i", "Vondic-2026"), 1, "preg_match icase");
    assert_eq(preg_match("/^vondic-[0-9]+$/", "other"), 0, "preg_match miss");
    $clean = preg_replace("/[^a-z0-9]+/i", "_", "Hello, VPHP 1.3!");
    assert_eq($clean, "Hello_VPHP_1_3_", "preg_replace");
}
