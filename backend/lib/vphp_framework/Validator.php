<?php

// VPHP Framework v2.0 — Fluent Request Validator (Laravel-style, zero external dependencies)
class Validator {
    public array $data;
    public string $firstErr;
    public int $errCount;

    public function __construct(array $data) {
        $this->data = $data;
        $this->firstErr = "";
        $this->errCount = 0;
    }

    public function addError(string $msg): void {
        if ($this->firstErr === "") {
            $this->firstErr = $msg;
        }
        $this->errCount = $this->errCount + 1;
    }

    public function val(string $field): string {
        return trim($this->data[$field]);
    }

    public function required(string $field, string $label = ""): void {
        if ($this->val($field) === "") {
            $name = ($label !== "") ? $label : $field;
            $this->addError("Поле '" . $name . "' обязательно для заполнения");
        }
    }

    public function minLen(string $field, int $min, string $label = ""): void {
        $v = $this->val($field);
        if ($v !== "" && strlen($v) < $min) {
            $name = ($label !== "") ? $label : $field;
            $this->addError("Поле '" . $name . "' должно содержать минимум " . strval($min) . " символов");
        }
    }

    public function maxLen(string $field, int $max, string $label = ""): void {
        $v = $this->val($field);
        if (strlen($v) > $max) {
            $name = ($label !== "") ? $label : $field;
            $this->addError("Поле '" . $name . "' не должно превышать " . strval($max) . " символов");
        }
    }

    public function email(string $field, string $label = ""): void {
        $v = $this->val($field);
        if ($v !== "" && preg_match("/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/", $v) === 0) {
            $name = ($label !== "") ? $label : $field;
            $this->addError("Поле '" . $name . "' должно быть корректным email");
        }
    }

    public function url(string $field, string $label = ""): void {
        $v = $this->val($field);
        if ($v !== "" && !str_starts_with($v, "http://") && !str_starts_with($v, "https://")) {
            $name = ($label !== "") ? $label : $field;
            $this->addError("Поле '" . $name . "' должно начинаться с http:// или https://");
        }
    }

    public function intRange(string $field, int $min, int $max, string $label = ""): void {
        $v = $this->val($field);
        if ($v !== "") {
            $name = ($label !== "") ? $label : $field;
            if (preg_match("/^-?[0-9]+$/", $v) === 0) {
                $this->addError("Поле '" . $name . "' должно быть целым числом");
                return;
            }
            $n = to_int($v);
            if ($n < $min || $n > $max) {
                $this->addError("Поле '" . $name . "' должно быть от " . strval($min) . " до " . strval($max));
            }
        }
    }

    public function inList(string $field, array $allowed, string $label = ""): void {
        $v = $this->val($field);
        if ($v !== "") {
            $found = false;
            foreach ($allowed as $item) {
                if ($item === $v) {
                    $found = true;
                    break;
                }
            }
            if (!$found) {
                $name = ($label !== "") ? $label : $field;
                $this->addError("Недопустимое значение поля '" . $name . "'");
            }
        }
    }

    public function regex(string $field, string $pattern, string $msg = ""): void {
        $v = $this->val($field);
        if ($v !== "" && preg_match($pattern, $v) === 0) {
            $this->addError(($msg !== "") ? $msg : ("Некорректный формат поля '" . $field . "'"));
        }
    }

    public function fails(): bool {
        return $this->errCount > 0;
    }

    public function passes(): bool {
        return $this->errCount === 0;
    }

    public function firstError(): string {
        return $this->firstErr;
    }

    public function errorResponse(): string {
        return http_response(422, "application/json; charset=utf-8", json_encode([
            "error" => "validation_failed",
            "message" => $this->firstErr,
            "errors_count" => strval($this->errCount)
        ]));
    }
}

function validator_make(array $data): Validator {
    return new Validator($data);
}
