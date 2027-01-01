#pragma once

#include "vphp_core.hpp"
#include "vphp_crypto_cache_pg.hpp"
#include "vphp_log.hpp"
#include "vphp_store_net.hpp"

namespace vphp {

using HttpHandler = std::function<std::string(const std::string&, const std::string&, const std::string&)>;

inline std::atomic<bool>& http_gzip_flag() { static std::atomic<bool> v{true}; return v; }
inline std::atomic<bool>& http_metrics_flag() { static std::atomic<bool> v{false}; return v; }

inline void http_set_gzip(bool enabled) { http_gzip_flag().store(enabled); }
inline void http_enable_metrics(bool enabled = true) { http_metrics_flag().store(enabled); }

inline std::string http_status_text(int code) {
    switch (code) {
        case 200: return "OK";
        case 201: return "Created";
        case 202: return "Accepted";
        case 204: return "No Content";
        case 301: return "Moved Permanently";
        case 302: return "Found";
        case 304: return "Not Modified";
        case 400: return "Bad Request";
        case 401: return "Unauthorized";
        case 403: return "Forbidden";
        case 404: return "Not Found";
        case 405: return "Method Not Allowed";
        case 409: return "Conflict";
        case 422: return "Unprocessable Entity";
        case 429: return "Too Many Requests";
        case 502: return "Bad Gateway";
        case 503: return "Service Unavailable";
        default: return (code >= 500) ? "Internal Server Error" : "OK";
    }
}

inline bool is_compressible_mime(const std::string& mime) {
    return str_starts_with(mime, "application/json") ||
           str_starts_with(mime, "text/") ||
           str_starts_with(mime, "application/javascript") ||
           str_starts_with(mime, "image/svg+xml");
}

inline bool rate_limit_allow(const std::string& ip, int max_per_min = 300) {
    static std::mutex mtx;
    static std::unordered_map<std::string, std::pair<int64_t, int>> counters;
    std::lock_guard<std::mutex> lock(mtx);
    int64_t now_min = steady_ms() / 60000;
    if (counters.size() > 8192) {
        for (auto it = counters.begin(); it != counters.end(); ) {
            if (it->second.first != now_min) it = counters.erase(it);
            else ++it;
        }
    }
    auto& entry = counters[ip];
    if (entry.first != now_min) {
        entry.first = now_min;
        entry.second = 1;
        return true;
    }
    entry.second++;
    return entry.second <= max_per_min;
}

// Site-Only Private API Gate (Signed HMAC Token + Origin/Referer Allowlist)
inline std::string site_gate_secret() {
    std::string s = env_get("JWT_SECRET");
    if (s.empty()) {
        static std::string ephemeral = []() {
            uint8_t rnd[32];
            std::random_device rd;
            for (auto& b : rnd) b = static_cast<uint8_t>(rd());
            return crypto::base64url_encode(rnd, sizeof(rnd));
        }();
        s = ephemeral;
    }
    return s + "|vphp_site_gate_v1";
}

inline std::string media_sign_token(const std::string& fname) {
    return sha256_hex("media:" + site_gate_secret() + ":" + fname).substr(0, 24);
}

inline std::string site_gate_issue() {
    std::string ts = std::to_string(now_ms());
    auto sig = crypto::hmac_sha256(site_gate_secret(), ts);
    return "vgate_" + ts + "_" + crypto::base64url_encode(sig.data(), 16);
}

inline bool site_gate_verify(const std::string& token) {
    if (!str_starts_with(token, "vgate_")) return false;
    auto u2 = token.find('_', 6);
    if (u2 == std::string::npos) return false;
    std::string ts_str = token.substr(6, u2 - 6);
    std::string sig_b64 = token.substr(u2 + 1);
    int64_t ts = to_int(ts_str);
    int64_t age_ms = now_ms() - ts;
    if (ts <= 0 || age_ms < -300000 || age_ms > 43200000) return false;
    auto expected = crypto::hmac_sha256(site_gate_secret(), ts_str);
    return crypto::base64url_encode(expected.data(), 16) == sig_b64;
}

inline std::string origin_from_referer(const std::string& ref) {
    auto scheme = ref.find("://");
    if (scheme == std::string::npos) return "";
    auto slash = ref.find('/', scheme + 3);
    return slash == std::string::npos ? ref : ref.substr(0, slash);
}

inline bool is_trusted_proxy_ip(const std::string& ip) {
    if (strtolower(env_get("TRUST_PROXY")) == "true") return true;
    return ip == "127.0.0.1" || ip == "::1" ||
           str_starts_with(ip, "10.") ||
           str_starts_with(ip, "192.168.") ||
           str_starts_with(ip, "172.16.") || str_starts_with(ip, "172.17.") ||
           str_starts_with(ip, "172.18.") || str_starts_with(ip, "172.19.") ||
           str_starts_with(ip, "172.2") || str_starts_with(ip, "172.30.") ||
           str_starts_with(ip, "172.31.");
}

inline bool is_origin_allowed(const std::string& origin, const std::string& /*host_hdr*/) {
    if (origin.empty()) return false;
    std::string o = strtolower(trim(origin));
    std::string list = env_get("ALLOWED_ORIGINS");
    if (list.empty()) {
        list = "http://127.0.0.1:8080,http://localhost:8080,http://localhost:3000,http://127.0.0.1:3000";
    }
    Array parts = explode(",", list);
    for (const auto& [_, raw_item] : parts.entries) {
        std::string allowed = strtolower(trim(raw_item));
        while (!allowed.empty() && allowed.back() == '/') allowed.pop_back();
        if (!allowed.empty() && (allowed == "*" || o == allowed)) return true;
    }
    return false;
}

inline bool is_internal_protected_api(const std::string& clean_p) {
    if (clean_p == "/api/csrf") return false;
    return str_starts_with(clean_p, "/api/") || clean_p == "/api" || clean_p == "/graphql" || clean_p == "/oauth/authorize";
}

inline std::string extract_http_header(const std::string& raw_headers, const std::string& header_lower) {
    std::string low = strtolower(raw_headers);
    std::string needle = "\r\n" + header_lower + ":";
    auto pos = low.find(needle);
    if (pos == std::string::npos) return "";
    size_t val_start = pos + needle.size();
    auto nl = raw_headers.find("\r\n", val_start);
    if (nl == std::string::npos) nl = raw_headers.size();
    return trim(raw_headers.substr(val_start, nl - val_start));
}

inline std::string extract_cookie(const std::string& headers, const std::string& name) {
    std::string cookie_hdr = extract_http_header(headers, "cookie");
    if (cookie_hdr.empty()) return "";
    std::string prefix = name + "=";
    size_t pos = 0;
    while (pos < cookie_hdr.size()) {
        size_t semi = cookie_hdr.find(';', pos);
        std::string part = trim(semi == std::string::npos ? cookie_hdr.substr(pos) : cookie_hdr.substr(pos, semi - pos));
        if (str_starts_with(part, prefix)) return part.substr(prefix.size());
        if (semi == std::string::npos) break;
        pos = semi + 1;
    }
    return "";
}

inline std::string find_static_dir() {
    std::string custom = env_get("STATIC_DIR");
    if (!custom.empty() && std::filesystem::exists(custom + "/index.html")) return custom;
    if (std::filesystem::exists("frontend/dist/index.html")) return "frontend/dist";
    if (std::filesystem::exists("../frontend/dist/index.html")) return "../frontend/dist";
    return "";
}

inline std::string mime_for_path(const std::string& p) {
    auto dot = p.rfind('.');
    if (dot == std::string::npos) return "application/octet-stream";
    std::string e = strtolower(p.substr(dot + 1));
    if (e == "html" || e == "htm") return "text/html; charset=utf-8";
    if (e == "js" || e == "mjs") return "application/javascript; charset=utf-8";
    if (e == "css") return "text/css; charset=utf-8";
    if (e == "json" || e == "map") return "application/json; charset=utf-8";
    if (e == "svg") return "image/svg+xml";
    if (e == "png") return "image/png";
    if (e == "jpg" || e == "jpeg") return "image/jpeg";
    if (e == "webp") return "image/webp";
    if (e == "gif") return "image/gif";
    if (e == "ico") return "image/x-icon";
    if (e == "woff2") return "font/woff2";
    if (e == "woff") return "font/woff";
    if (e == "ttf") return "font/ttf";
    if (e == "mp4") return "video/mp4";
    if (e == "webm") return "video/webm";
    if (e == "ogg") return "audio/ogg";
    if (e == "mp3") return "audio/mpeg";
    if (e == "wav") return "audio/wav";
    if (e == "pdf") return "application/pdf";
    if (e == "zip") return "application/zip";
    if (e == "txt" || e == "md" || e == "csv") return "text/plain; charset=utf-8";
    return "application/octet-stream";
}

inline bool is_backend_api_path(const std::string& full_path, const std::string& clean_path) {
    (void)full_path;
    if (clean_path == "/health") return true;
    if (str_starts_with(clean_path, "/api/") || clean_path == "/api") return true;
    if (str_starts_with(clean_path, "/public/")) return true;
    if (str_starts_with(clean_path, "/bot/") || clean_path == "/graphql") return true;
    if (str_starts_with(clean_path, "/media/")) return true;
    if (str_starts_with(clean_path, "/oauth/")) {
        if (clean_path == "/oauth/authorize") return false;
        return true;
    }
    return false;
}

inline void send_all(
#ifdef _WIN32
    SOCKET fd,
#else
    int fd,
#endif
    const char* data,
    size_t len
) {
    size_t sent = 0;
    while (sent < len) {
        int chunk = send(fd, data + sent, static_cast<int>(std::min<size_t>(16384, len - sent)), 0);
        if (chunk <= 0) break;
        sent += static_cast<size_t>(chunk);
    }
}

class HttpThreadPool {
    std::vector<std::thread> workers;
    std::queue<std::function<void()>> tasks;
    std::mutex mtx;
    std::condition_variable cv;
    bool stopping = false;
    static constexpr size_t MAX_QUEUE = 2048;

public:
    explicit HttpThreadPool(size_t n_threads) {
        for (size_t i = 0; i < n_threads; ++i) {
            workers.emplace_back([this]() {
                while (true) {
                    std::function<void()> task;
                    {
                        std::unique_lock<std::mutex> lk(mtx);
                        cv.wait(lk, [this]() { return stopping || !tasks.empty(); });
                        if (stopping && tasks.empty()) return;
                        task = std::move(tasks.front());
                        tasks.pop();
                    }
                    task();
                }
            });
        }
    }

