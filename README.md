<p align="center">
  <img src="./assets/vphp-logo.jpg" alt="VPHP Compiler Logo" width="700" />
</p>

<h1 align="center">VPHP</h1>

<p align="center">
  <strong>Пишите на современном PHP 8.x — деплойте одиночный нативный C++20 бинарник без PHP-FPM, Nginx и сторонних библиотек.</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/release-v2.0.0-6366f1?style=for-the-badge" alt="Release v2.0.0" />
  <img src="https://img.shields.io/badge/framework-v2.0%20(Laravel--style)-ec4899?style=for-the-badge" alt="VPHP Framework v2.0" />
  <img src="https://img.shields.io/badge/PHP-8.1--8.4-8b5cf6?style=for-the-badge" alt="PHP 8.x" />
  <img src="https://img.shields.io/badge/backend-C%2B%2B20%20AOT-22d3ee?style=for-the-badge" alt="C++20 AOT" />
  <img src="https://img.shields.io/badge/IDE-Native%20LSP%20%2B%20VS%20Code-a855f7?style=for-the-badge" alt="LSP + VS Code" />
  <img src="https://img.shields.io/badge/platform-Windows%20%7C%20Linux%20x64-0ea5e9?style=for-the-badge" alt="Windows & Linux x64" />
  <img src="https://img.shields.io/badge/runtime%20deps-OpenSSL%20only-10b981?style=for-the-badge" alt="OpenSSL Runtime Only" />
</p>

<p align="center">
  <a href="#почему-vphp">Почему VPHP</a> ·
  <a href="#сравнение-с-аналогами">Сравнение</a> ·
  <a href="#бенчмарки">Бенчмарки</a> ·
  <a href="#быстрый-старт">Быстрый старт</a> ·
  <a href="#примеры-кода">Примеры</a> ·
  <a href="#ide-и-lsp">IDE &amp; LSP</a> ·
  <a href="#cli-команды">CLI</a> ·
  <a href="#установка-и-сборка">Сборка</a>
</p>

---

## Почему VPHP?

Классический PHP требует PHP-FPM, Nginx, десятки расширений (`pdo_pgsql`, `phpredis`, `swoole`, `zlib`) и тяжёлый Docker-образ. **VPHP** компилирует ваш PHP 8.x проект напрямую в **один автономный нативный бинарник (`.exe` / Linux ELF)** со встроенным продакшн-рантаймом:

```text
  PHP 8.x (PSR-4, Enums, Closures)
            │
            ▼
  ┌──────────────────────────┐
  │  vphpc (Rust Frontend)   │  Lexer → Parser → Static Type & OOP Checker (~36 ms)
  └─────────┬────────────────┘
            │  Tree-Shaking Runtime + Multi-TU FNV-1a Cache
            ▼
  ┌──────────────────────────┐
  │  Parallel C++20 (-O3)    │  g++ компилирует только изменённые модули
  └─────────┬────────────────┘
            │
            ▼
  🚀 Single Native Binary (HTTP + WS + Gzip + SSE + Prometheus + DB/Redis/Kafka/SMTP)
```

### Ключевые преимущества
- **Одиночный бинарник без PHP-FPM (линкуется только с системным OpenSSL):** не нужны `php-fpm`, `libpq`, `hiredis`, `libsqlite3`, `curl` или `zlib`. Tree-shaking автоматически включает в бинарник только те модули рантайма, которые реально вызывает ваш код.
- **Компилируемый диалект PHP 8.1–8.4 (KPHP-подход):** `declare(strict_types=1)`, `namespace`/`use` с автозагрузкой **PSR-4** из `composer.json`, чистые и backed **`enum`**, `match`, constructor property promotion + `readonly` + `private`/`protected`, замыкания `function(...) use (...)`, `try/catch/finally`, null-safe `?->`, nullable `?T` и union-типы `T1|T2|null`.
- **Production-сервер из коробки:** многопоточный Keep-Alive HTTP/1.1, WebSocket, нативное **Gzip-сжатие** (RFC 1951/1952), **SSE/Chunked-стриминг**, встроенный **Prometheus `/metrics`**, 4 МБ thread-local Request Arena, PHP-стектрейсы, HTTP 500 guard и graceful shutdown (`SIGINT`/`SIGTERM`).
- **Нативные драйверы и безопасность (`v2.0.0`):** пул PostgreSQL (Extended Query v3), Redis RESP2/RESP3, встроенный SQL/PDO, **нативный HTTP/HTTPS-клиент без `curl`** со строгой проверкой TLS-сертификатов и hostname, Apache Kafka, Native TLS SMTP, **`scrypt` (16 MiB)** с уникальной солью по умолчанию + **опциональный настоящий `Argon2id` (`--argon2`)**, JWT/AEAD.
- **Полный Developer Experience (DX) в одном бинарнике:** `vphpc init --template`, `vphpc check`, `vphpc test`, `vphpc fmt`, `vphpc watch`, `vphpc lsp`, `vphpc add composer:vendor/pkg` + готовое расширение для VS Code / Antigravity без `npm install`.

