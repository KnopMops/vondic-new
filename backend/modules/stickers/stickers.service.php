<?php

function stickers_service_create_pack(string $token, string $slugRaw, string $titleRaw, string $coverUrl = ""): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $slug = pg_ident(strtolower(trim($slugRaw)));
    $title = sanitize_text($titleRaw);
    if ($slug === "" || strlen($slug) < 2 || $title === "") {
        return json_error("validation_error", "Укажите slug (латиница) и название стикерпака");
    }
    $chk = orm_table("sticker_packs");
    $chk->select("slug");
    $chk->where("slug", $slug);
    $chk->limit(1);
    $ex = pg_first_row($chk->selectJson());
    if ($ex["slug"] !== "") {
        return json_error("conflict", "Стикерпак с таким slug уже существует");
    }
    $now = now_ms();
    $safeCover = ($coverUrl === "") ? "" : safe_url($coverUrl);
    $ins = orm_table("sticker_packs");
    $ins->insert([
        "slug" => $slug,
        "title" => $title,
        "author" => $me,
        "cover_url" => $safeCover,
        "is_public" => "true",
        "installs" => "1",
        "created_at" => $now
    ]);
    $uins = orm_table("user_sticker_packs");
    $uins->insert([
        "id" => "usp_" . $me . "_" . $slug,
        "username" => $me,
        "pack_slug" => $slug,
        "created_at" => $now
    ]);
    return json_created([
        "slug" => $slug,
        "title" => $title,
        "author" => $me,
        "cover_url" => $safeCover,
        "installs" => "1",
        "created_at" => $now
    ]);
}

function stickers_service_add_sticker(string $token, string $slugRaw, string $urlRaw, string $emojiRaw = "✨", string $labelRaw = ""): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $slug = pg_ident(strtolower(trim($slugRaw)));
    $url = safe_url(trim($urlRaw));
    if ($slug === "" || $url === "") {
        return json_error("validation_error", "Укажите pack_slug и корректный URL стикера");
    }
    $pq = orm_table("sticker_packs");
    $pq->select("slug, author, cover_url");
    $pq->where("slug", $slug);
    $pq->limit(1);
    $pack = pg_first_row($pq->selectJson());
    if ($pack["slug"] === "") {
        return json_error("not_found", "Стикерпак не найден");
    }
    if ($pack["author"] !== $me) {
        return json_error("forbidden", "Добавлять стикеры может только автор пака");
    }
    $sid = gen_id("stk");
    $emoji = trim($emojiRaw);
    if ($emoji === "") {
        $emoji = "✨";
    }
    $label = sanitize_text($labelRaw);
    $now = now_ms();
    $ins = orm_table("stickers");
    $ins->insert([
        "id" => $sid,
        "pack_slug" => $slug,
        "url" => $url,
        "emoji" => $emoji,
        "label" => $label,
        "sort_order" => to_string($now % 1000000),
        "created_at" => $now
    ]);
    if ($pack["cover_url"] === "") {
        $pu = orm_table("sticker_packs");
        $pu->where("slug", $slug);
        $pu->update(["cover_url" => $url]);
    }
    return json_created([
        "id" => $sid,
        "pack_slug" => $slug,
        "url" => $url,
        "emoji" => $emoji,
        "label" => $label,
        "created_at" => $now
    ]);
}

function stickers_service_delete_sticker(string $token, string $stickerId): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $sq = orm_table("stickers");
    $sq->select("id, pack_slug");
    $sq->where("id", $stickerId);
    $sq->limit(1);
    $stk = pg_first_row($sq->selectJson());
    if ($stk["id"] === "") {
        return json_error("not_found", "Стикер не найден");
    }
    $pq = orm_table("sticker_packs");
    $pq->select("author");
    $pq->where("slug", $stk["pack_slug"]);
    $pq->limit(1);
    $pack = pg_first_row($pq->selectJson());
    if ($pack["author"] !== $me) {
        return json_error("forbidden", "Удалять стикеры может только автор пака");
    }
    $d = orm_table("stickers");
    $d->where("id", $stickerId);
    $d->delete();
    return json_ok(["id" => $stickerId, "deleted" => "true"]);
}

function stickers_service_list_packs(string $token): string {
    $me = ($token !== "") ? auth_get_user($token) : "";
    $pq = orm_table("sticker_packs");
    $pq->select("slug, title, author, cover_url, is_public, installs, created_at");
    $pq->where("is_public", "true");
    $pq->orderBy("installs", "DESC");
    $pq->limit(50);
    $packsJson = $pq->selectJson();

    $sq = orm_table("stickers");
    $sq->select("id, pack_slug, url, emoji, label, sort_order");
    $sq->orderBy("sort_order", "ASC");
    $sq->limit(500);
    $stickersJson = $sq->selectJson();

    $installedJson = "[]";
    if ($me !== "") {
        $uq = orm_table("user_sticker_packs");
        $uq->select("pack_slug");
        $uq->where("username", $me);
        $uq->limit(100);
        $installedJson = $uq->selectJson();
    }
    return "{\"packs\":" . $packsJson . ",\"stickers\":" . $stickersJson . ",\"installed\":" . $installedJson . "}";
}

