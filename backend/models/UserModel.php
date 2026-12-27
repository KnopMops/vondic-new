<?php

class UserModel {
    public string $id;
    public string $username;
    public string $displayName;
    public bool $online;

    public function __construct(string $id, string $username, string $displayName, bool $online) {
        $this->id = $id;
        $this->username = $username;
        $this->displayName = $displayName;
        $this->online = $online;
    }

    public function toJson(): string {
        return json_encode([
            "id" => $this->id,
            "username" => $this->username,
            "display_name" => $this->displayName,
            "online" => $this->online
        ]);
    }
}
