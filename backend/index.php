<?php
declare(strict_types=1);

// Framework
require_once "lib/vphp_framework/vphp.php";

// Database
require_once "database/migrations.php";

// Models
require_once "models/UserModel.php";
require_once "models/OAuthClientModel.php";
require_once "models/ChannelModel.php";
require_once "models/MessageModel.php";
require_once "models/CallRoomModel.php";

// Root Router (imports all module routes)
require_once "router.php";

env_load(".env");
vondic_redis_init();
$pgOk = pg_init_from_env();
metrics_gauge("vondic_pg_connected", $pgOk ? 1.0 : 0.0);
if ($pgOk) {
    log_info("Подключено к пулу PostgreSQL (4 соединения)");
    db_migrate();
} else {
    log_warn("PostgreSQL недоступен, работаем на встроенном Store + LRU кэше");
}

// VPHP v1.5–1.6 Production HTTP features (zero infra changes)
$gzipEnabled = strtolower(env_get("VPHP_HTTP_GZIP")) !== "false";
http_set_gzip($gzipEnabled);
$metricsEnabled = strtolower(env_get("VPHP_METRICS")) === "true";
http_enable_metrics($metricsEnabled);
if ($metricsEnabled) {
    log_info("Prometheus /metrics endpoint включён");
}

$wsPort = env_int("WS_PORT");
if ($wsPort === 0) {
    $wsPort = 8081;
}
ws_start($wsPort);

$port = env_int("APP_PORT");
if ($port === 0) {
    $port = 8080;
}
vphp_http_serve($port, "handle");