---

## Сравнение с аналогами

| Критерий | VPHP `v2.0.0` | PHP-FPM 8.x | FrankenPHP | KPHP (VK) | Go |
|---|:---:|:---:|:---:|:---:|:---:|
| Нативная компиляция в машинный код (AOT) | ✅ C++20 | ❌ Интерпретатор | ❌ Zend VM | ✅ C++ | ✅ |
| Одиночный бинарник с 0 внешними библиотеками | ✅ | ❌ | ⚠️ (встроенный PHP) | ❌ | ✅ |
| Работает на Windows x64 и Linux x64 | ✅ | ✅ | ⚠️ (Linux/macOS) | ❌ (только Linux) | ✅ |
| Встроенный HTTP + WS + Gzip + SSE + `/metrics` | ✅ | ❌ | ⚠️ (без WS) | ❌ | ⚠️ (библиотеки) |
| Встроенные PostgreSQL + Redis + SQL/PDO + SMTP | ✅ (zero-deps) | ⚠️ (extensions) | ⚠️ (extensions) | ⚠️ | ⚠️ (пакеты) |
| PHP 8.x (`enum`, `match`, `readonly`, PSR-4) | ✅ | ✅ | ✅ | ⚠️ | — |
| Встроенные `check`, `test`, `fmt`, `lsp` + VS Code | ✅ | ❌ | ❌ | ❌ | ✅ |

---

## Бенчмарки

Реальные замеры на [benchmarks/bench_vphp.php](./benchmarks/bench_vphp.php) (`vphpc build --prod`, `-O3`, Windows x64):

| Сценарий | Время | Пропускная способность / Эффект |
|---|---|---|
| **JSON `json_encode` × 10 000 объектов** (638 КБ) | **7 мс** | **~1.4 млн объектов/сек** |
| **Встроенный SQL/PDO** (500 `INSERT` + `ORDER BY DESC LIMIT 1`) | **2 мс** | **250 000 ops/sec** (in-memory) |
| **Нативный zero-dep Gzip × 20** (83.9 КБ → 4.5 КБ JSON) | **5 мс** | **~335 МБ/с**, сжатие **в 18.5×** (−95% трафика) |
| **CPU `fib(36)`** (29.8 млн рекурсивных вызовов + PHP stacktrace) | **1 009 мс** | Нативный C++20 код |
| **`vphpc check` на реальном проекте** (473 функции, 10 классов) | **36 мс** | Мгновенно, без запуска `g++` |
| **Инкрементальная Multi-TU пересборка** (62 модуля из кэша) | **0.54 с** | FNV-1a хэш-кэш по модулям |

---

## Быстрый старт

### 1. Скачать готовый релиз
Загрузите готовый бинарник или стартовый архив со страницы релизов:
**https://github.com/KnopMops/vondic-new/releases/tag/vphpc**

### 2. Создать проект из шаблона
```bash
vphpc init my-api  --template api    # REST API + Gzip + SSE (/events) + Prometheus (/metrics)
vphpc init my-crud --template crud   # Автономный CRUD API со встроенной SQLite/PDO БД
vphpc init my-ws   --template ws     # Realtime HTTP + WebSocket сервер
vphpc init my-cli  --template cli    # Минимальная нативная CLI-утилита (без HTTP)
```

### 3. Проверить, протестировать и собрать
```bash
cd my-api
vphpc check              # Проверка синтаксиса и типов за миллисекунды
vphpc build --prod       # Сборка одиночного нативного бинарника (-O3 + strip)
./build/app-server       # Запуск!
```

---

## Примеры кода

### REST API + Gzip + SSE + Prometheus `/metrics`
```php
<?php
declare(strict_types=1);

enum Role: string {
    case Admin = "admin";
    case Member = "member";
}

function handle(string $method, string $path, string $body): string {
    $clean = path_clean($path);

    if ($method === "GET" && $clean === "/health") {
        return json_encode(["status" => "ok", "role" => Role::Admin->value]);
    }

    if ($method === "GET" && $clean === "/events") {
        $stream = sse_event("token", json_encode(["delta" => "Hello"]), "1")
                . sse_event("token", json_encode(["delta" => " VPHP!"]), "2");
        return sse_response($stream);
    }

    metrics_inc("api_requests_total");
    return http_response(200, "application/json; charset=utf-8", json_encode([
        "engine" => "VPHP v1.6.0",
        "path" => $clean,
    ]));
}

env_load(".env");
http_set_gzip(true);          // Автосжатие JSON/текста >= 1 КБ
http_enable_metrics(true);    // Включает GET /metrics для Prometheus
vphp_http_serve(8080, "handle");
```

