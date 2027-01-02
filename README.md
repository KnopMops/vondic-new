<h1 align="center">Vondic</h1>

<p align="center">
  <strong>Быстрый защищённый мессенджер с нативным PHP → C++20 бэкендом, каналами, HD-звонками WebRTC, E2EE и собственным компилятором VPHP.</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/backend-VPHP%20v1.0.4--alpha%20(C%2B%2B20)-6366f1?style=for-the-badge" alt="VPHP v1.0.4-alpha" />
  <img src="https://img.shields.io/badge/framework-VPHP%20Framework-ec4899?style=for-the-badge" alt="VPHP Framework" />
  <img src="https://img.shields.io/badge/frontend-React%2019%20%2B%20TypeScript-0ea5e9?style=for-the-badge" alt="React 19" />
  <img src="https://img.shields.io/badge/desktop-Tauri%20%2B%20PWA-8b5cf6?style=for-the-badge" alt="Tauri Desktop + PWA" />
  <img src="https://img.shields.io/badge/database-PostgreSQL%2016-336791?style=for-the-badge" alt="PostgreSQL 16" />
  <img src="https://img.shields.io/badge/calls-WebRTC%20%2B%20LiveKit%20SFU-10b981?style=for-the-badge" alt="WebRTC + LiveKit" />
</p>

---

## Возможности Vondic

- **Мессенджер и чаты:**
  - Личные и групповые чаты, «Избранное» с напоминаниями, **Архив чатов** (над «Избранным», перенос через ПКМ или меню `⋯`), **закреплённые чаты (до 5)**, **Mute (1ч / 8ч / ∞)**, «Пометить непрочитанным», пользовательские папки, черновики в облаке, отложенная отправка, Date Jump календарь, быстрый поиск `Ctrl+K`, оффлайн-очередь (IndexedDB Outbox).
  - Вкладки вложений **«Медиа / Файлы / Ссылки / Голосовые»**, **QR-коды** профилей и каналов, публичные страницы **`/@username`**, кнопка **«Пожаловаться»** в модерацию, статус-страница **`/status`** и правовой раздел **`/documents`**.
  - Ответы, пересылка, редактирование, множественные закреплённые сообщения (у себя или у всех), уникальные реакции, индикаторы набора/записи, статусы прочтения (`✓` / `✓✓`), счётчики непрочитанных и экспорт истории (JSON/HTML).
- **Медиа и истории:**
  - Сжатые WebP-изображения с ручной обрезкой перед отправкой, фотоальбомы, сжатые WebM-видео, голосовые сообщения, видеокружочки, документы, кеш OG-превью ссылок, 24-часовые истории.
  - Все `/media/*` защищены строгой проверкой заголовков JWT + Site Gate (без утечек токенов в URL).
- **Каналы и голосовые комнаты:**
  - Каналы с постами, комментариями, просмотрами, реакциями, опросами/викторинами, live-уведомлениями через WebSocket и архивированием.
  - Живые голосовые комнаты / аудиостримы.
- **Звонки HD (WebRTC + LiveKit SFU):**
  - Opus 48 kHz с шумоподавлением, веб-камера, демонстрация экрана 1080p60, приглашение участников напрямую в чат, автоматическая отправка записи звонка в «Избранное» организатора, VAD-индикатор голоса и Push-to-Talk.
- **Безопасность, приватность и администрирование:**
  - Секретные чаты **E2EE** (ECDH P-256 + AES-256-GCM + таймер самоуничтожения) и облачное шифрование **VProto AEAD**.
  - **Обязательная 2FA по email и облачный пароль** на шаге `/setup` с защитой от обхода, Argon2id-хэширование паролей, TOTP / Passkeys, управление активными сессиями, приватность, чёрный список, антиспам-капча.
  - Переключатель режима администратора / поддержки, единый механизм блокировки пользователей, ботов, групп и каналов в статус **«Удалённый аккаунт»**.
  - Site-Only HMAC API Gate, строгий CSP, XSS/SQLi-защита (PostgreSQL Extended Query `$1, $2`).
- **Экосистема разработчиков и клиенты:**
  - **Public API v1** (`/public/v1/*`) по `X-API-Key`, **OAuth 2.0** приложения, **Bot Platform (`@BotFather`)** с Mini Apps, Python Bot SDK (`aiogram`-стиль) и PHP Bot SDK.
  - Web-версия, **PWA** с Web Push (строго для авторизованных сессий), **Desktop-приложение (Tauri)**, глобальная кастомизация внешнего вида и экономия трафика (компактный транспорт + нативное Gzip-сжатие).

---

## Компилятор VPHP `v1.0.4-alpha` (`vphpc`)

