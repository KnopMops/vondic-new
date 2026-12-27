<?php

function keys_service_publish(string $token, string $identityKey, string $signedPrekey): string {
    $me = auth_get_user($token);
    if ($me === "") {
        return json_error("unauthorized", "Требуется авторизация");
    }
    if ($identityKey === "" || $signedPrekey === "") {
        return json_error("validation_error", "Укажите identity_key и signed_prekey");
    }
    $q = orm_table("device_prekeys");
    $q->where("username", $me);
    $q->delete();

    $ins = orm_table("device_prekeys");
    $ins->insert([
        "username" => $me,
        "identity_key" => $identityKey,
        "signed_prekey" => $signedPrekey,
        "updated_at" => now_ms()
    ]);
    return json_ok([
        "username" => $me,
        "published" => "true"
    ]);
}

function keys_service_get_bundle(string $username): string {
    $q = orm_table("device_prekeys");
    $q->where("username", $username);
    $q->limit(1);
    $row = pg_first_row($q->selectJson());
    if ($row["username"] === "") {
        return json_error("not_found", "Публичные ключи пользователя не найдены");
    }
    return json_ok([
        "username" => $row["username"],
        "identity_key" => $row["identity_key"],
        "signed_prekey" => $row["signed_prekey"]
    ]);
}
