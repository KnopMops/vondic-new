<?php

class OAuthClientModel {
    public string $clientId;
    public string $clientSecret;
    public string $name;
    public string $redirectUri;

    public function __construct(string $clientId, string $clientSecret, string $name, string $redirectUri) {
        $this->clientId = $clientId;
        $this->clientSecret = $clientSecret;
        $this->name = $name;
        $this->redirectUri = $redirectUri;
    }

    public function toJson(): string {
        return json_encode([
            "client_id" => $this->clientId,
            "client_secret" => $this->clientSecret,
            "name" => $this->name,
            "redirect_uri" => $this->redirectUri
        ]);
    }
}