### Встроенный SQL/PDO + Redis + Async Futures
```php
<?php
declare(strict_types=1);

// 1. Встроенный SQL без установки SQLite/Postgres (или "pgsql:host=...;dbname=...")
$db = pdo_connect("sqlite:app.vdb");
pdo_exec($db, "CREATE TABLE IF NOT EXISTS users (id INT, name TEXT, score INT)");
pdo_exec($db, "INSERT INTO users (id, name, score) VALUES (?, ?, ?)", ["1", "Alice", "150"]);
$top = pdo_query_one($db, "SELECT name, score FROM users ORDER BY score DESC LIMIT 1");
pdo_close($db);

// 2. Нативный Redis RESP2/RESP3 клиент (0 внешних библиотек)
if (redis_connect("127.0.0.1", 6379)) {
    redis_set("top_user", $top["name"], 60);
    echo "Cached: " . redis_get("top_user") . "\n";
    redis_close();
}

// 3. Параллельные HTTP-запросы через Futures
$f1 = http_request_async("GET", "https://api.example.com/a");
$f2 = http_request_async("GET", "https://api.example.com/b");
$results = wait_all([$f1, $f2]);
```

---

## IDE и LSP

VPHP поставляется со **встроенным Language Server (`vphpc lsp`)** и готовым расширением для **VS Code / Antigravity** в папке [editors/vscode-vphp](./editors/vscode-vphp) (**без `npm install`**):

- **Живые диагностики** — ошибки лексера, парсера и typecheck подсвечиваются при наборе за ~2 мс.
- **Автодополнение (180+ элементов)** — все встроенные функции рантайма (`pdo_*`, `redis_*`, `http_request*`, `gzip_*`, `sse_*`, `metrics_*`, `pg_*`, `ws_*`, `jwt_*`, `argon2_*`), ключевые слова PHP 8.x и символы документа.
- **Hover-документация, Go-to-Definition (`F12`), Outline (`Ctrl+Shift+O`), форматирование (`Shift+Alt+F`)** и подсветка `vphp.cfg`.

**Установка расширения:** скопируйте [editors/vscode-vphp](./editors/vscode-vphp) в `%USERPROFILE%\.vscode\extensions\vscode-vphp` (Windows) или `~/.vscode/extensions/vscode-vphp` (Linux/macOS) и перезагрузите редактор.

---

## CLI-команды

| Команда | Описание |
|---|---|
| `vphpc init [dir] [--template api\|crud\|ws\|cli]` | Создать готовый стартовый проект |
| `vphpc check [file.php]` | Мгновенная проверка синтаксиса, типов и ООП (без `g++`) |
| `vphpc test [file.php\|dir]` | Нативный запуск всех юнит-тестов `test_*()` |
| `vphpc fmt <file.php>` | Автоформатирование PHP-файла |
| `vphpc lsp` | Запуск встроенного Language Server (JSON-RPC 2.0 stdio) |
| `vphpc update [--force]` | Автообновление `vphpc` до последнего релиза с GitHub (с проверкой SHA-256) |
| `vphpc add <pkg\|github:user/repo\|composer:vendor/pkg>` | Установить пакет из реестра, GitHub или Packagist (`composer:`) с AOT-проверкой |
| `vphpc remove <pkg>` | Удалить пакет из проекта |
| `vphpc install` | Установить все зависимости из `[dependencies]` в `vphp.cfg` |
| `vphpc search [query]` | Поиск пакетов в официальном реестре `registry.json` |
| `vphpc pkg list` | Показать список установленных зависимостей |
| `vphpc build [file.php] [--prod] [--target linux\|windows] [--no-cache]` | Инкрементальная Multi-TU сборка нативного бинарника |
| `vphpc watch [file.php]` | Горячая пересборка при изменении `.php` / `vphp.cfg` / `.env` |
| `vphpc run [file.php]` | Сборка и немедленный запуск |
| `vphpc emit [file.php] [-o out.cpp]` | Генерация standalone C++20 исходника |

---

## Установка и сборка

### Сборка из исходников
Требуется **Rust (`cargo`)** и компилятор **C++20** (`g++` / MinGW-w64 на Windows; `g++` + `libssl-dev` на Linux):

```bash
cargo build --release
```

Готовый компилятор: `target/release/vphpc` (`target\release\vphpc.exe` на Windows).