    bool submit(std::function<void()> fn) {
        {
            std::lock_guard<std::mutex> lk(mtx);
            if (tasks.size() >= MAX_QUEUE) return false;
            tasks.push(std::move(fn));
        }
        cv.notify_one();
        return true;
    }

    ~HttpThreadPool() {
        {
            std::lock_guard<std::mutex> lk(mtx);
            stopping = true;
        }
        cv.notify_all();
        for (auto& w : workers) {
            if (w.joinable()) w.join();
        }
    }
};

inline void http_serve(int64_t port, HttpHandler handler) {
#ifdef _WIN32
    WSADATA wsaData;
    WSAStartup(MAKEWORD(2, 2), &wsaData);
    SOCKET server_fd = socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
#else
    int server_fd = socket(AF_INET, SOCK_STREAM, 0);
#endif
    int opt = 1;
    setsockopt(server_fd, SOL_SOCKET, SO_REUSEADDR, reinterpret_cast<const char*>(&opt), sizeof(opt));

    sockaddr_in addr{};
    addr.sin_family = AF_INET;
    addr.sin_addr.s_addr = INADDR_ANY;
    addr.sin_port = htons(static_cast<uint16_t>(port));

    if (bind(server_fd, reinterpret_cast<sockaddr*>(&addr), sizeof(addr)) < 0) {
        log_error("Не удалось занять HTTP-порт " + std::to_string(port));
        return;
    }
    listen(server_fd, 256);
    std::string static_dir = find_static_dir();
    int64_t workers_cfg = env_int("VPHP_WORKERS");
    size_t n_workers = (workers_cfg >= 4 && workers_cfg <= 512) ? static_cast<size_t>(workers_cfg) : 64;
    HttpThreadPool worker_pool(n_workers);
    log_info("Нативный HTTP-сервер запущен на http://127.0.0.1:" + std::to_string(port) + " (ThreadPool=" + std::to_string(n_workers) + ", Keep-Alive)");
    if (!static_dir.empty()) {
        log_info("Встроенная раздача фронтенда (SPA) активна из: " + static_dir);
    }
    std::string strict_cfg = strtolower(env_get("STRICT_SITE_API"));
    bool strict_site_api = (strict_cfg == "true" || strict_cfg == "1");
    if (strtolower(env_get("VPHP_HTTP_GZIP")) == "false") http_set_gzip(false);
    if (strtolower(env_get("VPHP_METRICS")) == "true") http_enable_metrics(true);
    log_info(std::string("Защита внутреннего API (STRICT_SITE_API): ") + (strict_site_api ? "ВКЛЮЧЕНА" : "выключена"));

    while (!shutdown_requested()) {
        fd_set rfds;
        FD_ZERO(&rfds);
        FD_SET(server_fd, &rfds);
        timeval accept_tv{};
        accept_tv.tv_sec = 1;
        accept_tv.tv_usec = 0;
        int ready = select(static_cast<int>(server_fd) + 1, &rfds, nullptr, nullptr, &accept_tv);
        if (ready <= 0) continue;

        sockaddr_in client_addr{};
#ifdef _WIN32
        int client_len = sizeof(client_addr);
        SOCKET client_fd = accept(server_fd, reinterpret_cast<sockaddr*>(&client_addr), &client_len);
        if (client_fd == INVALID_SOCKET) continue;
        DWORD rcv_timeout = 5000;
        setsockopt(client_fd, SOL_SOCKET, SO_RCVTIMEO, reinterpret_cast<const char*>(&rcv_timeout), sizeof(rcv_timeout));
#else
        socklen_t client_len = sizeof(client_addr);
        int client_fd = accept(server_fd, reinterpret_cast<sockaddr*>(&client_addr), &client_len);
        if (client_fd < 0) continue;
        timeval tv{};
        tv.tv_sec = 5;
        tv.tv_usec = 0;
        setsockopt(client_fd, SOL_SOCKET, SO_RCVTIMEO, reinterpret_cast<const char*>(&tv), sizeof(tv));
#endif
        char ip_buf[INET_ADDRSTRLEN] = "unknown";
        inet_ntop(AF_INET, &client_addr.sin_addr, ip_buf, sizeof(ip_buf));
        std::string client_ip(ip_buf);

        bool queued = worker_pool.submit([client_fd, client_ip, static_dir, strict_site_api, handler]() {
            metrics_registry().http_active.fetch_add(1, std::memory_order_relaxed);
            auto _active_guard = make_scope_guard([]() {
                metrics_registry().http_active.fetch_sub(1, std::memory_order_relaxed);
            });
            char buf[16384];
            std::string leftover;
            for (int ka_req = 0; ka_req < 64 && !shutdown_requested(); ++ka_req) {
                RequestArenaScope _vphp_arena_scope;
                int64_t req_start_ms = steady_ms();
                std::string raw = std::move(leftover);
                leftover.clear();

                if (raw.empty()) {
                    int n = recv(client_fd, buf, sizeof(buf), 0);
                    if (n <= 0) break;
                    raw.assign(buf, static_cast<size_t>(n));
                }

                if (!rate_limit_allow(client_ip, 300)) {
                    log_security("Rate limit превышен: ip=" + client_ip);
                    std::string body = R"({"error":"rate_limited","message":"Слишком много запросов, попробуйте позже"})";
                    std::string resp =
                        "HTTP/1.1 429 Too Many Requests\r\n"
                        "Content-Type: application/json; charset=utf-8\r\n"
                        "X-Content-Type-Options: nosniff\r\n"
                        "Connection: close\r\n"
                        "Content-Length: " + std::to_string(body.size()) + "\r\n\r\n" + body;
                    send_all(client_fd, resp.data(), resp.size());
                    break;
                }

                if (raw.find("100-continue") != std::string::npos || raw.find("100-Continue") != std::string::npos) {
                    const char* cont = "HTTP/1.1 100 Continue\r\n\r\n";
                    send(client_fd, cont, static_cast<int>(std::strlen(cont)), 0);
                }

                auto sep = raw.find("\r\n\r\n");
                while (sep == std::string::npos && raw.size() < 16384) {
                    if (steady_ms() - req_start_ms > 2000) {
                        log_security("Slowloris header timeout: ip=" + client_ip);
                        break;
                    }
                    int more = recv(client_fd, buf, sizeof(buf), 0);
                    if (more <= 0) break;
                    raw.append(buf, static_cast<size_t>(more));
                    sep = raw.find("\r\n\r\n");
                }
                if (sep == std::string::npos) break;

                std::istringstream first_iss(raw);
                std::string method, path, http_ver;
                first_iss >> method >> path >> http_ver;
                if (method.empty() || path.empty()) break;

                std::string hdr_block = raw.substr(0, sep);
                std::string conn_hdr = strtolower(extract_http_header(hdr_block, "connection"));
                bool keep_alive = (http_ver != "HTTP/1.0") && (conn_hdr != "close") && (ka_req < 63);
                std::string conn_resp_hdr = keep_alive ? "Connection: keep-alive\r\nKeep-Alive: timeout=5, max=64\r\n" : "Connection: close\r\n";

                constexpr size_t MAX_MEDIA_BYTES = 10 * 1024 * 1024;
                constexpr size_t MAX_API_BYTES = 64 * 1024;
                bool media_upload_enabled = strict_site_api || (strtolower(env_get("VPHP_ENABLE_MEDIA_UPLOAD")) == "true");
                bool is_upload = media_upload_enabled && (method == "POST" && str_starts_with(path, "/api/media/upload"));
                size_t max_allowed = is_upload ? MAX_MEDIA_BYTES : MAX_API_BYTES;

                size_t content_len = 0;
                std::string cl_str = extract_http_header(hdr_block, "content-length");
                if (!cl_str.empty()) {
                    try { content_len = std::stoul(cl_str); } catch (...) {}
                }

                std::string clean_p = path_clean(path);
                std::string req_origin = extract_http_header(hdr_block, "origin");
                std::string req_referer = extract_http_header(hdr_block, "referer");
                std::string req_host = extract_http_header(hdr_block, "host");
                std::string eff_origin = !req_origin.empty() ? req_origin : origin_from_referer(req_referer);
                bool origin_ok = is_origin_allowed(eff_origin, req_host);

                bool is_public_api = str_starts_with(clean_p, "/public/");
                std::string cors_hdr = is_public_api
                    ? "Access-Control-Allow-Origin: *\r\n"
                    : (origin_ok ? ("Access-Control-Allow-Origin: " + eff_origin + "\r\nVary: Origin\r\n") : "");
                std::string sec_headers =
                    cors_hdr +
                    "Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS\r\n"
                    "Access-Control-Allow-Headers: Content-Type, Authorization, X-API-Key, X-Filename, X-Vondic-Client, X-Vondic-Gate\r\n"
                    "X-Content-Type-Options: nosniff\r\n"
                    "X-Frame-Options: DENY\r\n"
                    "Referrer-Policy: strict-origin-when-cross-origin\r\n"
                    "Permissions-Policy: camera=(self), microphone=(self), display-capture=(self)\r\n"
                    "X-XSS-Protection: 1; mode=block\r\n";

                std::string gate_prefix = strtolower(env_get("SITE_GATE_PREFIX"));
                if (gate_prefix.empty()) gate_prefix = "vphp";
                std::string gate_client_hdr = "x-" + gate_prefix + "-client";
                std::string gate_client_val = gate_prefix + "-web";
                std::string gate_tok_hdr = "x-" + gate_prefix + "-gate";
                std::string gate_cookie_name = gate_prefix + "_media_gate";
                std::string gate_meta_name = gate_prefix + "-gate";

                std::string csp_connect = env_get("VPHP_CSP_CONNECT_SRC");
                if (csp_connect.empty()) csp_connect = "'self' ws: wss:";
                std::string csp_header =
                    "Content-Security-Policy: default-src 'self'; script-src 'self'; "
                    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
                    "font-src 'self' https://fonts.gstatic.com; "
                    "img-src 'self' data: blob: https:; media-src 'self' blob: https:; "
                    "connect-src " + csp_connect + "; "
                    "frame-ancestors 'none'; base-uri 'self'; form-action 'self'\r\n";

                if (content_len > max_allowed) {
                    std::string err = R"json({"error":"file_too_large","message":"Превышен максимальный размер загрузки (максимум 10 МБ)"})json";
                    std::string resp =
                        "HTTP/1.1 413 Payload Too Large\r\n"
                        "Content-Type: application/json; charset=utf-8\r\n" +
                        sec_headers + "Connection: close\r\n"
                        "Content-Length: " + std::to_string(err.size()) + "\r\n\r\n" + err;
                    send_all(client_fd, resp.data(), resp.size());
                    log_http(method, clean_p, 413, steady_ms() - req_start_ms, client_ip);
                    break;
                }

                if (content_len > 0) {
                    raw.reserve(sep + 4 + content_len);
                    while ((raw.size() - (sep + 4)) < content_len && raw.size() < sep + 4 + max_allowed) {
                        int more = recv(client_fd, buf, sizeof(buf), 0);
                        if (more <= 0) break;
                        raw.append(buf, static_cast<size_t>(more));
                    }
                }

                size_t total_msg_len = sep + 4 + content_len;
                std::string body = (content_len > 0 && raw.size() >= sep + 4)
                    ? raw.substr(sep + 4, std::min(content_len, raw.size() - (sep + 4)))
                    : "";
                if (raw.size() > total_msg_len) leftover = raw.substr(total_msg_len);

                std::string real_ip = client_ip;
                if (is_trusted_proxy_ip(client_ip)) {
                    std::string xff = extract_http_header(hdr_block, "x-forwarded-for");
                    if (!xff.empty()) {
                        auto comma = xff.find(',');
                        real_ip = trim(comma == std::string::npos ? xff : xff.substr(0, comma));
                    } else {
                        std::string xri = extract_http_header(hdr_block, "x-real-ip");
                        if (!xri.empty()) real_ip = xri;
                    }
                }
                ReqContextGuard _req_ctx_guard(
                    real_ip,
                    extract_http_header(hdr_block, "user-agent"),
                    extract_http_header(hdr_block, "authorization"),
                    extract_http_header(hdr_block, "x-api-key")
                );

                if (method == "OPTIONS") {
                    std::string resp = "HTTP/1.1 204 No Content\r\n" + sec_headers + conn_resp_hdr + "Content-Length: 0\r\n\r\n";
                    send_all(client_fd, resp.data(), resp.size());
                } else if (method == "GET" && clean_p == "/metrics" && http_metrics_flag().load()) {
                    std::string prom = metrics_export_prometheus();
                    std::string resp =
                        "HTTP/1.1 200 OK\r\n"
                        "Content-Type: text/plain; version=0.0.4; charset=utf-8\r\n"
                        "Cache-Control: no-store\r\n" + conn_resp_hdr +
                        "Content-Length: " + std::to_string(prom.size()) + "\r\n\r\n" + prom;
                    send_all(client_fd, resp.data(), resp.size());
                    log_http(method, clean_p, 200, steady_ms() - req_start_ms, real_ip);
                } else if (method == "GET" && clean_p == "/api/csrf") {
                    if (strict_site_api && !origin_ok) {
                        log_security("Блокировка /api/csrf с недоверенного источника: ip=" + real_ip + " origin=" + eff_origin);
                        std::string err = R"({"error":"forbidden_origin","message":"Доступ запрещён политикой Origin"})";
                        std::string resp = "HTTP/1.1 403 Forbidden\r\nContent-Type: application/json; charset=utf-8\r\n" + sec_headers + conn_resp_hdr + "Content-Length: " + std::to_string(err.size()) + "\r\n\r\n" + err;
                        send_all(client_fd, resp.data(), resp.size());
                        log_http(method, clean_p, 403, steady_ms() - req_start_ms, real_ip);
                    } else {
                        std::string g = site_gate_issue();
                        std::string ok = "{\"gate\":\"" + g + "\"}";
                        std::string resp =
                            "HTTP/1.1 200 OK\r\nContent-Type: application/json; charset=utf-8\r\n" +
                            sec_headers +
                            "Set-Cookie: " + gate_cookie_name + "=" + g + "; Path=/; HttpOnly; SameSite=Lax\r\n"
                            "Cache-Control: no-store\r\n" + conn_resp_hdr +
                            "Content-Length: " + std::to_string(ok.size()) + "\r\n\r\n" + ok;
                        send_all(client_fd, resp.data(), resp.size());
                        log_http(method, clean_p, 200, steady_ms() - req_start_ms, real_ip);
                    }
                } else if (strict_site_api && is_internal_protected_api(clean_p) &&
                           !(method == "GET" && clean_p == "/oauth/authorize") &&
                           (!origin_ok ||
                            extract_http_header(hdr_block, gate_client_hdr) != gate_client_val ||
                            !site_gate_verify(extract_http_header(hdr_block, gate_tok_hdr)))) {
                    log_security("Прямой доступ к скрытому API заблокирован: " + method + " " + clean_p + " ip=" + real_ip + " origin=" + eff_origin);
                    std::string err = R"({"error":"forbidden_api_access","message":"Прямой доступ к внутреннему API запрещён"})";
                    std::string resp = "HTTP/1.1 403 Forbidden\r\nContent-Type: application/json; charset=utf-8\r\n" + sec_headers + conn_resp_hdr + "Content-Length: " + std::to_string(err.size()) + "\r\n\r\n" + err;
                    send_all(client_fd, resp.data(), resp.size());
                    log_http(method, clean_p, 403, steady_ms() - req_start_ms, real_ip);
                } else if (is_upload) {
                    // Always require a valid, non-revoked Bearer JWT for media uploads
                    std::string u_auth = extract_http_header(hdr_block, "authorization");
                    std::string u_tok = str_starts_with(u_auth, "Bearer ") ? trim(u_auth.substr(7)) : "";
                    std::string u_sec = env_get("JWT_SECRET");
                    bool u_ok = !u_sec.empty() && !u_tok.empty() &&
                                cache_get("jwt_blacklist:" + sha256_hex(u_tok)) != "1" &&
                                !jwt_verify(u_tok, u_sec).empty();
                    if (!u_ok) {
                        log_security("Неавторизованная попытка загрузки медиа: ip=" + real_ip);
                        std::string unauth = R"({"error":"unauthorized","message":"Требуется авторизация для загрузки медиа"})";
                        std::string resp = "HTTP/1.1 401 Unauthorized\r\nContent-Type: application/json; charset=utf-8\r\n" + sec_headers + conn_resp_hdr + "Content-Length: " + std::to_string(unauth.size()) + "\r\n\r\n" + unauth;
                        send_all(client_fd, resp.data(), resp.size());
                        log_http(method, clean_p, 401, steady_ms() - req_start_ms, real_ip);
                        continue;
                    }
                    std::string ext = strtolower(query_get(path, "ext"));
                    std::string kind = "invalid";
                    if (ext == "webp") {
                        kind = "image";
                    } else if (ext == "webm") {
                        kind = "video";
                    } else if (ext == "videonote_webm") {
                        kind = "videonote";
                        ext = "webm";
                    } else if (ext == "ogg" || ext == "mp3" || ext == "wav" || ext == "m4a" || ext == "audio_webm") {
                        kind = "audio";
                        if (ext == "audio_webm") ext = "webm";
                    } else if (ext == "pdf" || ext == "zip" || ext == "rar" || ext == "7z" ||
                               ext == "txt" || ext == "md" || ext == "csv" || ext == "json" ||
                               ext == "doc" || ext == "docx" || ext == "xls" || ext == "xlsx" ||
                               ext == "ppt" || ext == "pptx" || ext == "fig") {
                        kind = "document";
                    }
                    if (kind == "invalid" || body.empty()) {
                        std::string err = R"({"error":"invalid_media","message":"Изображения принимаются только в сжатом формате WebP, видео — в сжатом WebM"})";
                        std::string resp = "HTTP/1.1 400 Bad Request\r\nContent-Type: application/json; charset=utf-8\r\n" + sec_headers + conn_resp_hdr + "Content-Length: " + std::to_string(err.size()) + "\r\n\r\n" + err;
                        send_all(client_fd, resp.data(), resp.size());
                        log_http(method, clean_p, 400, steady_ms() - req_start_ms, real_ip);
                    } else {
                        std::filesystem::create_directories("media");
                        std::string fname = gen_id("m") + "." + ext;
                        std::ofstream out("media/" + fname, std::ios::binary);
                        out.write(body.data(), static_cast<std::streamsize>(body.size()));
                        out.close();
                        std::string orig_name = sanitize_text(extract_http_header(hdr_block, "x-filename"));
                        if (orig_name.empty()) orig_name = fname;
                        std::string safe_orig;
                        for (char ch : orig_name) {
                            if (ch == '"' || ch == '\\' || ch == '\n' || ch == '\r' || ch == '[' || ch == ']') continue;
                            safe_orig.push_back(ch);
                        }
                        std::string ok = "{\"url\":\"/media/" + fname + "\",\"type\":\"" + kind + "\",\"size\":" + std::to_string(body.size()) + ",\"name\":\"" + safe_orig + "\"}";
                        std::string resp = "HTTP/1.1 200 OK\r\nContent-Type: application/json; charset=utf-8\r\n" + sec_headers + conn_resp_hdr + "Content-Length: " + std::to_string(ok.size()) + "\r\n\r\n" + ok;
                        send_all(client_fd, resp.data(), resp.size());
                        log_http(method, clean_p, 200, steady_ms() - req_start_ms, real_ip);
                    }
                } else if (method == "GET" && str_starts_with(clean_p, "/media/")) {
                    std::string fname = str_after(clean_p, "/media/");
                    bool safe = !fname.empty() && fname.find("..") == std::string::npos &&
                                fname.find('/') == std::string::npos && fname.find('\\') == std::string::npos;
                    bool strict_media = (env_get("STRICT_MEDIA_AUTH") != "false");
                    std::string auth_hdr = extract_http_header(hdr_block, "authorization");
                    std::string bearer_tok = str_starts_with(auth_hdr, "Bearer ") ? trim(auth_hdr.substr(7)) : "";
                    std::string jwt_sec = env_get("JWT_SECRET");
                    if (jwt_sec.empty()) {
                        log_security("JWT_SECRET не задан в .env — доступ к защищённым медиа отклонён");
                    }
                    bool has_valid_jwt = !jwt_sec.empty() && !bearer_tok.empty() &&
                                         cache_get("jwt_blacklist:" + sha256_hex(bearer_tok)) != "1" &&
                                         !jwt_verify(bearer_tok, jwt_sec).empty();
                    bool has_site_gate = origin_ok &&
                                         extract_http_header(hdr_block, gate_client_hdr) == gate_client_val &&
                                         site_gate_verify(extract_http_header(hdr_block, gate_tok_hdr));
                    bool media_auth_ok = !strict_media || (has_site_gate && has_valid_jwt);
                    if (safe && !media_auth_ok) {
                        log_security("Отказ прямого доступа к медиа: " + fname + " ip=" + real_ip);
                        std::string forb = R"({"error":"forbidden_media","message":"Прямой доступ к медиа запрещён. Требуется авторизация."})";
                        std::string resp = "HTTP/1.1 403 Forbidden\r\nContent-Type: application/json; charset=utf-8\r\n" + sec_headers + conn_resp_hdr + "Content-Length: " + std::to_string(forb.size()) + "\r\n\r\n" + forb;
                        send_all(client_fd, resp.data(), resp.size());
                        log_http(method, clean_p, 403, steady_ms() - req_start_ms, real_ip);
                        continue;
                    }
                    std::ifstream in(safe ? ("media/" + fname) : "", std::ios::binary);
                    if (!safe || !in) {
                        std::string nf = R"({"error":"not_found","message":"Файл не найден"})";
                        std::string resp = "HTTP/1.1 404 Not Found\r\nContent-Type: application/json; charset=utf-8\r\n" + sec_headers + conn_resp_hdr + "Content-Length: " + std::to_string(nf.size()) + "\r\n\r\n" + nf;
                        send_all(client_fd, resp.data(), resp.size());
                        log_http(method, clean_p, 404, steady_ms() - req_start_ms, real_ip);
                    } else {
                        std::string fdata((std::istreambuf_iterator<char>(in)), std::istreambuf_iterator<char>());
                        std::string mime = mime_for_path(fname);
                        std::string resp = "HTTP/1.1 200 OK\r\nContent-Type: " + mime + "\r\nContent-Security-Policy: sandbox\r\n" + sec_headers + "Cache-Control: public, max-age=31536000\r\n" + conn_resp_hdr + "Content-Length: " + std::to_string(fdata.size()) + "\r\n\r\n";
                        send_all(client_fd, resp.data(), resp.size());
                        send_all(client_fd, fdata.data(), fdata.size());
                        log_http(method, clean_p, 200, steady_ms() - req_start_ms, real_ip);
                    }
                } else if (method == "GET" && !static_dir.empty() && !is_backend_api_path(path, clean_p)) {
                    bool unsafe = clean_p.find("..") != std::string::npos ||
                                  clean_p.find('\\') != std::string::npos ||
                                  clean_p.find('\0') != std::string::npos;
                    if (unsafe) {
                        log_security("Попытка Path Traversal заблокирована: " + clean_p + " ip=" + real_ip);
                        std::string bad = "Forbidden";
                        std::string resp = "HTTP/1.1 403 Forbidden\r\nContent-Type: text/plain\r\n" + sec_headers + conn_resp_hdr + "Content-Length: " + std::to_string(bad.size()) + "\r\n\r\n" + bad;
                        send_all(client_fd, resp.data(), resp.size());
                        log_http(method, clean_p, 403, steady_ms() - req_start_ms, real_ip);
                    } else {
                        std::string rel = (clean_p == "/" || clean_p.empty()) ? "index.html" : clean_p.substr(1);
                        std::filesystem::path target = std::filesystem::path(static_dir) / rel;
                        bool is_asset = str_starts_with(clean_p, "/assets/");
                        if (!std::filesystem::exists(target) || std::filesystem::is_directory(target)) {
                            target = std::filesystem::path(static_dir) / "index.html";
                            is_asset = false;
                        }
                        std::ifstream in(target, std::ios::binary);
                        if (!in) {
                            std::string nf = "Not Found";
                            std::string resp = "HTTP/1.1 404 Not Found\r\nContent-Type: text/plain\r\n" + sec_headers + conn_resp_hdr + "Content-Length: " + std::to_string(nf.size()) + "\r\n\r\n" + nf;
                            send_all(client_fd, resp.data(), resp.size());
                            log_http(method, clean_p, 404, steady_ms() - req_start_ms, real_ip);
                        } else {
                            std::string fdata((std::istreambuf_iterator<char>(in)), std::istreambuf_iterator<char>());
                            std::string mime = mime_for_path(target.string());
                            if (str_ends_with(target.string(), "index.html")) {
                                std::string meta = "<meta name=\"" + gate_meta_name + "\" content=\"" + site_gate_issue() + "\" />";
                                auto head_end = fdata.find("</head>");
                                if (head_end != std::string::npos) fdata.insert(head_end, meta);
                            }
                            std::string cc = is_asset ? "public, max-age=31536000, immutable" : "no-cache";
                            std::string resp = "HTTP/1.1 200 OK\r\nContent-Type: " + mime + "\r\n" + csp_header + sec_headers + "Cache-Control: " + cc + "\r\n" + conn_resp_hdr + "Content-Length: " + std::to_string(fdata.size()) + "\r\n\r\n";
                            send_all(client_fd, resp.data(), resp.size());
                            send_all(client_fd, fdata.data(), fdata.size());
                            if (!is_asset) log_http(method, clean_p, 200, steady_ms() - req_start_ms, real_ip);
                        }
                    }
                } else {
                    std::string resp_body;
                    int status_code = 200;
                    try {
                        resp_body = handler(method, path, body);
                    } catch (const PhpException& ex) {
                        status_code = 500;
                        log_error("Unhandled PhpException on " + method + " " + clean_p + ": " + ex.message + " | trace: " + php_backtrace());
                        resp_body = "{\"error\":\"internal_error\",\"message\":\"" + json_escape(ex.message) + "\"}";
                    } catch (const std::exception& ex) {
                        status_code = 500;
                        log_error("Unhandled std::exception on " + method + " " + clean_p + ": " + std::string(ex.what()) + " | trace: " + php_backtrace());
                        resp_body = "{\"error\":\"internal_error\",\"message\":\"Internal server error\"}";
                    } catch (...) {
                        status_code = 500;
                        log_error("Unhandled unknown exception on " + method + " " + clean_p + " | trace: " + php_backtrace());
                        resp_body = "{\"error\":\"internal_error\",\"message\":\"Internal server error\"}";
                    }

                    std::string accept_enc = strtolower(extract_http_header(hdr_block, "accept-encoding"));
                    bool client_accepts_gzip = http_gzip_flag().load() && (accept_enc.find("gzip") != std::string::npos);

                    if (str_starts_with(resp_body, "\x01VPHP_SSE\x01")) {
                        std::string sse_data = resp_body.substr(10);
                        std::string hdr =
                            "HTTP/1.1 200 OK\r\n"
                            "Content-Type: text/event-stream; charset=utf-8\r\n"
                            "Cache-Control: no-cache, no-transform\r\n"
                            "X-Accel-Buffering: no\r\n"
                            "Transfer-Encoding: chunked\r\n" +
                            sec_headers + "Connection: close\r\n\r\n";
                        send_all(client_fd, hdr.data(), hdr.size());
                        if (!sse_data.empty()) {
                            std::ostringstream ch;
                            ch << std::hex << sse_data.size() << "\r\n" << sse_data << "\r\n0\r\n\r\n";
                            std::string chunked = ch.str();
                            send_all(client_fd, chunked.data(), chunked.size());
                        } else {
                            send_all(client_fd, "0\r\n\r\n", 5);
                        }
                        keep_alive = false;
                    } else if (str_starts_with(resp_body, "\x01VPHP_STREAM\x01")) {
                        size_t sep2 = resp_body.find('\x01', 13);
                        std::string ctype = (sep2 != std::string::npos) ? resp_body.substr(13, sep2 - 13) : "text/plain; charset=utf-8";
                        size_t cur = (sep2 != std::string::npos) ? (sep2 + 1) : resp_body.size();
                        std::string hdr =
                            "HTTP/1.1 200 OK\r\n"
                            "Content-Type: " + ctype + "\r\n"
                            "Cache-Control: no-cache\r\n"
                            "X-Accel-Buffering: no\r\n"
                            "Transfer-Encoding: chunked\r\n" +
                            sec_headers + "Connection: close\r\n\r\n";
                        send_all(client_fd, hdr.data(), hdr.size());
                        while (cur < resp_body.size()) {
                            size_t m = resp_body.find('\x02', cur);
                            if (m == std::string::npos) break;
                            size_t clen = static_cast<size_t>(to_int(resp_body.substr(cur, m - cur)));
                            cur = m + 1;
                            if (cur + clen > resp_body.size()) break;
                            if (clen > 0) {
                                std::ostringstream ch;
                                ch << std::hex << clen << "\r\n";
                                std::string prefix = ch.str();
                                send_all(client_fd, prefix.data(), prefix.size());
                                send_all(client_fd, resp_body.data() + cur, clen);
                                send_all(client_fd, "\r\n", 2);
                            }
                            cur += clen;
                        }
                        send_all(client_fd, "0\r\n\r\n", 5);
                        keep_alive = false;
                    } else {
                        std::string ctype = (!resp_body.empty() && resp_body[0] == '<')
                            ? "text/html; charset=utf-8"
                            : "application/json; charset=utf-8";
                        if (str_starts_with(resp_body, "\x01VPHP_RESP\x01")) {
                            size_t s1 = resp_body.find('\x01', 11);
                            size_t s2 = (s1 != std::string::npos) ? resp_body.find('\x01', s1 + 1) : std::string::npos;
                            if (s1 != std::string::npos && s2 != std::string::npos) {
                                status_code = static_cast<int>(to_int(resp_body.substr(11, s1 - 11)));
                                ctype = resp_body.substr(s1 + 1, s2 - s1 - 1);
                                resp_body = resp_body.substr(s2 + 1);
                            }
                        }
                        std::string enc_hdr;
                        if (client_accepts_gzip && status_code == 200 && resp_body.size() >= 1024 && is_compressible_mime(ctype)) {
                            std::string gz = gzip_compress(resp_body);
                            if (!gz.empty() && gz.size() < resp_body.size()) {
                                metrics_registry().http_gzip_saved_bytes.fetch_add(
                                    static_cast<int64_t>(resp_body.size() - gz.size()),
                                    std::memory_order_relaxed
                                );
                                resp_body = std::move(gz);
                                enc_hdr = "Content-Encoding: gzip\r\nVary: Accept-Encoding\r\n";
                            }
                        }
                        std::string status_line = "HTTP/1.1 " + std::to_string(status_code) + " " + http_status_text(status_code) + "\r\n";
                        std::string resp =
                            status_line +
                            "Content-Type: " + ctype + "\r\n" +
                            enc_hdr +
                            sec_headers + conn_resp_hdr +
                            "Content-Length: " + std::to_string(resp_body.size()) + "\r\n\r\n" + resp_body;
                        send_all(client_fd, resp.data(), resp.size());
                    }

                    int64_t dur_ms = steady_ms() - req_start_ms;
                    metrics_registry().http_requests.fetch_add(1, std::memory_order_relaxed);
                    metrics_registry().http_duration_ms_sum.fetch_add(dur_ms, std::memory_order_relaxed);
                    if (status_code >= 500) metrics_registry().http_errors.fetch_add(1, std::memory_order_relaxed);
                    log_http(method, clean_p, status_code, dur_ms, real_ip);
                }

                if (!keep_alive) break;
            }
#ifdef _WIN32
            closesocket(client_fd);
#else
            close(client_fd);
#endif
        });
        if (!queued) {
#ifdef _WIN32
            closesocket(client_fd);
#else
            close(client_fd);
#endif
        }
    }
    log_info("HTTP-сервер остановил приём новых соединений, завершаем текущие запросы (graceful shutdown)...");
#ifdef _WIN32
    closesocket(server_fd);
#else
    close(server_fd);
#endif
}

}  // namespace vphp
