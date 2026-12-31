<?php
declare(strict_types=1);

function test_pdo_memory_crud(): void {
    $db = pdo_connect("sqlite::memory:");
    assert_true(strlen($db) > 0, "pdo_connect should return non-empty connection id");

    $created = pdo_exec($db, "CREATE TABLE users (id INT, name TEXT, score INT)");
    assert_eq(1, $created, "CREATE TABLE should return 1");

    pdo_exec($db, "INSERT INTO users (id, name, score) VALUES (?, ?, ?)", ["1", "Alice", "90"]);
    pdo_exec($db, "INSERT INTO users (id, name, score) VALUES ($1, $2, $3)", ["2", "Bob", "120"]);
    pdo_exec($db, "INSERT INTO users (id, name, score) VALUES (?, ?, ?)", ["3", "Carol", "75"]);

    $top = pdo_query_one($db, "SELECT id, name, score FROM users ORDER BY score DESC LIMIT 1");
    assert_eq("Bob", $top["name"], "Top user by score DESC should be Bob");
    assert_eq("120", $top["score"], "Bob score should be 120");

    $filtered = pdo_query($db, "SELECT name FROM users WHERE score >= ? ORDER BY score ASC", ["90"]);
    assert_true(str_contains($filtered, "Alice"), "Filtered rows should contain Alice");
    assert_true(str_contains($filtered, "Bob"), "Filtered rows should contain Bob");
    assert_true(!str_contains($filtered, "Carol"), "Filtered rows should not contain Carol");

    $updated = pdo_exec($db, "UPDATE users SET score = ? WHERE name = ?", ["150", "Alice"]);
    assert_eq(1, $updated, "UPDATE should affect 1 row");

    $after = pdo_query_one($db, "SELECT name, score FROM users ORDER BY score DESC LIMIT 1");
    assert_eq("Alice", $after["name"], "After UPDATE Alice should be top");
    assert_eq("150", $after["score"], "Alice score should now be 150");

    $deleted = pdo_exec($db, "DELETE FROM users WHERE id = ?", ["3"]);
    assert_eq(1, $deleted, "DELETE should remove 1 row");

    $carol = pdo_query_one($db, "SELECT name FROM users WHERE name = ?", ["Carol"]);
    assert_eq(0, count($carol), "Deleted Carol should no longer exist");

    pdo_close($db);
}

function test_pdo_file_persistence(): void {
    $path = "build/test_v14_persist.vdb";
    if (file_exists($path)) {
        unlink($path);
    }

    $db1 = pdo_connect("sqlite:" . $path);
    pdo_exec($db1, "CREATE TABLE kv (k TEXT, v TEXT)");
    pdo_exec($db1, "INSERT INTO kv (k, v) VALUES (?, ?)", ["greeting", "hello-vphp-1.4"]);
    pdo_close($db1);

    assert_true(file_exists($path), "Persisted DB file should exist on disk");

    $db2 = pdo_connect("sqlite:" . $path);
    $row = pdo_query_one($db2, "SELECT k, v FROM kv WHERE k = ?", ["greeting"]);
    assert_eq("hello-vphp-1.4", $row["v"], "Reopened DB should read persisted value");
    pdo_close($db2);

    unlink($path);
}

function test_redis_resp_protocol(): void {
    assert_eq("OK", redis_resp_roundtrip_test("+OK\r\n"), "RESP simple string +OK");
    assert_eq("42", redis_resp_roundtrip_test(":42\r\n"), "RESP integer :42");
    assert_eq("hello", redis_resp_roundtrip_test("$5\r\nhello\r\n"), "RESP bulk string");
    assert_eq("", redis_resp_roundtrip_test("$-1\r\n"), "RESP null bulk string");
    assert_eq("", redis_resp_roundtrip_test("_\r\n"), "RESP3 null");
    $arrJson = redis_resp_roundtrip_test("*2\r\n$3\r\nfoo\r\n$3\r\nbar\r\n");
    assert_true(str_contains($arrJson, "foo"), "RESP array elem 0");
    assert_true(str_contains($arrJson, "bar"), "RESP array elem 1");

    $connected = redis_connect("127.0.0.1", 1);
    assert_true(!$connected, "Connecting to closed port 1 should gracefully return false");
    redis_close();
}

function test_http_request_validation(): void {
    $res = http_request("GET", "not-a-valid-url", [], "", 2000);
    assert_eq("0", $res["status"], "Invalid URL should return status 0");
    assert_eq("false", $res["ok"], "Invalid URL should return ok=false");
}

function test_standard_file_io(): void {
    $p = "build/test_v14_io.txt";
    $written = file_put_contents($p, "vphp-v1.4.0-io");
    assert_eq(14, $written, "file_put_contents byte count");
    assert_true(file_exists($p), "file_exists after write");
    assert_eq("vphp-v1.4.0-io", file_get_contents($p), "file_get_contents content");
    assert_true(unlink($p), "unlink should succeed");
    assert_true(!file_exists($p), "file should not exist after unlink");
}
