<?php

function polls_service_create(
    string $token,
    string $targetId,
    string $targetType,
    string $question,
    string $optionsJson,
    string $isQuiz,
    int $correctIdx
): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    $safeQ = sanitize_text($question);
    if ($targetId === "" || $safeQ === "" || $optionsJson === "") {
        return json_error("validation_error", "Укажите вопрос и варианты ответа");
    }
    $pid = gen_id("poll");
    $now = now_ms();
    $quizFlag = ($isQuiz === "true" || $isQuiz === "1") ? "true" : "false";
    $type = ($targetType === "channel") ? "channel" : "chat";
    $ins = orm_table("polls");
    $ins->insert([
        "id" => $pid,
        "target_id" => sanitize_text($targetId),
        "target_type" => $type,
        "question" => $safeQ,
        "options_json" => $optionsJson,
        "is_quiz" => $quizFlag,
        "correct_idx" => $correctIdx,
        "created_by" => $me,
        "created_at" => $now
    ]);
    $out = json_created([
        "id" => $pid,
        "target_id" => $targetId,
        "target_type" => $type,
        "question" => $safeQ,
        "options_json" => $optionsJson,
        "is_quiz" => $quizFlag,
        "correct_idx" => $correctIdx,
        "created_by" => $me,
        "created_at" => $now
    ]);
    ws_broadcast("{\"event\":\"poll.created\",\"data\":" . $out . "}");
    return $out;
}

function polls_service_list(string $token, string $targetId): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    if ($targetId === "") {
        return "[]";
    }
    $pq = orm_table("polls");
    $pq->where("target_id", $targetId);
    $pq->orderBy("created_at", "DESC");
    $pq->limit(25);
    $pollsJson = $pq->selectJson();

    $vq = orm_table("poll_votes");
    $vq->orderBy("created_at", "DESC");
    $vq->limit(300);
    $votesJson = $vq->selectJson();

    return "{\"polls\":" . $pollsJson . ",\"votes\":" . $votesJson . "}";
}

function polls_service_vote(string $token, string $pollId, int $optionIdx): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    if ($pollId === "" || $optionIdx < 0) {
        return json_error("validation_error", "Укажите опрос и вариант ответа");
    }
    $vid = "pv_" . $pollId . "_" . $me;
    $del = orm_table("poll_votes");
    $del->where("id", $vid);
    $del->delete();

    $ins = orm_table("poll_votes");
    $ins->insert([
        "id" => $vid,
        "poll_id" => $pollId,
        "username" => $me,
        "option_idx" => $optionIdx,
        "created_at" => now_ms()
    ]);
    $out = json_ok([
        "poll_id" => $pollId,
        "username" => $me,
        "option_idx" => $optionIdx
    ]);
    ws_broadcast("{\"event\":\"poll.voted\",\"data\":" . $out . "}");
    return $out;
}
