<?php

// Vondic Seasonal Engine API — determines current season from server clock (or VONDIC_SEASON_OVERRIDE)
function season_month_from_unix_ms(int $ms): int {
    // Civil calendar conversion from Unix timestamp (Howard Hinnant algorithm, UTC+3 MSK)
    $days = intdiv($ms + 10800000, 86400000);
    $z = $days + 719468;
    $era = intdiv($z >= 0 ? $z : $z - 146096, 146097);
    $doe = $z - $era * 146097;
    $yoe = intdiv($doe - intdiv($doe, 1460) + intdiv($doe, 36524) - intdiv($doe, 146096), 365);
    $doy = $doe - (365 * $yoe + intdiv($yoe, 4) - intdiv($yoe, 100));
    $mp = intdiv(5 * $doy + 2, 153);
    return $mp + ($mp < 10 ? 3 : -9);
}

function season_get_payload(): string {
    $month = season_month_from_unix_ms(now_ms());
    $override = strtolower(trim(env_get("VONDIC_SEASON_OVERRIDE")));
    $season = "";
    if ($override === "winter" || $override === "spring" || $override === "summer" || $override === "autumn") {
        $season = $override;
    } elseif ($month === 12 || $month === 1 || $month === 2) {
        $season = "winter";
    } elseif ($month >= 3 && $month <= 5) {
        $season = "spring";
    } elseif ($month >= 6 && $month <= 8) {
        $season = "summer";
    } else {
        $season = "autumn";
    }

    $label = "Осень";
    $accent = "#F59E0B";
    if ($season === "winter") {
        $label = "Зима";
        $accent = "#38BDF8";
    } elseif ($season === "spring") {
        $label = "Весна";
        $accent = "#F472B6";
    } elseif ($season === "summer") {
        $label = "Лето";
        $accent = "#FBBF24";
    }

    return json_encode([
        "season" => $season,
        "month" => strval($month),
        "label" => $label,
        "accent" => $accent,
        "server_ts" => strval(now_ms()),
    ]);
}

function season_routes(Request $req): string {
    if (route_is($req, "GET", "/api/season") || route_is($req, "GET", "/public/v1/season")) {
        return season_get_payload();
    }
    return "";
}
