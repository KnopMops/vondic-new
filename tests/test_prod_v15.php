<?php
declare(strict_types=1);

function test_gzip_roundtrip_and_ratio(): void {
    $sample = "";
    for ($i = 0; $i < 60; $i = $i + 1) {
        $sample = $sample . "{\"id\":" . strval($i) . ",\"user\":\"alice\",\"message\":\"Hello from VPHP v1.5.0 native zero-dependency gzip compression!\"}\n";
    }
    $gz = gzip_compress($sample);
    assert_true(strlen($gz) > 18, "Gzip output must include header+trailer");
    assert_true(strlen($gz) * 3 < strlen($sample), "Repetitive JSON should compress at least 3x");
    assert_eq(31, ord($gz), "Gzip magic byte 0 must be 0x1F");

    $restored = gzip_decompress($gz);
    assert_eq($sample, $restored, "Gzip decompress must exactly match original payload");

    $emptyGz = gzip_compress("");
    assert_eq("", gzip_decompress($emptyGz), "Empty string gzip roundtrip");
}

function test_prometheus_metrics(): void {
    metrics_inc("vphp_test_jobs_total", 3);
    metrics_inc("vphp_test_jobs_total", 2);
    metrics_gauge("vphp_test_queue_depth", 17.5);
    metrics_observe_ms("vphp_test_db_ms", 4.5);
    metrics_observe_ms("vphp_test_db_ms", 5.5);

    $prom = metrics_export_prometheus();
    assert_true(str_contains($prom, "vphp_uptime_seconds"), "Prometheus uptime metric");
    assert_true(str_contains($prom, "vphp_http_requests_total"), "Prometheus HTTP requests counter");
    assert_true(str_contains($prom, "vphp_test_jobs_total 5"), "Custom counter should sum to 5");
    assert_true(str_contains($prom, "vphp_test_queue_depth 17.5"), "Custom gauge should be 17.5");
    assert_true(str_contains($prom, "vphp_test_db_ms_sum 10"), "Summary sum should be 10");
    assert_true(str_contains($prom, "vphp_test_db_ms_count 2"), "Summary count should be 2");
}

function test_sse_and_http_response_builders(): void {
    $ev = sse_event("token", "hello\nworld", "42");
    assert_true(str_contains($ev, "id: 42\n"), "SSE id line");
    assert_true(str_contains($ev, "event: token\n"), "SSE event line");
    assert_true(str_contains($ev, "data: hello\n"), "SSE data line 1");
    assert_true(str_contains($ev, "data: world\n"), "SSE data line 2");

    $sse = sse_response($ev);
    assert_true(str_contains($sse, "VPHP_SSE"), "SSE response sentinel");

    $stream = stream_response(["chunk-1", "chunk-2"], "text/plain");
    assert_true(str_contains($stream, "VPHP_STREAM"), "Stream response sentinel");
    assert_true(str_contains($stream, "chunk-2"), "Stream payload");

    $resp = http_response(201, "application/json", "{\"ok\":true}");
    assert_true(str_contains($resp, "VPHP_RESP"), "Custom HTTP response sentinel");
    assert_true(str_contains($resp, "201"), "Custom HTTP status code");
}
