#pragma once

#include "vphp_core.hpp"
#include "vphp_crypto_cache_pg.hpp"
#include "vphp_log.hpp"

namespace vphp {

// PHP-callable wrapper for PostgreSQL Extended Query ($1, $2, ... binary parameter binding)
inline std::string pg_exec_params(const std::string& sql, const Array& params) {
    std::vector<std::string> vec;
    vec.reserve(params.entries.size());
    for (const auto& [_, v] : params.entries) vec.push_back(v);
    return pg_query_params(sql, vec);
}

inline std::string gen_code_6() {
    int64_t v = (steady_ms() ^ (now_ms() * 31)) % 900000;
    if (v < 0) v = -v;
    return std::to_string(100000 + v);
}

inline std::string hash_str(const std::string& s) {
    uint64_t h1 = 14695981039346656037ULL;
    uint64_t h2 = 1099511628211ULL;
    for (unsigned char c : s) {
        h1 ^= c;
        h1 *= 1099511628211ULL;
        h2 = (h2 * 31) ^ (c + 0x9e3779b97f4a7c15ULL);
    }
    std::ostringstream oss;
    oss << std::hex << std::setfill('0') << std::setw(16) << h1 << std::setw(16) << h2;
    return oss.str();
}

// Email dispatcher (SSL/TLS SMTP via curl)
inline bool mail_send(const std::string& to, const std::string& subject, const std::string& body) {
    log_info("[mail] -> " + to + " | " + subject);
    std::string smtp_host = env_get("SMTP_HOST");
    std::string smtp_user = env_get("SMTP_USER");
    std::string smtp_pass = env_get("SMTP_PASS");
    if (smtp_host.empty() || smtp_user.empty() || smtp_pass.empty()) {
        return true;
    }
    int64_t smtp_port = env_int("SMTP_PORT");
    if (smtp_port == 0) smtp_port = 465;
    std::string from = env_get("SMTP_FROM");
    if (from.empty()) from = smtp_user;
    std::string proto = (smtp_port == 465 || env_get("SMTP_SECURE") == "ssl") ? "smtps" : "smtp";

    std::string tmp_path = gen_id("mail") + ".eml";
    {
        std::ofstream f(tmp_path, std::ios::binary);
        f << "From: Vondic <" << from << ">\r\n"
          << "To: <" << to << ">\r\n"
          << "Subject: " << subject << "\r\n"
          << "MIME-Version: 1.0\r\n"
          << "Content-Type: text/plain; charset=UTF-8\r\n\r\n"
          << body << "\r\n";
    }

    std::string cmd =
        "curl -s --ssl-reqd --url \"" + proto + "://" + smtp_host + ":" + std::to_string(smtp_port) + "\" "
        "--mail-from \"" + from + "\" "
        "--mail-rcpt \"" + to + "\" "
        "--user \"" + smtp_user + ":" + smtp_pass + "\" "
        "--upload-file \"" + tmp_path + "\"";
    int rc = std::system(cmd.c_str());
    std::remove(tmp_path.c_str());
    if (rc == 0) {
        log_info("[mail] Письмо доставлено на " + to);
        return true;
    }
    log_error("[mail] Ошибка SMTP (код " + std::to_string(rc) + ") — проверьте SMTP_USER / SMTP_PASS в .env");
    return false;
}

// Native HTTP client helpers (used by VPHP Bot SDK and webhooks)
inline std::string http_get(const std::string& url) {
    std::string out_file = gen_id("http") + ".tmp";
    std::string cmd = "curl -s \"" + url + "\" -o \"" + out_file + "\"";
    std::system(cmd.c_str());
    std::ifstream in(out_file, std::ios::binary);
    std::string res((std::istreambuf_iterator<char>(in)), std::istreambuf_iterator<char>());
    in.close();
    std::remove(out_file.c_str());
    return res;
}

inline std::string http_post_json(const std::string& url, const std::string& json_body) {
    std::string req_file = gen_id("req") + ".json";
    std::string res_file = gen_id("res") + ".tmp";
    {
        std::ofstream f(req_file, std::ios::binary);
        f << json_body;
    }
    std::string cmd = "curl -s -X POST -H \"Content-Type: application/json\" --data-binary @\"" + req_file + "\" \"" + url + "\" -o \"" + res_file + "\"";
    std::system(cmd.c_str());
    std::ifstream in(res_file, std::ios::binary);
    std::string res((std::istreambuf_iterator<char>(in)), std::istreambuf_iterator<char>());
    in.close();
    std::remove(req_file.c_str());
    std::remove(res_file.c_str());
    return res;
}

// Thread-safe in-memory KV & list store
inline std::mutex& kv_mutex() { static std::mutex m; return m; }
inline std::unordered_map<std::string, std::string>& kv_store() { static std::unordered_map<std::string, std::string> s; return s; }
inline std::unordered_map<std::string, std::vector<std::string>>& kv_lists() { static std::unordered_map<std::string, std::vector<std::string>> s; return s; }

inline void kv_set(const std::string& key, const std::string& val) {
    std::lock_guard<std::mutex> lock(kv_mutex());
    kv_store()[key] = val;
}

inline std::string kv_get(const std::string& key) {
    std::lock_guard<std::mutex> lock(kv_mutex());
    auto it = kv_store().find(key);
    return it == kv_store().end() ? "" : it->second;
}

inline void kv_push(const std::string& list_key, const std::string& item) {
    std::lock_guard<std::mutex> lock(kv_mutex());
    kv_lists()[list_key].push_back(item);
}

inline Array kv_list(const std::string& list_key) {
    std::lock_guard<std::mutex> lock(kv_mutex());
    Array a;
    auto it = kv_lists().find(list_key);
    if (it != kv_lists().end()) {
        for (const auto& item : it->second) a.push(item);
    }
    return a;
}

inline void kv_del(const std::string& key) {
    std::lock_guard<std::mutex> lock(kv_mutex());
    kv_store().erase(key);
    kv_lists().erase(key);
}

inline Array kv_keys(const std::string& prefix) {
    std::lock_guard<std::mutex> lock(kv_mutex());
    Array a;
    for (const auto& [k, _] : kv_store()) {
        if (str_starts_with(k, prefix)) a.push(k);
    }
    return a;
}

inline Array kv_search(const std::string& prefix, const std::string& query) {
    std::lock_guard<std::mutex> lock(kv_mutex());
    Array a;
    std::string q = strtolower(query);
    for (const auto& [k, v] : kv_store()) {
        if (str_starts_with(k, prefix)) {
            if (q.empty() || strtolower(v).find(q) != std::string::npos) a.push(v);
        }
    }
    return a;
}

inline bool kv_save(const std::string& filepath) {
    std::lock_guard<std::mutex> lock(kv_mutex());
    std::ofstream out(filepath, std::ios::binary);
    if (!out) return false;
    for (const auto& [k, v] : kv_store()) out << "K\t" << k << "\t" << v << "\n";
    for (const auto& [k, vec] : kv_lists()) {
        for (const auto& item : vec) out << "L\t" << k << "\t" << item << "\n";
    }
    return true;
}

inline bool kv_load(const std::string& filepath) {
    std::lock_guard<std::mutex> lock(kv_mutex());
    std::ifstream in(filepath, std::ios::binary);
    if (!in) return false;
    std::string line;
    while (std::getline(in, line)) {
        if (line.size() < 3) continue;
        char kind = line[0];
        auto tab2 = line.find('\t', 2);
        if (tab2 == std::string::npos) continue;
        std::string k = line.substr(2, tab2 - 2);
        std::string v = line.substr(tab2 + 1);
        if (kind == 'K') kv_store()[k] = v;
        else if (kind == 'L') kv_lists()[k].push_back(v);
    }
    return true;
}

// Per-request HTTP context (RAII mutex map by thread::id — crash-proof on MinGW & Linux)
struct ReqContext {
    std::string ip = "127.0.0.1";
    std::string ua;
    std::string auth;
    std::string api_key;
};

inline std::mutex& req_ctx_mutex() { static std::mutex m; return m; }
inline std::unordered_map<std::thread::id, ReqContext>& req_ctx_map() { static std::unordered_map<std::thread::id, ReqContext> m; return m; }

struct ReqContextGuard {
    std::thread::id tid;
    ReqContextGuard(std::string ip, std::string ua, std::string auth, std::string api_key = "") : tid(std::this_thread::get_id()) {
        std::lock_guard<std::mutex> lk(req_ctx_mutex());
        req_ctx_map()[tid] = ReqContext{std::move(ip), std::move(ua), std::move(auth), std::move(api_key)};
    }
    ~ReqContextGuard() {
        std::lock_guard<std::mutex> lk(req_ctx_mutex());
        req_ctx_map().erase(tid);
    }
};

inline std::string req_client_ip() {
    std::lock_guard<std::mutex> lk(req_ctx_mutex());
    auto it = req_ctx_map().find(std::this_thread::get_id());
    return it == req_ctx_map().end() ? "127.0.0.1" : it->second.ip;
}

inline std::string req_user_agent() {
    std::lock_guard<std::mutex> lk(req_ctx_mutex());
    auto it = req_ctx_map().find(std::this_thread::get_id());
    return it == req_ctx_map().end() ? "" : it->second.ua;
}

inline std::string req_api_key() {
    std::lock_guard<std::mutex> lk(req_ctx_mutex());
    auto it = req_ctx_map().find(std::this_thread::get_id());
    return it == req_ctx_map().end() ? "" : trim(it->second.api_key);
}

inline std::string req_auth_token() {
    std::lock_guard<std::mutex> lk(req_ctx_mutex());
    auto it = req_ctx_map().find(std::this_thread::get_id());
    if (it == req_ctx_map().end()) return "";
    std::string a = trim(it->second.auth);
    if (a.size() > 7 && strtolower(a.substr(0, 7)) == "bearer ") {
        return trim(a.substr(7));
    }
    return a;
}

inline std::string req_device() {
    std::string u = strtolower(req_user_agent());
    if (u.find("iphone") != std::string::npos) return "iPhone (iOS)";
    if (u.find("ipad") != std::string::npos) return "iPad (iPadOS)";
    if (u.find("android") != std::string::npos) return "Android";
    if (u.find("windows") != std::string::npos) return "Windows PC";
    if (u.find("macintosh") != std::string::npos || u.find("mac os") != std::string::npos) return "macOS";
    if (u.find("linux") != std::string::npos) return "Linux";
    return "Неизвестное устройство";
}

inline std::string req_browser() {
    std::string u = strtolower(req_user_agent());
    if (u.find("yabrowser") != std::string::npos) return "Яндекс Браузер";
    if (u.find("edg/") != std::string::npos || u.find("edge/") != std::string::npos) return "Microsoft Edge";
    if (u.find("opr/") != std::string::npos || u.find("opera") != std::string::npos) return "Opera";
    if (u.find("firefox/") != std::string::npos) return "Firefox";
    if (u.find("chrome/") != std::string::npos || u.find("crios/") != std::string::npos) return "Chrome";
    if (u.find("safari/") != std::string::npos) return "Safari";
    if (u.find("curl/") != std::string::npos) return "cURL";
    return "Другой браузер";
}

inline bool is_private_ip(const std::string& ip) {
    if (ip.empty() || ip == "unknown" || ip == "localhost" || ip == "::1") return true;
    if (str_starts_with(ip, "127.") || str_starts_with(ip, "10.") || str_starts_with(ip, "192.168.")) return true;
    if (str_starts_with(ip, "172.")) {
        auto d = ip.find('.', 4);
        if (d != std::string::npos) {
            int second = static_cast<int>(to_int(ip.substr(4, d - 4)));
            if (second >= 16 && second <= 31) return true;
        }
    }
    return false;
}

inline Array geoip_lookup(const std::string& raw_ip) {
    std::string ip = trim(raw_ip);
    bool priv = is_private_ip(ip);
    std::string cache_key = priv ? "geoip:__self__" : ("geoip:" + ip);
    std::string cached = cache_get(cache_key);
    if (!cached.empty()) return json_decode(cached);

    std::string safe_ip;
    if (!priv) {
        for (char c : ip) {
            if ((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F') || c == '.' || c == ':') {
                safe_ip.push_back(c);
            }
        }
    }
    std::string url = safe_ip.empty()
        ? "http://ip-api.com/json/?fields=status,country,countryCode,city,query&lang=ru"
        : ("http://ip-api.com/json/" + safe_ip + "?fields=status,country,countryCode,city,query&lang=ru");

    std::string out_file = gen_id("geo") + ".tmp";
    std::string cmd = "curl -s --max-time 3 \"" + url + "\" -o \"" + out_file + "\"";
    std::system(cmd.c_str());
    std::ifstream in(out_file, std::ios::binary);
    std::string raw((std::istreambuf_iterator<char>(in)), std::istreambuf_iterator<char>());
    in.close();
    std::remove(out_file.c_str());

    Array parsed = json_decode(raw);
    Array res;
    res.is_list = false;
    if (parsed.get("status") == "success") {
        std::string resolved_ip = parsed.get("query");
        if (resolved_ip.empty()) resolved_ip = ip;
        std::string cc = strtoupper(parsed.get("countryCode"));
        res.set("ip", resolved_ip);
        res.set("country", parsed.get("country"));
        res.set("country_code", cc);
        res.set("city", parsed.get("city"));
        res.set("is_russia", cc == "RU" ? "true" : "false");
        cache_set(cache_key, json_encode(res), priv ? 180 : 3600);
    } else {
        res.set("ip", ip.empty() ? "127.0.0.1" : ip);
        res.set("country", "Не определено");
        res.set("country_code", "");
        res.set("city", "");
        res.set("is_russia", "true");
    }
    return res;
}

}  // namespace vphp
