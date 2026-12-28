<?php

function tracker_service_visit(string $token, string $page): string {
    $info = auth_collect_tracker_info();
    $securityAlert = "false";
    $username = "";

    if ($token !== "") {
        $username = auth_get_user($token);
        if ($username !== "") {
            // Check against user's other active sessions (throttled per IP/country for 1h)
            $securityAlert = auth_check_session_anomaly($username, $info, $token, false);

            // Bind/refresh IP, GeoIP, device, browser & last_active on current hashed session
            $u = orm_table("sessions");
            $u->where("token", auth_hash_token($token));
            $u->update([
                "ip" => $info["ip"],
                "country" => $info["country"],
                "country_code" => $info["country_code"],
                "city" => $info["city"],
                "device" => $info["device"],
                "browser" => $info["browser"],
                "user_agent" => $info["user_agent"],
                "last_active" => now_ms()
            ]);
        }
    }

    $vpnMsg = "";
    if ($info["vpn_warning"] === "true") {
        $vpnMsg = "Отключите VPN для корректной работы Vondic";
    }

    return json_ok([
        "page" => $page,
        "username" => $username,
        "ip" => $info["ip"],
        "country" => $info["country"],
        "country_code" => $info["country_code"],
        "city" => $info["city"],
        "device" => $info["device"],
        "browser" => $info["browser"],
        "is_russia" => $info["is_russia"],
        "vpn_warning" => $info["vpn_warning"],
        "vpn_message" => $vpnMsg,
        "security_alert" => $securityAlert
    ]);
}
