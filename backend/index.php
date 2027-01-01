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
$redisOk = vondic_redis_init();
metrics_gauge("vondic_redis_connected", $redisOk ? 1.0 : 0.0);

$pgOk = pg_init_from_env();
metrics_gauge("vondic_pg_connected", $pgOk ? 1.0 : 0.0);
if ($pgOk) {
    log_info("Подключено к пулу PostgreSQL: " . pg_pool_stats());
    db_migrate();
} else {
    log_warn("PostgreSQL недоступен, работаем на встроенном Store + LRU кэше");
}

// VPHP v2.4.0 Production HTTP features (epoll/WSAPoll Keep-Alive reactor + optional native TLS 1.2/1.3)
$gzipEnabled = strtolower(env_get("VPHP_HTTP_GZIP")) !== "false";
http_set_gzip($gzipEnabled);
$metricsEnabled = strtolower(env_get("VPHP_METRICS")) === "true";
http_enable_metrics($metricsEnabled);
if ($metricsEnabled) {
    log_info("Prometheus /metrics endpoint включён");
}

$tlsCert = trim(env_get("VPHP_TLS_CERT"));
$tlsKey = trim(env_get("VPHP_TLS_KEY"));
$autoDomain = trim(env_get("VPHP_AUTO_TLS_DOMAIN"));
$acmeEmail = trim(env_get("VPHP_ACME_EMAIL"));
if ($tlsCert !== "" && $tlsKey !== "") {
    http_enable_tls($tlsCert, $tlsKey);
    log_info("Нативный TLS 1.2/1.3 + HTTP/2 (ALPN) активирован");
} elseif ($autoDomain !== "") {
    http_enable_auto_tls($autoDomain, $acmeEmail);
    log_info("Нативный Auto-TLS ACME v2 (Let's Encrypt) + HTTP/2 активирован для " . $autoDomain);
}

$wsPort = env_int("WS_PORT");
if ($wsPort === 0) {
    $wsPort = 8081;
}
if ($tlsCert !== "" && $tlsKey !== "") {
    ws_start_tls($wsPort, $tlsCert, $tlsKey);
} else {
    ws_start($wsPort);
}

$port = env_int("APP_PORT");
if ($port === 0) {
    $port = 8080;
}
vphp_http_serve($port, "handle");
