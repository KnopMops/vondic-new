<?php

require_once "stickers.service.php";

function stickers_controller_create_pack(Request $req): string {
    return stickers_service_create_pack(
        $req->token(),
        $req->param("slug"),
        $req->param("title"),
        $req->param("cover_url")
    );
}

function stickers_controller_add_sticker(Request $req): string {
    return stickers_service_add_sticker(
        $req->token(),
        $req->param("pack_slug"),
        $req->param("url"),
        $req->param("emoji"),
        $req->param("label")
    );
}

function stickers_controller_delete_sticker(Request $req): string {
    return stickers_service_delete_sticker($req->token(), trim($req->param("sticker_id")));
}

function stickers_controller_list_packs(Request $req): string {
    return stickers_service_list_packs($req->token());
}

function stickers_controller_get_pack(Request $req): string {
    $slug = trim($req->query("slug"));
    if ($slug === "") {
        $slug = trim($req->param("slug"));
    }
    return stickers_service_get_pack($slug);
}

function stickers_controller_install_pack(Request $req): string {
    return stickers_service_install_pack($req->token(), $req->param("slug"), true);
}

function stickers_controller_uninstall_pack(Request $req): string {
    return stickers_service_install_pack($req->token(), $req->param("slug"), false);
}

function stickers_controller_search_gifs(Request $req): string {
    $q = $req->query("q");
    if ($q === "") {
        $q = $req->param("q");
    }
    return stickers_service_search_gifs($q);
}
