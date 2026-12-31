<?php

require_once "../vondic_bot.php";

$bot = new VondicBot("PASTE_YOUR_VBOT_TOKEN_HERE", "http://127.0.0.1:8080");
echo "[vphp-bot] Информация о боте: " . $bot->getMe() . "\n";

// Сборка в автономный C++20 бинарник:
// .\vphpc.exe build sdk\php\examples\demo_bot.php -o build\demo_bot.exe

function on_vondic_update(VondicBot $b, string $kind, string $chatId, string $from, string $payload, int $uid): void {
    echo "[vphp-bot] #" . to_string($uid) . " (" . $kind . ") от @" . $from . ": " . $payload . "\n";

    if ($kind === "message") {
        if ($payload === "/start") {
            $inline = "[[{\"text\":\"🔔 Toast-ответ\",\"callback_data\":\"toast_demo\",\"style\":\"primary\"},{\"text\":\"📊 Опрос\",\"callback_data\":\"poll_demo\",\"style\":\"success\"}]]";
            $b->sendWithInlineButtons($chatId, "Привет, @" . $from . "! Я нативный VPHP-бот v2.", $inline);
            return;
        }
        if ($payload === "/edit") {
            $sent = json_decode($b->sendMessage($chatId, "⏳ Загрузка..."));
            sleep_ms(500);
            $b->editMessage($chatId, $sent["id"], "✅ Готово! Сообщение отредактировано через Bot API v2.");
            return;
        }
        $b->sendMessage($chatId, "Эхо: " . $payload);
        return;
    }

    if ($kind === "callback_query") {
        if ($payload === "toast_demo") {
            $b->answerCallbackQuery($chatId, $from, "✅ Кнопка сработала (нативный VPHP-бот)!", false);
        } elseif ($payload === "poll_demo") {
            $b->sendPoll($chatId, "Какой SDK Vondic лучше?", "[\"VPHP (C++20)\",\"Python (aiogram)\",\"TypeScript\"]", false, -1);
            $b->answerCallbackQuery($chatId, $from, "Опрос опубликован!", false);
        }
        return;
    }

    if ($kind === "inline_query") {
        $qObj = json_decode($payload);
        $qid = $qObj["query_id"];
        $qText = $qObj["query"];
        $results = "[{\"id\":\"1\",\"title\":\"Отправить: " . $qText . "\",\"description\":\"Inline-результат от VPHP-бота\",\"message_text\":\"⚡ " . $qText . "\"}]";
        $b->answerInlineQuery($qid, $results);
    }
}

$offset = 0;
while (true) {
    $raw = $bot->getUpdates($offset);
    $updates = $bot->splitUpdates($raw);
    foreach ($updates as $itemJson) {
        $obj = json_decode($itemJson);
        $uid = to_int($obj["update_id"]);
        if ($uid > $offset) {
            $offset = $uid;
        }
        if ($obj["kind"] !== "" && $obj["chat_id"] !== "") {
            on_vondic_update($bot, $obj["kind"], $obj["chat_id"], $obj["from_user"], $obj["payload"], $uid);
        }
    }
    sleep_ms(800);
}
