# VPHP Framework v2.0 (Laravel / Symfony Style)

Лёгкий, нативно компилируемый фреймворк для VPHP (`vphpc v1.6+`) без внешних зависимостей:

- **Параметризованный роутер (`Router.php`):** `route_get($req, "/api/users/{id}")`, `route_post(...)`, `route_put(...)`, `route_patch(...)`, `route_delete(...)`, `route_param($req, $pattern, "id")`.
- **Валидатор (`Validator.php`):** `validator_make($req->json())` → `required`, `email`, `url`, `minLen`, `maxLen`, `intRange`, `inList`, `regex`, `fails()`, `errorResponse()` (HTTP 422).
- **Пагинация (`Paginator.php`):** `paginate_from_request($req, 20, 100)` → `offset`, `perPage`, `wrapJson($rowsJson, $total)`.
- **HTTP-ответы (`Response.php`):** `res_ok()`, `res_created()`, `res_no_content()`, `res_bad_request()`, `res_unauthorized()`, `res_forbidden()`, `res_not_found()`, `res_unprocessable()`, `res_html()`, `res_sse()`, `res_stream()`.
- **Удобный `Request` (`Request.php`):** `$req->input("key", "default")`, `$req->intInput("limit", 20)`, `$req->boolInput("active")`, `$req->ip()`, `$req->token()`.
- **Middleware, DI-контейнер и Event Bus (`Middleware.php`):** `mw_rate_limit_response()`, `container_set()`/`container_get()`, `event_emit()`/`event_last()`.

## Пример контроллера
```php
<?php
declare(strict_types=1);
require_once "framework/vphp.php";

function handle(string $method, string $path, string $body): string {
    $req = new Request($method, $path, $body);

    if (route_get($req, "/api/users/{id}")) {
        $id = route_param($req, "/api/users/{id}", "id");
        return res_ok(["id" => $id, "ip" => $req->ip()]);
    }

    if (route_post($req, "/api/users")) {
        $v = validator_make($req->json());
        $v->required("email");
        $v->email("email");
        $v->minLen("password", 8);
        if ($v->fails()) {
            return $v->errorResponse(); // HTTP 422 JSON
        }
        event_emit("user_registered", json_encode(["email" => $req->input("email")]));
        return res_created(["status" => "created"]);
    }

    return res_not_found("Маршрут не найден");
}
```
