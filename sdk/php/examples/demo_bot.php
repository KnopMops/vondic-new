<?php

require_once "../vondic_bot.php";

$bot = new VondicBot("PASTE_YOUR_VBOT_TOKEN_HERE", "http://127.0.0.1:8080");
echo "[vphp-bot] Информация о боте: " . $bot->getMe() . "\n";

// Пример компилируемого нативного PHP-бота для Vondic (сборка: .\vphpc.exe build sdk\php\examples\demo_bot.php -o build\demo_bot.exe)
$offset = 0;
while (true) {
    $raw = $bot->getUpdates($offset);
    if ($raw !== "[]" && $raw !== "") {
        echo "[vphp-bot] Новое событие: " . $raw . "\n";
        $offset = now_ms();
    }
    sleep_ms(1000);
}
