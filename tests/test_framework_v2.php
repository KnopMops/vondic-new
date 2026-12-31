<?php
declare(strict_types=1);

require_once "../framework/Request.php";
require_once "../framework/Response.php";
require_once "../framework/Router.php";
require_once "../framework/Validator.php";
require_once "../framework/Paginator.php";

function test_parameterized_router(): void {
    $req = new Request("GET", "/api/users/42/posts/99?page=2", "");
    assert_true(route_get($req, "/api/users/{id}/posts/{post_id}"), "route_get should match parameterized path");
    assert_true(!route_post($req, "/api/users/{id}/posts/{post_id}"), "route_post should not match GET");
    assert_eq("42", route_param($req, "/api/users/{id}/posts/{post_id}", "id"), "Extract {id}");
    assert_eq("99", route_param($req, "/api/users/{id}/posts/{post_id}", "post_id"), "Extract {post_id}");
    assert_eq("2", $req->input("page"), "Request::input reads query string fallback");
    assert_eq(2, $req->intInput("page"), "Request::intInput parses integer");
}

function test_fluent_validator(): void {
    $v = validator_make(["email" => "bad-email", "password" => "123", "role" => "guest"]);
    $v->required("email");
    $v->email("email");
    $v->minLen("password", 8);
    $v->inList("role", ["user", "admin"]);
    assert_true($v->fails(), "Invalid payload should fail");
    assert_eq(3, $v->errCount, "Should collect 3 errors");
    assert_true(str_contains($v->errorResponse(), "422"), "errorResponse should use HTTP 422");

    $ok = validator_make(["email" => "dev@vondic.ru", "password" => "strongpass123", "role" => "admin"]);
    $ok->required("email");
    $ok->email("email");
    $ok->minLen("password", 8);
    $ok->inList("role", ["user", "admin"]);
    assert_true($ok->passes(), "Valid payload should pass");
}

function test_paginator_and_responses(): void {
    $req = new Request("GET", "/api/items?page=2&per_page=10", "");
    $p = paginate_from_request($req, 20, 50);
    assert_eq(2, $p->page, "Page 2");
    assert_eq(10, $p->perPage, "Per page 10");
    assert_eq(10, $p->offset, "Offset 10");
    $wrapped = $p->wrapJson("[{\"id\":11}]", 25);
    assert_true(str_contains($wrapped, "\"total_pages\":\"3\""), "25 items / 10 per page = 3 pages");
    assert_true(str_contains($wrapped, "\"has_next\":\"true\""), "Page 2 of 3 has_next=true");

    $r201 = res_created(["id" => "abc"]);
    assert_true(str_contains($r201, "201"), "res_created uses HTTP 201");
}
