<?php

function push_service_vapid_key(): string {
    $pub = trim(env_get("VAPID_PUBLIC_KEY"));
    $enabled = ($pub !== "") ? "true" : "false";
    return json_ok([
        "public_key" => $pub,
        "enabled" => $enabled
    ]);
}

function push_service_subscribe(string $token, string $endpoint, string $p256dh, string $auth): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $cleanEndpoint = trim($endpoint);
    $cleanP256 = trim($p256dh);
    $cleanAuth = trim($auth);
    if ($cleanEndpoint === "" || $cleanP256 === "" || $cleanAuth === "") {
        return json_error("validation_error", "Некорректные данные Web Push подписки");
    }
    if (!str_starts_with($cleanEndpoint, "https://")) {
        return json_error("validation_error", "Endpoint Web Push должен начинаться с https://");
    }

    $q = orm_table("push_subscriptions");
    $q->where("endpoint", $cleanEndpoint);
    $q->limit(1);
    $existing = pg_first_row($q->selectJson());

    $ua = sanitize_text(req_user_agent());
    $now = now_ms();

    if ($existing["id"] !== "") {
        $u = orm_table("push_subscriptions");
        $u->where("endpoint", $cleanEndpoint);
        $u->update([
            "username" => $me,
            "p256dh" => $cleanP256,
            "auth" => $cleanAuth,
            "user_agent" => $ua,
            "created_at" => $now
        ]);
        return json_ok(["subscribed" => "true", "updated" => "true"]);
    }

    $ins = orm_table("push_subscriptions");
    $ins->insert([
        "id" => gen_id("push"),
        "username" => $me,
        "endpoint" => $cleanEndpoint,
        "p256dh" => $cleanP256,
        "auth" => $cleanAuth,
        "user_agent" => $ua,
        "created_at" => $now
    ]);
    log_info("[push] Подписка Web Push сохранена для @{$me}");
    return json_ok(["subscribed" => "true"]);
}

function push_service_unsubscribe(string $token, string $endpoint): string {
    $me = ($token !== "") ? auth_get_user($token) : "";
    $cleanEndpoint = trim($endpoint);

    // Allow unsubscribing a specific cryptographic push endpoint even after logout / session expiry
    if ($cleanEndpoint !== "" && str_starts_with($cleanEndpoint, "https://")) {
        $d = orm_table("push_subscriptions");
        if ($me !== "") {
            $d->where("username", $me);
        }
        $d->where("endpoint", $cleanEndpoint);
        $d->delete();
        return json_ok(["unsubscribed" => "true"]);
    }

    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $d = orm_table("push_subscriptions");
    $d->where("username", $me);
    $d->delete();
    return json_ok(["unsubscribed" => "true"]);
}

// Publishes VAPID Web Push delivery jobs to Kafka topic `vondic.push` for every subscribed device of target user
function push_notify_user(string $targetUsername, string $title, string $body, string $url = "/web", string $tag = "vondic-msg"): int {
    $user = trim($targetUsername);
    if ($user === "" || env_get("VAPID_PUBLIC_KEY") === "") {
        return 0;
    }

    // Never push to a user who has zero active authenticated sessions!
    $sq = orm_table("sessions");
    $sq->select("token");
    $sq->where("username", $user);
    $sq->limit(1);
    $sess = pg_first_row($sq->selectJson());
    if ($sess["token"] === "") {
        $cleanSub = orm_table("push_subscriptions");
        $cleanSub->where("username", $user);
        $cleanSub->delete();
        return 0;
    }

    $q = orm_table("push_subscriptions");
    $q->select("id, endpoint, p256dh, auth");
    $q->where("username", $user);
    $q->limit(10);
    $rowsJson = $q->selectJson();
    if ($rowsJson === "" || $rowsJson === "[]") {
        return 0;
    }

    $safeTitle = sanitize_text($title);
    $safeBody = sanitize_text($body);
    if (strlen($safeBody) > 160) {
        $safeBody = substr($safeBody, 0, 160) . "...";
    }

    $payload = "{\"username\":\"" . pg_escape($user) .
        "\",\"title\":\"" . str_replace("\"", "'", $safeTitle) .
        "\",\"body\":\"" . str_replace("\"", "'", str_replace("\n", " ", $safeBody)) .
        "\",\"url\":\"" . str_replace("\"", "", $url) .
        "\",\"tag\":\"" . str_replace("\"", "", $tag) .
        "\",\"ts\":" . to_string(now_ms()) .
        ",\"subscriptions\":" . $rowsJson . "}";

    kafka_publish("vondic.push", $user, $payload);
    return 1;
}

function push_service_test(string $token): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $sent = push_notify_user(
        $me,
        "Vondic · Тест Push",
        "Push-уведомления на вашем устройстве успешно работают!",
        "/web",
        "vondic-test"
    );
    if ($sent === 0) {
        return json_error("no_subscription", "Сначала включите Push-уведомления на этом устройстве");
    }
    return json_ok(["sent" => "true"]);
}
