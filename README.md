# VPHP Compiler (`vphpc` v1.2.0)

Нативный компилятор PHP -> C++20 -> одиночный исполняемый бинарник (Windows x64 / Linux x64) с автогенерируемым встроенным рантаймом (HTTP + WebSocket + PostgreSQL + Apache Kafka + Native TLS SMTP + Argon2/JWT/AEAD) и нулевыми внешними зависимостями.

### Новое в v1.2.0 (по мотивам KPHP)
- **Pre-C++ статический type/semantic checker** (`src/typecheck.rs`) — проверка деклараций, иерархии классов, трейтов, интерфейсов, арности вызовов и циклов до запуска `g++`
- **Параллельная инкрементальная Multi-TU сборка** с FNV-1a кэшем (`--no-cache` для принудительной полной пересборки)
- **Thread-local Request Memory Arena** (4 МБ slab + O(1) reset на каждый HTTP-запрос)
- **Асинхронные Futures**: `fork()`, `wait()`, `wait_all()`, `http_get_async()`, `http_post_json_async()`
- **Рекурсивный `mixed` (`vphp::Value`)** + `json_parse()` / `json_stringify()`, битовые операторы (`& | ^ ~ << >>`), `0x`/`0b` литералы и крипто/байтовые хелперы (`ord`, `chr`, `bin2hex`, `hex2bin`, `base64*`, `sha1_hex`, `hmac_sha1_hex`)
- **PHP стектрейсы** (`php_backtrace()`), HTTP 500 guard на необработанные исключения и graceful shutdown (`SIGINT`/`SIGTERM`)

- **Релизы (готовые бинарники):** https://github.com/KnopMops/vondic-new/releases/tag/vphpc
- **Руководство по установке и запуску:** [SETUP_GUIDE.md](./SETUP_GUIDE.md)
- **Лицензия:** [LICENSE](./LICENSE) (Часть B — компилятор VPHP бесплатен и свободен для использования в личных и коммерческих проектах)

## Быстрая сборка из исходников

Требуется Rust (`cargo`) и компилятор C++20 (`g++` / MinGW-w64 на Windows, `g++` + `libssl-dev` на Linux):

```bash
cargo build --release
```

Собранный компилятор появится в `target/release/vphpc` (`target\release\vphpc.exe` на Windows).

## Основные команды `vphpc`

- `vphpc build` — сборка проекта по `vphp.cfg` (автоматически монтирует `.env` и генерирует `.vphp_stubs.php` для IDE)
- `vphpc build --prod --target linux -o build/server` — продакшн-сборка под Linux
- `vphpc watch` — горячая пересборка и перезапуск при сохранении `.php` файлов
- `vphpc run` — быстрая сборка и запуск

## Сборка релизного архива

- Windows: `./package-release.ps1`
- Linux: `./package-release.sh`