<?php
declare(strict_types=1);

function fib(int $n): int {
    if ($n <= 1) {
        return $n;
    }
    return fib($n - 1) + fib($n - 2);
}

echo "=== VPHP v1.5.0 Native Performance Benchmark ===\n";

// 1. Recursive CPU compute: fib(36)
$t0 = now_ms();
$f36 = fib(36);
$tFib = now_ms() - $t0;
echo "1. CPU fib(36) = " . strval($f36) . " -> " . strval($tFib) . " ms\n";

// 2. JSON serialization: 10,000 objects
$t1 = now_ms();
$jsonBytes = 0;
for ($i = 0; $i < 10000; $i = $i + 1) {
    $j = json_encode(["id" => strval($i), "name" => "user_" . strval($i), "role" => "member", "active" => "true"]);
    $jsonBytes = $jsonBytes + strlen($j);
}
$tJson = now_ms() - $t1;
echo "2. JSON encode x10,000 (" . strval($jsonBytes) . " bytes) -> " . strval($tJson) . " ms\n";

// 3. Embedded SQL/PDO: 500 inserts + ORDER BY query
$t2 = now_ms();
$db = pdo_connect("sqlite::memory:");
pdo_exec($db, "CREATE TABLE bench (id INT, tag TEXT, score INT)");
for ($i = 0; $i < 500; $i = $i + 1) {
    pdo_exec($db, "INSERT INTO bench (id, tag, score) VALUES (?, ?, ?)", [strval($i), "vphp", strval(($i * 37) % 1000)]);
}
$top = pdo_query_one($db, "SELECT id, score FROM bench ORDER BY score DESC LIMIT 1");
pdo_close($db);
$tSql = now_ms() - $t2;
echo "3. Embedded SQL/PDO 500 INSERT + ORDER BY (top=" . $top["score"] . ") -> " . strval($tSql) . " ms\n";

// 4. Native Zero-Dependency Gzip: 100 KB JSON payload x20 iterations
$payload = "";
for ($i = 0; $i < 1000; $i = $i + 1) {
    $payload = $payload . "{\"id\":" . strval($i) . ",\"channel\":\"general\",\"text\":\"Native C++20 compiled PHP benchmark payload\"}\n";
}
$t3 = now_ms();
$gzLen = 0;
for ($i = 0; $i < 20; $i = $i + 1) {
    $gz = gzip_compress($payload);
    $gzLen = strlen($gz);
}
$tGz = now_ms() - $t3;
$ratio = ($gzLen * 100) / strlen($payload);
echo "4. Native Gzip x20 (" . strval(strlen($payload)) . " B -> " . strval($gzLen) . " B, " . strval($ratio) . "% of original) -> " . strval($tGz) . " ms\n";
