<?php

/**
 * Vondic Bot SDK v2.0 for VPHP (compiles to native C++20 binary via vphpc)
 */
class VondicBot {
    public string $token;
    public string $apiUrl;

    public function __construct(string $token, string $apiUrl = "http://127.0.0.1:8080") {
        $this->token = $token;
        $this->apiUrl = $apiUrl;
    }

    public function getMe(): string {
        $body = json_encode(["token" => $this->token]);
        return http_post_json($this->apiUrl . "/bot/getMe", $body);
    }

    public function getUpdates(int $offset = 0): string {
        $body = json_encode(["token" => $this->token, "offset" => to_string($offset)]);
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

    public function editMessage(string $chatId, string $messageId, string $text): string {
        $body = json_encode([
            "token" => $this->token,
            "chat_id" => $chatId,
            "message_id" => $messageId,
            "text" => $text
        ]);
        return http_post_json($this->apiUrl . "/bot/editMessage", $body);
    }

    public function deleteMessage(string $chatId, string $messageId): string {
        $body = json_encode([
            "token" => $this->token,
            "chat_id" => $chatId,
            "message_id" => $messageId
        ]);
        return http_post_json($this->apiUrl . "/bot/deleteMessage", $body);
    }

    public function answerCallbackQuery(string $chatId, string $toUser, string $text, bool $showAlert = false): string {
        $alert = $showAlert ? "true" : "false";
        $body = json_encode([
            "token" => $this->token,
            "chat_id" => $chatId,
            "to_user" => $toUser,
            "text" => $text,
            "show_alert" => $alert
        ]);
        return http_post_json($this->apiUrl . "/bot/answerCallbackQuery", $body);
    }

    public function setWebhook(string $url, string $secret = ""): string {
        $body = json_encode([
            "token" => $this->token,
            "url" => $url,
            "secret" => $secret
        ]);
        return http_post_json($this->apiUrl . "/bot/setWebhook", $body);
    }

    public function deleteWebhook(): string {
        $body = json_encode(["token" => $this->token]);
        return http_post_json($this->apiUrl . "/bot/deleteWebhook", $body);
    }

    public function getWebhookInfo(): string {
        $body = json_encode(["token" => $this->token]);
        return http_post_json($this->apiUrl . "/bot/getWebhookInfo", $body);
    }

    public function sendPhoto(string $chatId, string $photoUrl, string $caption = ""): string {
        $body = json_encode([
            "token" => $this->token,
            "chat_id" => $chatId,
            "photo_url" => $photoUrl,
            "caption" => $caption
        ]);
        return http_post_json($this->apiUrl . "/bot/sendPhoto", $body);
    }

    public function sendDocument(string $chatId, string $documentUrl, string $filename = "document", string $caption = ""): string {
        $body = json_encode([
            "token" => $this->token,
            "chat_id" => $chatId,
            "document_url" => $documentUrl,
            "filename" => $filename,
            "caption" => $caption
        ]);
        return http_post_json($this->apiUrl . "/bot/sendDocument", $body);
    }

    public function sendVoice(string $chatId, string $voiceUrl, string $duration = "0:05", string $caption = ""): string {
        $body = json_encode([
            "token" => $this->token,
            "chat_id" => $chatId,
            "voice_url" => $voiceUrl,
            "duration" => $duration,
            "caption" => $caption
        ]);
        return http_post_json($this->apiUrl . "/bot/sendVoice", $body);
    }

    public function sendPoll(string $chatId, string $question, string $optionsJson, bool $isQuiz = false, int $correctIdx = -1): string {
        $quiz = $isQuiz ? "true" : "false";
        $body = json_encode([
            "token" => $this->token,
            "chat_id" => $chatId,
            "question" => $question,
            "options_json" => $optionsJson,
            "is_quiz" => $quiz,
            "correct_idx" => to_string($correctIdx)
        ]);
        return http_post_json($this->apiUrl . "/bot/sendPoll", $body);
    }

    public function sendChannelPost(string $channelSlug, string $text): string {
        $body = json_encode([
            "token" => $this->token,
            "channel_slug" => $channelSlug,
            "text" => $text
        ]);
        return http_post_json($this->apiUrl . "/bot/sendChannelPost", $body);
    }

    public function answerInlineQuery(string $queryId, string $resultsJson): string {
        $body = json_encode([
            "token" => $this->token,
            "query_id" => $queryId,
            "results_json" => $resultsJson
        ]);
        return http_post_json($this->apiUrl . "/bot/answerInlineQuery", $body);
    }

    public function kickMember(string $chatId, string $username): string {
        $body = json_encode([
            "token" => $this->token,
            "chat_id" => $chatId,
            "username" => $username
        ]);
        return http_post_json($this->apiUrl . "/bot/kickMember", $body);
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
        $rep = $replaceInput ? "true" : "false";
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

    public static function verifyWebhook(string $updateJson, string $secret, string $signature): bool {
        return sha256_hex($updateJson . ":" . $secret) === $signature;
    }

    /**
     * Splits raw JSON array from getUpdates() into individual JSON object strings (VPHP-native).
     */
    public function splitUpdates(string $raw): array {
        if ($raw === "" || $raw === "[]" || !str_contains($raw, "update_id")) {
            return [];
        }
        $trimmed = trim($raw);
        if (str_starts_with($trimmed, "[")) {
            $trimmed = substr($trimmed, 1, strlen($trimmed) - 2);
        }
        $chunks = explode("},{", $trimmed);
        $items = [];
        foreach ($chunks as $chunk) {
            $item = trim($chunk);
            if ($item === "") {
                continue;
            }
            if (!str_starts_with($item, "{")) {
                $item = "{" . $item;
            }
            if (!str_ends_with($item, "}")) {
                $item = $item . "}";
            }
            $items[] = $item;
        }
        return $items;
    }
}
