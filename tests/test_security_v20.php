<?php
declare(strict_types=1);

// VPHP v2.0.0 Security & Visibility Test Suite

class SecureAccount {
    private string $secret;
    protected string $role;
    public readonly string $username;

    public function __construct(string $username, string $secret, string $role = "user") {
        $this->username = $username;
        $this->secret = $secret;
        $this->role = $role;
    }

    public function getRole(): string {
        return $this->role;
    }

    public function hasSecret(): bool {
        return $this->secret !== "";
    }
}

function test_scrypt_unique_salt(): bool {
    $h1 = argon2_hash("SuperSecret123!", "");
    $h2 = argon2_hash("SuperSecret123!", "");
    if ($h1 === "" || $h2 === "") {
        echo "FAIL: empty hash\n";
        return false;
    }
    if ($h1 === $h2) {
        echo "FAIL: hashes with random salt must differ\n";
        return false;
    }
    if (!password_verify_hash("SuperSecret123!", $h1)) {
        echo "FAIL: password_verify_hash rejected valid password (h1)\n";
        return false;
    }
    if (!password_verify_hash("SuperSecret123!", $h2)) {
        echo "FAIL: password_verify_hash rejected valid password (h2)\n";
        return false;
    }
    if (password_verify_hash("WrongPassword", $h1)) {
        echo "FAIL: password_verify_hash accepted wrong password\n";
        return false;
    }
    return true;
}

function test_argon2id_optional(): bool {
    $h = argon2id_native_hash("ArgonPass456!", "");
    if (!password_verify_hash("ArgonPass456!", $h)) {
        echo "FAIL: argon2id_native_hash verify failed\n";
        return false;
    }
    if (password_verify_hash("BadPass", $h)) {
        echo "FAIL: argon2id_native_hash accepted wrong password\n";
        return false;
    }
    return true;
}

function test_visibility_and_readonly(): bool {
    $acc = new SecureAccount("alice", "top_secret", "admin");
    return $acc->username === "alice" && $acc->getRole() === "admin" && $acc->hasSecret();
}

$ok1 = test_scrypt_unique_salt();
$ok2 = test_argon2id_optional();
$ok3 = test_visibility_and_readonly();

if ($ok1 && $ok2 && $ok3) {
    echo "ALL VPHP v2.0.0 SECURITY TESTS PASSED\n";
} else {
    echo "VPHP v2.0.0 SECURITY TESTS FAILED\n";
}