function stickers_service_get_pack(string $slugRaw): string {
    $slug = pg_ident(strtolower(trim($slugRaw)));
    $pq = orm_table("sticker_packs");
    $pq->where("slug", $slug);
    $pq->limit(1);
    $packJson = $pq->selectJson();
    $pack = pg_first_row($packJson);
    if ($pack["slug"] === "") {
        return json_error("not_found", "Стикерпак не найден");
    }
    $sq = orm_table("stickers");
    $sq->where("pack_slug", $slug);
    $sq->orderBy("sort_order", "ASC");
    $sq->limit(120);
    $stickersJson = $sq->selectJson();
    return "{\"pack\":" . json_encode($pack) . ",\"stickers\":" . $stickersJson . "}";
}

function stickers_service_install_pack(string $token, string $slugRaw, bool $install): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $slug = pg_ident(strtolower(trim($slugRaw)));
    $id = "usp_" . $me . "_" . $slug;
    if ($install) {
        $chk = orm_table("user_sticker_packs");
        $chk->select("id");
        $chk->where("id", $id);
        $chk->limit(1);
        $ex = pg_first_row($chk->selectJson());
        if ($ex["id"] === "") {
            $ins = orm_table("user_sticker_packs");
            $ins->insert([
                "id" => $id,
                "username" => $me,
                "pack_slug" => $slug,
                "created_at" => now_ms()
            ]);
            $pu = orm_table("sticker_packs");
            $pu->where("slug", $slug);
            $pu->increment("installs", 1);
        }
        return json_ok(["slug" => $slug, "installed" => "true"]);
    }
    $d = orm_table("user_sticker_packs");
    $d->where("id", $id);
    $d->delete();
    return json_ok(["slug" => $slug, "installed" => "false"]);
}

function stickers_service_search_gifs(string $queryRaw): string {
    $q = strtolower(trim($queryRaw));
    $tenorKey = env_get("TENOR_API_KEY");
    if ($tenorKey !== "" && $q !== "") {
        $enc = str_replace(" ", "%20", $q);
        $url = "https://tenor.googleapis.com/v2/search?q=" . $enc . "&key=" . $tenorKey . "&limit=18&media_filter=tinygif,webp";
        $raw = http_get($url);
        if ($raw !== "" && str_contains($raw, "results")) {
            return $raw;
        }
    }

    // Built-in fast local WebP GIF catalog with bilingual search tags (flat VPHP strings)
    $catalog = [
        "gif_popcorn|/stickers/gif_popcorn.webp|Попкорн|попкорн popcorn кино watch смотрю жду драма drama",
        "gif_dance|/stickers/gif_dance.webp|Танцы|танцы dance party праздник веселье музыка music",
        "gif_clap|/stickers/gif_clap.webp|Аплодисменты|аплодисменты clap браво bravo молодец хорошо good",
        "gif_eyes|/stickers/gif_eyes.webp|Смотрю...|смотрю eyes глаза подозрительно sus интересно",
        "gif_cat|/stickers/gif_cat.webp|Котик|котик cat кот мило cute мяу meow",
        "gif_bolt|/stickers/gif_bolt.webp|Молниеносно|молния bolt fast быстро скорость ракета огонь",
        "stk_rocket|/stickers/rocket.webp|Полетели!|ракета rocket запуск launch космос space поехали",
        "stk_fire|/stickers/fire.webp|Огонь!|огонь fire жара круто lit hot",
        "stk_party|/stickers/party.webp|Празднуем!|праздник party ура поздравляю congrats др",
        "stk_coffee|/stickers/coffee.webp|Кофе-брейк|кофе coffee утро перерыв break работа",
        "stk_deploy|/stickers/deploy.webp|В прод!|прод deploy релиз release код code",
        "stk_love|/stickers/love.webp|Обожаю|любовь love сердце heart лайк мило"
    ];

    $out = "[";
    $first = true;
    foreach ($catalog as $entry) {
        $parts = explode("|", $entry);
        $id = $parts[0];
        $url = $parts[1];
        $title = $parts[2];
        $tags = $parts[3];
        if ($q === "" || str_contains(strtolower($title), $q) || str_contains($tags, $q)) {
            if (!$first) {
                $out .= ",";
            }
            $first = false;
            $out .= json_encode([
                "id" => $id,
                "url" => $url,
                "title" => $title
            ]);
        }
    }
    $out .= "]";
    return "{\"items\":" . $out . "}";
}
