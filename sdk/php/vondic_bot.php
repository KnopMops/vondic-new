<?php

class VondicBot {
    public string $token;
    public string $apiUrl;

    public function __construct(string $token, string $apiUrl) {
        $this->token = $token;
        $this->apiUrl = $apiUrl;
    }

    public function getMe(): string {
        $body = json_encode(["token" => $this->token]);
        return http_post_json($this->apiUrl . "/bot/getMe", $body);
    }

    public function getUpdates(int $offset): string {
        $body = json_encode(["token" => $this->token, "offset" => $offset]);
        return http_post_json($this->apiUrl . "/bot/getUpdates", $body);
    }

    public function sendMessage(string $chatId, string $text): string {
        $body = json_encode([
            "token" => $this->token,
            "chat_id" => $chatId,
            "text" => $text
        ]);
        return http_post_json($this->apiUrl . "/bot/sendMessage", $body);
    }

    public function sendWithInlineButtons(string $chatId, string $text, string $inlineJson): string {
        $full = $text . "\n[bot_ui:{\"inline\":" . $inlineJson . "}]";
        return $this->sendMessage($chatId, $full);
    }

    public function sendWithKeyboard(string $chatId, string $text, string $keyboardJson): string {
        $full = $text . "\n[bot_ui:{\"keyboard\":" . $keyboardJson . "}]";
        return $this->sendMessage($chatId, $full);
    }

    public function sendWithBottomKeyboard(string $chatId, string $text, string $keyboardJson, bool $replaceInput): string {
        $rep = "false";
        if ($replaceInput) {
            $rep = "true";
        }
        $full = $text . "\n[bot_ui:{\"keyboard\":" . $keyboardJson . ",\"keyboard_replace_input\":" . $rep . "}]";
        return $this->sendMessage($chatId, $full);
    }

    public function removeKeyboard(string $chatId, string $text): string {
        $full = $text . "\n[bot_ui:{\"keyboard_remove\":true}]";
        return $this->sendMessage($chatId, $full);
    }

    public function openModal(string $chatId, string $text, string $modalJson): string {
        $full = $text . "\n[bot_ui:{\"modal\":" . $modalJson . "}]";
        return $this->sendMessage($chatId, $full);
    }
}