### Сборка релизных архивов для GitHub Releases
- **Windows x64:** `./package-release.ps1` → создаёт `dist/vphp-v1.6.1-windows-x64.zip`, `dist/vphp-framework-v2.0.0.zip`, `dist/vphpc-v1.6.1-windows-x64.exe`, `dist/vscode-vphp-v1.6.1.zip`
- **Linux x64:** `./package-release.sh` → создаёт `dist/vphp-v1.6.1-linux-x64.tar.gz`, `dist/vphpc-v1.6.1-linux-x64`

---

## VPHP Framework v2.0 (Laravel / Symfony Style)

Вместе с компилятором поставляется [VPHP Framework v2.0](./framework/README.md) (устанавливается командой `vphpc add vphp/framework` или из архива `vphp-framework-v2.0.0.zip`):
- **Параметризованный роутер:** `route_get($req, "/api/users/{id}")`, `route_post/put/patch/delete`, `route_param()`.
- **Fluent-валидатор:** `validator_make($req->json())` (`required`, `email`, `url`, `minLen`, `maxLen`, `intRange`, `inList`, `regex`, `errorResponse()` → HTTP 422).
- **Пагинация, Middleware, DI и Event Bus:** `paginate_from_request()`, `mw_rate_limit_response()`, `container_set/get()`, `event_emit/last()`, `res_ok/created/not_found/unprocessable/sse/stream()`.

---

## Как создать свою библиотеку (пакет) для VPHP

1. Создайте репозиторий на GitHub с точкой входа `index.php` (или `vphp.php`) в корне.
2. Проверьте библиотеку через `vphpc check index.php` и `vphpc test`.
3. Устанавливайте в любом проекте напрямую с GitHub:
   ```bash
   vphpc add github:username/my-lib
   ```
4. Подключайте в PHP одной строкой:
   ```php
   require_once "@username/my-lib";
   ```
5. Чтобы пакет появился в `vphpc search`, добавьте его в [registry.json](./registry.json) через Pull Request.

---

## История версий

- **`v1.8.0`** — Прямая установка **Composer/Packagist-пакетов** (`vphpc add composer:vendor/pkg`) без PHP и Composer, автоподключение `composer.json` (`autoload.psr-4` и `autoload.files`) и встроенный **AOT Compatibility Audit**.
- **`v1.7.0`** — Автопроверка обновлений при `build` + самообновление `vphpc update` (с SHA-256) + встроенный пакетный менеджер (`vphpc add/remove/install/search/pkg`, `vphp.cfg [dependencies]`, `vphp.lock`, импорты `require_once "@vendor/pkg"`, официальный `registry.json` и пакеты `vphp/framework`, `vphp/mailer`, `vphp/bot-sdk`).
- **`v1.6.1`** — Precompiled Header (`vphp_common.hpp.gch`) для ускорения холодных Multi-TU сборок (−25%) + **VPHP Framework v2.0** (Laravel/Symfony-стиль).
- **`v1.6.0`** — Нативный LSP-сервер (`vphpc lsp`), готовое расширение VS Code / Antigravity (`editors/vscode-vphp`), подсветка `vphp.cfg`.
- **`v1.5.0`** — Нативное zero-dep HTTP Gzip-сжатие, SSE и Chunked-стриминг, Prometheus `/metrics`, `http_response()`, шаблоны `vphpc init --template`, бенчмарки и логотип.
- **`v1.4.0`** — Zero-dep Redis RESP2/RESP3 клиент, встроенный локальный SQL-движок + единый PDO API (`sqlite:` / `pgsql:`), универсальный `http_request()`/`http_request_async()`, стандартный файловый I/O.
- **`v1.3.0`** — Совместимость с PHP 8.1–8.4 (`enum`, `namespace`/`use` + PSR-4, `readonly`, замыкания `use (...)`, `try/catch/finally`, `?->`, union/nullable типы), `vphpc check`, `vphpc test`, `vphpc fmt`.
- **`v1.2.0`** — Архитектура по мотивам KPHP: статический `typecheck.rs`, параллельный Multi-TU кэш, 4 МБ Request Memory Arena, Futures (`fork`/`wait`/`wait_all`), рекурсивный `mixed`, PHP stacktrace, graceful shutdown.

---

## Документация и лицензия

- **Подробное руководство:** [SETUP_GUIDE.md](./SETUP_GUIDE.md)
- **Релизы:** https://github.com/KnopMops/vondic-new/releases/tag/vphpc
- **Лицензия:** [LICENSE](./LICENSE) (Часть B — компилятор VPHP полностью бесплатен и свободен для личного и коммерческого использования)