Бэкенд Vondic написан на строгом диалекте PHP 8.x и компилируется в единый нативный C++20 бинарник собственным открытым компилятором **VPHP `v1.0.4-alpha`** (MIT License, репозиторий [`vphp-compilator`](https://github.com/KnopMops/vphp-compilator), базовые пакеты [`vphp-base-packages`](https://github.com/KnopMops/vphp-base-packages), [ROADMAP.md](https://github.com/KnopMops/vphp-compilator/blob/main/ROADMAP.md), ASan/UBSan + TSan + `libFuzzer` + `wrk` CI).

- **Скачать сборку компилятора (`v1.0.4-alpha`):** [GitHub Releases](https://github.com/KnopMops/vphp-compilator/releases)
- **Документация, честные ограничения Alpha и Docker-стенд:** [`vphp-compilator` → README.md](https://github.com/KnopMops/vphp-compilator/blob/main/README.md)
- **Гайд по установке и Public API:** [docs/VPHP_SETUP_GUIDE.md](docs/VPHP_SETUP_GUIDE.md)

### Что даёт VPHP `v1.0.4-alpha` проекту Vondic:
- **Одиночный бинарник без PHP-FPM:** AST tree-shaking включает только реально используемые модули рантайма (66 модулей, 516 функций бэкенда), вложенные типизированные `O(1)` массивы, настоящая `std::pmr` Request Arena (256 КБ/поток).
- **Event-Driven HTTP (`epoll`+`eventfd` на Linux / `WSAPoll`+UDP wakeup на Windows):** idle Keep-Alive соединения паркуются вне потоков; SSL-терминация и автопродление сертификатов в продакшене выполняются через **Edge Nginx + Certbot**, в самом бинарнике работают нативный **Gzip**, **SSE/Chunked-стриминг**, **Prometheus `/metrics`** и live-телеметрия пулов в `/health`.
- **Масштабируемые драйверы БД и кэша:** **PostgreSQL Wire v3** с пулом **16 слотов** (`PG_POOL_SIZE`, через PgBouncer / SCRAM-SHA-256 + RAII `ROLLBACK` незавершённых транзакций), **Redis 7** с пулом **16 слотов** (`REDIS_POOL_SIZE`), поддержкой Redis 6+ ACL (`REDIS_USER`) и **однопроходным pipelining** (`redis_incr_expire` для DoS/DDoS rate-limiting в 1 RTT вместо 2), lock-free WebSocket с JWT-аутентификацией и лимитами, Kafka, Native TLS SMTP.
- **Безопасность (`v1.0.4-alpha` Security Hardening):** защита от **HTTP/1.1 Request Smuggling & CRLF Response Splitting**, **HTTP/2 Header Injection / Rapid Reset / CONTINUATION flood**, **SMTP dot-stuffing (RFC 5321)**, строгий JSON-разбор **JWT (`alg == HS256`, обязательный `exp`, `nbf`, `iat`, Redis + LRU blacklist)**, **SSRF single-DNS pinning** (0 вызовов `curl`), **`Argon2id` (`--argon2`)**, кроссплатформенный **AES-256-GCM (`vp2:` — OpenSSL + Win32 CNG)**, fail-closed **`crypto_random_bytes()`**, проверено **ASan/UBSan + TSan + `libFuzzer`** в CI.

### Прямой тест в Docker (`vphpc bench -t 4 -c 64 -d 10`, PostgreSQL 16, 0 ошибок)

| Стек | `GET /health` (RPS / P99) | `GET /json` (RPS / P99) | `GET /db` PG16 (RPS / P99) | RAM (`docker stats`) |
|---|---:|---:|---:|---:|
| **🚀 VPHP (C++20 AOT)** | **36 291** / `4.58 мс` | **35 908** / `4.72 мс` | **🥇 22 613** / **`5.59 мс`** | **🥇 `7.49 MiB`** |
| **Go 1.23 (`net/http`)** | **🥇 41 173** / `4.14 мс` | **🥇 37 562** / `4.60 мс` | 15 510 / `12.06 мс` | `12.78 MiB` |
| **FrankenPHP (Worker)** | 22 669 / `6.77 мс` | 22 392 / `6.85 мс` | 21 313 / `7.29 мс` | `53.78 MiB` |
| **PHP-FPM 8.3 + Nginx** | 13 482 / `12.03 мс` | 13 205 / `13.14 мс` | 7 655 / `16.63 мс` | `37.36 MiB` |

### Локальные замеры Vondic + VPHP `v1.0.4-alpha`

| Метрика | Результат | Примечание |
|---|---|---|
| **`vphpc check backend/index.php`** (12 классов, 516 функций) | **~40 мс** | Полный статический анализ без `g++` |
| **`vphpc doctor --offline`** (аудит `.env` + `vphp.cfg`) | **0 ошибок / 0 предупреждений** | Проверка `JWT_SECRET`, PG/Redis пулов и тулчейна |
| **HTTP `epoll` Keep-Alive (Linux CI, `wrk -t4 -c128`)** | **82 730 – 146 078 req/s** | `0.70–1.27 мс` avg, 0 ошибок сокетов |
| **HTTP `WSAPoll` Keep-Alive (Windows локально, `vphpc bench`)** | **40 656 req/s** | `0.389 мс` avg, P99 `1.038 мс` (×150 быстрее v2.5.0) |
| **Fuzzing + Санитайзеры CI (`libFuzzer` + ASan + TSan)** | **505 780+ прогонов** | 0 крашей, 0 UB, 0 утечек памяти, 0 data races |

---

## Локальный запуск

### 1. Скачайте компилятор `vphpc` (`v1.0.4-alpha`)
Бинарники не хранятся в git-репозитории — скачайте сборку со страницы [GitHub Releases (`vphp-compilator`)](https://github.com/KnopMops/vphp-compilator/releases):
- **Windows:** положите `vphpc.exe` в корень проекта (или добавьте в `PATH`).
- **Linux:** положите `vphpc` в `/usr/local/bin/vphpc` (`chmod +x`).

### 2. Подготовьте `.env`, PostgreSQL и Redis
```bash
cp .env.example .env
# Заполните PG_*, PG_POOL_SIZE=16, PG_SSLMODE=disable (за PgBouncer) или prefer/require,
# REDIS_*, REDIS_POOL_SIZE=16, JWT_SECRET, VPROTO_MASTER_KEY, SMTP_*, ALLOWED_ORIGINS
# VPHP_WORKERS=64, VPHP_KEEPALIVE_TIMEOUT_MS=15000, VPHP_HTTP_GZIP=true, VPHP_METRICS=true
# SSL-сертификаты выпускает и продлевает Edge Nginx + Certbot (встроенный ACME отключён)
```

```bash
docker run -d --name vondic-pg \
  -e POSTGRES_USER=postgres \
  -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=vondic \
  -e POSTGRES_HOST_AUTH_METHOD=password \
  -p 5432:5432 \
  -v vondic_pgdata:/var/lib/postgresql/data \
  --restart unless-stopped \
  postgres:16-alpine
```

### 3. Сборка и запуск
```powershell
# Сборка фронтенда
cd frontend; npm install; npm run build; cd ..

# Диагностика окружения, проверка и продакшн-сборка бэкенда через VPHP v1.0.4-alpha
.\vphpc.exe doctor --offline
.\vphpc.exe check
.\vphpc.exe build --prod

# Запуск сервера
.\build\vondic-server.exe
```
Сервер отдаёт интерфейс (`/web`), API и `/health` (с live-телеметрией пулов `pg_pool` / `redis_pool`) на **`http://127.0.0.1:8080`**, WebSocket на **`ws://127.0.0.1:8081`** (в продакшене проксируется через Edge Nginx + Certbot).

---

## Архитектура проекта

```text
├── backend/
│   ├── index.php               # Точка входа (strict_types, Gzip, Prometheus, PG, WS, HTTP)
│   ├── router.php              # Корневой роутер всех модулей + компактный gRPC-Web транспорт
│   ├── database/migrations.php # Версионированные миграции PostgreSQL
│   ├── lib/vphp_framework/     # Фреймворк (Request, Response, Router, Orm, Auth, Jwt, Pg)
│   ├── models/                 # Модели сущностей
│   └── modules/                # Модули NestJS-стиля (*.service.php, *.controller.php, *.routes.php)
│       ├── auth/  oauth/  users/  friends/  chats/  channels/  calls/
│       ├── keys/  bots/  search/  tracker/  public_api/  polls/
│       └── folders/  privacy/  stories/  push/  support/  stickers/
├── frontend/                   # React 19 + TypeScript + Tailwind CSS v4 + WebRTC + PWA
├── desktop/                    # Нативное десктопное приложение (Tauri)
├── sdk/
│   ├── python/vondic_bot/      # aiogram-style Python Bot SDK
│   └── php/vondic_bot.php      # Компилируемый VPHP Bot SDK
├── vphp.cfg                    # Конфигурация компилятора VPHP
└── LICENSE                     # PolyForm Noncommercial License 1.0.0 (Vondic) / MIT (VPHP)
```

---

## Лицензия / License

### 1. Мессенджер Vondic — **PolyForm Noncommercial License 1.0.0** (`PolyForm-Noncommercial-1.0.0`)
- Стандартная проверенная лицензия [PolyForm Noncommercial 1.0.0](https://polyformproject.org/licenses/noncommercial/1.0.0) ([LICENSE](LICENSE)).
- Разрешено **только личное и некоммерческое использование** (просмотр, изучение, тестирование, учебные/исследовательские цели).
- **Запрещено** коммерческое использование, продажа, перепродажа, монетизация и коммерческий хостинг/SaaS без письменного разрешения правообладателя.

### 2. Компилятор VPHP (`vphpc`) — **MIT License (Open Source)**
- Компилятор **VPHP (`vphpc`)**, его рантайм, базовые пакеты и расширение VS Code распространяются в отдельных репозиториях под стандартной открытой лицензией **MIT** ([`vphp-compilator/LICENSE`](https://github.com/KnopMops/vphp-compilator/blob/main/LICENSE)).

Полный текст условий: [LICENSE](LICENSE).
