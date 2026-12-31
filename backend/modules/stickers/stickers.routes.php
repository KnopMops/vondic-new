<?php

require_once "stickers.controller.php";

function stickers_routes(Request $req): string {
    if (route_is($req, "POST", "/api/stickers/packs/create")) {
        return stickers_controller_create_pack($req);
    }
    if (route_is($req, "POST", "/api/stickers/packs/add-sticker")) {
        return stickers_controller_add_sticker($req);
    }
    if (route_is($req, "DELETE", "/api/stickers/sticker") || route_is($req, "POST", "/api/stickers/sticker/delete")) {
        return stickers_controller_delete_sticker($req);
    }
    if (route_is($req, "GET", "/api/stickers/packs") || route_is($req, "POST", "/api/stickers/packs/list")) {
        return stickers_controller_list_packs($req);
    }
    if (route_is($req, "GET", "/api/stickers/pack") || route_is($req, "POST", "/api/stickers/pack")) {
        return stickers_controller_get_pack($req);
    }
    if (route_is($req, "POST", "/api/stickers/packs/install")) {
        return stickers_controller_install_pack($req);
    }
    if (route_is($req, "POST", "/api/stickers/packs/uninstall")) {
        return stickers_controller_uninstall_pack($req);
    }
    if (route_is($req, "GET", "/api/gifs/search") || route_is($req, "POST", "/api/gifs/search")) {
        return stickers_controller_search_gifs($req);
    }
    return "";
}
