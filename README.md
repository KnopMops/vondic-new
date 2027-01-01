<h1 align="center">Vondic</h1>

<p align="center">
  <strong>Быстрый защищённый мессенджер с нативным PHP → C++20 бэкендом, каналами, HD-звонками WebRTC, E2EE и собственным компилятором VPHP.</strong>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/backend-VPHP%20v2.6.0%20(C%2B%2B20)-6366f1?style=for-the-badge" alt="VPHP v2.6.0" />
  <img src="https://img.shields.io/badge/framework-VPHP%20v2.6-ec4899?style=for-the-badge" alt="VPHP Framework v2.6" />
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

## Компилятор VPHP `v2.6.0` (`vphpc`) и VPHP Framework `v2.6`

Бэкенд Vondic написан на PHP 8.x с использованием **VPHP Framework v2.6** и компилируется в единый нативный C++20 бинарник собственным компилятором **VPHP `v2.6.0`** (репозиторий [`vphp-compilator`](https://github.com/KnopMops/vphp-compilator), базовые пакеты [`vphp-base-packages`](https://github.com/KnopMops/vphp-base-packages), Precompiled Header `vphp_common.hpp.gch`, ASan/UBSan + TSan + `libFuzzer` + `wrk` CI).

- **Скачать готовый компилятор и расширение VS Code:** [GitHub Releases (`v2.6.0`)](https://github.com/KnopMops/vphp-compilator/releases/tag/v2.6.0)
- **Документация, CI-бейдж и Docker-стенд сравнения VPHP vs FrankenPHP vs Go:** [`vphp-compilator` → README.md](https://github.com/KnopMops/vphp-compilator/blob/main/README.md)
- **Гайд по установке и Public API:** [docs/VPHP_SETUP_GUIDE.md](docs/VPHP_SETUP_GUIDE.md)

### Что даёт VPHP `v2.6.0` проекту Vondic:
- **Одиночный бинарник без PHP-FPM:** AST tree-shaking включает только реально используемые модули рантайма (66 модулей, 516 функций бэкенда).
- **Event-Driven HTTP (`epoll`+`eventfd` на Linux / `WSAPoll`+UDP wakeup на Windows):** idle Keep-Alive соединения паркуются вне потоков; SSL-терминация и автопродление сертификатов в продакшене выполняются через **Edge Nginx + Certbot**, в самом бинарнике работают нативный **Gzip**, **SSE/Chunked-стриминг**, **Prometheus `/metrics`** и live-телеметрия пулов в `/health`.
- **Масштабируемые драйверы БД и кэша:** **PostgreSQL Wire v3** с пулом **16 слотов** (`PG_POOL_SIZE`, через PgBouncer / SCRAM-SHA-256 + опциональный TLS `SSLRequest`), **Redis 7** с пулом **16 слотов** (`REDIS_POOL_SIZE`), поддержкой Redis 6+ ACL (`REDIS_USER`) и **однопроходным pipelining** (`redis_incr_expire` для DoS/DDoS rate-limiting в 1 RTT вместо 2), lock-free WebSocket + `MSG_NOSIGNAL`, Kafka, Native TLS SMTP.
- **Усиленная криптография, DX и верификация:** настоящий **`Argon2id` (`--argon2`, 19 MiB)**, **AES-256-GCM (`vp2:`)**, строгий JWT `exp` + проверка активных сессий в PostgreSQL + Redis blacklist, встроенные `vphpc doctor` / `vphpc bench` / `vphpc migrate`, проверено **ASan/UBSan + TSan + `libFuzzer` (505k+ прогонов)** в CI.

### Честные замеры Vondic + VPHP `v2.6.0`

| Метрика | Результат | Примечание |
|---|---|---|
| **`vphpc check backend/index.php`** (12 классов, 516 функций) | **39.8 мс** | Полный статический анализ без `g++` |
| **`vphpc doctor --offline`** (аудит `.env` + `vphp.cfg`) | **0 ошибок / 0 предупреждений** | Проверка `JWT_SECRET`, PG/Redis пулов и тулчейна |
| **HTTP `epoll` Keep-Alive (Linux CI, `wrk -t4 -c128`)** | **82 730 – 146 078 req/s** | `0.70–1.27 мс` avg, 0 ошибок сокетов |
| **HTTP `epoll` Keep-Alive (Linux CI, `vphpc bench -c16`)** | **104 808 req/s** | `0.151 мс` avg, P99 `0.404 мс`, 0 ошибок |
| **HTTP `WSAPoll` Keep-Alive (Windows локально, `vphpc bench`)** | **40 656 req/s** | `0.389 мс` avg, P99 `1.038 мс` (×150 быстрее v2.5.0) |
| **Fuzzing + Санитайзеры CI (`libFuzzer` + ASan + TSan)** | **505 780 прогонов** | 0 крашей, 0 UB, 0 утечек памяти, 0 data races |

---

## Локальный запуск

### 1. Скачайте компилятор `vphpc` (`v2.6.0`)
Бинарники не хранятся в git-репозитории — скачайте свежий релиз со страницы [GitHub Releases (`vphp-compilator` v2.6.0)](https://github.com/KnopMops/vphp-compilator/releases/tag/v2.6.0):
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

# Диагностика окружения, проверка и продакшн-сборка бэкенда через VPHP v2.6.0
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
└── LICENSE                     # Раздельная лицензия (Vondic / VPHP)
```

---

## Лицензия / License

Проект использует раздельную лицензию ([LICENSE](LICENSE)):

### 1. Мессенджер Vondic — **Только просмотр исходного кода (All Rights Reserved)**
- Исходный код мессенджера Vondic открыт **исключительно для просмотра и личного ознакомления**.
- **Запрещено** продавать, перепродавать, сублицензировать, хостить в публичный доступ или распространять исходный код / бинарники проекта Vondic третьим лицам без письменного согласия правообладателя.

### 2. Компилятор VPHP (`vphpc`) — **Свободное использование для всех**
- Компилятор **VPHP (`vphpc`)**, его автогенерируемый рантайм, LSP-сервер и расширение VS Code **разрешено бесплатно использовать всем** для личных и коммерческих проектов.
- Запрещено продавать сам компилятор `vphpc` как отдельный продукт или выдавать его за свою разработку.

Полный текст условий: [LICENSE](LICENSE).
