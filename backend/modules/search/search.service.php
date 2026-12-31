<?php

function search_service_global(string $query): string {
    $q = str_replace("@", "", trim($query));
    if ($q === "") {
        return "{\"users\":[],\"channels\":[],\"stickers\":[]}";
    }
    $like = "%" . $q . "%";

    // PostgreSQL Full-Text Search (tsvector GIN) + ILIKE prefix fallback
    $usersJson = pg_exec_params(
        "SELECT id, username, display_name, bio, avatar_url FROM users "
        . "WHERE to_tsvector('simple', coalesce(username,'') || ' ' || coalesce(display_name,'') || ' ' || coalesce(bio,'')) @@ plainto_tsquery('simple', $1) "
        . "OR username ILIKE $2 OR display_name ILIKE $2 "
        . "LIMIT 25",
        [$q, $like]
    );

    $channelsJson = pg_exec_params(
        "SELECT slug, title, description, avatar_url, owner, subscribers, verified, is_private FROM channels "
        . "WHERE to_tsvector('simple', coalesce(slug,'') || ' ' || coalesce(title,'') || ' ' || coalesce(description,'')) @@ plainto_tsquery('simple', $1) "
        . "OR title ILIKE $2 OR slug ILIKE $2 "
        . "ORDER BY subscribers DESC LIMIT 25",
        [$q, $like]
    );

    $stickersJson = pg_exec_params(
        "SELECT slug, title, author, cover_url, installs FROM sticker_packs "
        . "WHERE is_public = TRUE AND (title ILIKE $1 OR slug ILIKE $1) "
        . "ORDER BY installs DESC LIMIT 12",
        [$like]
    );

    return "{\"users\":" . $usersJson . ",\"channels\":" . $channelsJson . ",\"stickers\":" . $stickersJson . "}";
}

function search_service_messages(
    string $token,
    string $chatId,
    string $queryRaw,
    string $filterRaw = "all",
    string $authorRaw = "",
    int $fromTs = 0,
    int $toTs = 0
): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    if ($chatId === "" || !chats_user_can_access($me, $chatId)) {
        return json_error("forbidden", "Нет доступа к чату");
    }
    $now = now_ms();
    $q = orm_table("messages");
    $q->where("chat_id", $chatId);
    $q->whereLte("scheduled_at", $now);
    $author = pg_ident(str_replace("@", "", trim($authorRaw)));
    if ($author !== "") {
        $q->where("author", $author);
    }
    if ($fromTs > 0) {
        $q->whereGt("ts", $fromTs - 1);
    }
    if ($toTs > 0) {
        $q->whereLt("ts", $toTs + 1);
    }
    $q->orderBy("ts", "DESC");
    $q->limit(300);
    $raw = vproto_decrypt_json($q->selectJson(), vproto_key());

    $needle = strtolower(trim($queryRaw));
    $flt = strtolower(trim($filterRaw));
    if ($flt === "") {
        $flt = "all";
    }

    // Filter JSON array objects cleanly by decrypted text and media type
    $out = "[";
    $first = true;
    $pos = 0;
    $len = strlen($raw);
    $matchedCount = 0;
    while ($matchedCount < 60) {
        $objStart = strpos($raw, "{", $pos);
        if ($objStart < 0) {
            break;
        }
        $depth = 0;
        $inStr = false;
        $esc = false;
        $objEnd = -1;
        for ($i = $objStart; $i < $len; $i++) {
            $ch = substr($raw, $i, 1);
            if ($esc) {
                $esc = false;
                continue;
            }
            if ($ch === "\\") {
                $esc = true;
                continue;
            }
            if ($ch === "\"") {
                $inStr = !$inStr;
                continue;
            }
            if (!$inStr) {
                if ($ch === "{") {
                    $depth = $depth + 1;
                } elseif ($ch === "}") {
                    $depth = $depth - 1;
                    if ($depth === 0) {
                        $objEnd = $i;
                        break;
                    }
                }
            }
        }
        if ($objEnd < 0) {
            break;
        }
        $objStr = substr($raw, $objStart, $objEnd - $objStart + 1);
        $pos = $objEnd + 1;
        $obj = json_decode($objStr);
        $txt = $obj["text"];
        $txtLow = strtolower($txt);

        $typeOk = true;
        if ($flt === "media") {
            $typeOk = str_contains($txtLow, "[img:") || str_contains($txtLow, "[img]") || str_contains($txtLow, "[video:") || str_contains($txtLow, "[video]") || str_contains($txtLow, "[videonote");
        } elseif ($flt === "files") {
            $typeOk = str_contains($txtLow, "[file:") || str_contains($txtLow, "[file]");
        } elseif ($flt === "links") {
            $typeOk = str_contains($txtLow, "http://") || str_contains($txtLow, "https://");
        } elseif ($flt === "voice") {
            $typeOk = str_contains($txtLow, "[voice") || str_contains($txtLow, "[audio");
        }
        if (!$typeOk) {
            continue;
        }
        if ($needle !== "" && !str_contains($txtLow, $needle) && !str_contains(strtolower($obj["author"]), $needle)) {
            continue;
        }
        if (!$first) {
            $out .= ",";
        }
        $first = false;
        $out .= $objStr;
        $matchedCount = $matchedCount + 1;
    }
    $out .= "]";
    return "{\"items\":" . $out . ",\"count\":" . to_string($matchedCount) . "}";
}
