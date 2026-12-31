<?php

function keys_service_publish(
    string $token,
    string $identityKey,
    string $signedPrekey,
    string $oneTimePrekeys = "[]",
    string $fingerprint = ""
): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    if ($identityKey === "" || $signedPrekey === "") {
        return json_error("validation_error", "Укажите identity_key и signed_prekey");
    }
    $fp = trim($fingerprint);
    if ($fp === "") {
        $fp = sha256_hex($identityKey);
    }
    $opk = trim($oneTimePrekeys);
    if ($opk === "") {
        $opk = "[]";
    }
    $q = orm_table("device_prekeys");
    $q->where("username", $me);
    $q->delete();

    $ins = orm_table("device_prekeys");
    $ins->insert([
        "username" => $me,
        "identity_key" => $identityKey,
        "signed_prekey" => $signedPrekey,
        "one_time_prekeys" => $opk,
        "key_fingerprint" => $fp,
        "updated_at" => now_ms()
    ]);
    return json_ok([
        "username" => $me,
        "key_fingerprint" => $fp,
        "published" => "true"
    ]);
}

function keys_service_get_bundle(string $username): string {
    $clean = pg_ident(str_replace("@", "", trim($username)));
    $q = orm_table("device_prekeys");
    $q->where("username", $clean);
    $q->limit(1);
    $row = pg_first_row($q->selectJson());
    if ($row["username"] === "") {
        return json_error("not_found", "Публичные ключи пользователя не найдены");
    }
    $fp = $row["key_fingerprint"];
    if ($fp === "") {
        $fp = sha256_hex($row["identity_key"]);
    }
    return json_ok([
        "username" => $row["username"],
        "identity_key" => $row["identity_key"],
        "signed_prekey" => $row["signed_prekey"],
        "one_time_prekeys" => $row["one_time_prekeys"],
        "key_fingerprint" => $fp
    ]);
}
