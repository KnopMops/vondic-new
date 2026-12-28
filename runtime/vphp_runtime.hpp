#pragma once

#include <algorithm>
#include <cctype>
#include <chrono>
#include <csignal>
#include <cstdint>
#include <cstdlib>
#include <filesystem>
#include <fstream>
#include <functional>
#include <iomanip>
#include <iostream>
#include <memory>
#include <mutex>
#include <sstream>
#include <string>
#include <thread>
#include <unordered_map>
#include <utility>
#include <vector>

#ifdef _WIN32
#define WIN32_LEAN_AND_MEAN
#include <winsock2.h>
#include <ws2tcpip.h>
#include <windows.h>
#pragma comment(lib, "ws2_32.lib")
namespace vphp {
struct Utf8ConsoleInit {
    Utf8ConsoleInit() {
        SetConsoleOutputCP(CP_UTF8);
        SetConsoleCP(CP_UTF8);
    }
};
inline Utf8ConsoleInit _vphp_utf8_console_init;
}
#else
#include <arpa/inet.h>
#include <netdb.h>
#include <netinet/in.h>
#include <sys/socket.h>
#include <unistd.h>
namespace vphp {
struct PosixSignalInit {
    PosixSignalInit() {
        std::signal(SIGPIPE, SIG_IGN);
    }
};
inline PosixSignalInit _vphp_posix_signal_init;
}
#endif

#include "vphp_crypto_cache_pg.hpp"
#include "vphp_ws.hpp"

namespace vphp {

inline std::string to_string(const std::string& s) { return s; }
inline std::string to_string(const char* s) { return std::string(s); }
inline std::string to_string(int64_t v) { return std::to_string(v); }
inline std::string to_string(int v) { return std::to_string(v); }
inline std::string to_string(double v) {
    std::ostringstream oss;
    oss << v;
    return oss.str();
}
inline std::string to_string(bool v) { return v ? "1" : ""; }

template <typename A, typename B>
inline std::string concat(const A& a, const B& b) {
    return to_string(a) + to_string(b);
}

// Ordered PHP-style hybrid list/associative array
struct Array {
    std::vector<std::pair<std::string, std::string>> entries;
    bool is_list = true;
    int64_t next_idx = 0;

    static Array from_list(std::initializer_list<std::string> vals) {
        Array a;
        for (const auto& v : vals) a.push(v);
        return a;
    }

    static Array from_map(std::initializer_list<std::pair<std::string, std::string>> kvs) {
        Array a;
        a.is_list = false;
        for (const auto& [k, v] : kvs) a.set(k, v);
        return a;
    }

    void push(const std::string& val) {
        entries.emplace_back(std::to_string(next_idx++), val);
    }

    void set(const std::string& key, const std::string& val) {
        is_list = false;
        for (auto& [k, v] : entries) {
            if (k == key) {
                v = val;
                return;
            }
        }
        entries.emplace_back(key, val);
    }

    std::string get(const std::string& key) const {
        for (const auto& [k, v] : entries) {
            if (k == key) return v;
        }
        return "";
    }

    int64_t count() const { return static_cast<int64_t>(entries.size()); }
};

inline double microtime() {
    using namespace std::chrono;
    return duration<double>(steady_clock::now().time_since_epoch()).count();
}

inline int64_t now_ms() {
    using namespace std::chrono;
    return duration_cast<milliseconds>(system_clock::now().time_since_epoch()).count();
}

// Embedded .cfg settings (compiled directly into the native binary)
inline std::unordered_map<std::string, std::string>& cfg_store() {
    static std::unordered_map<std::string, std::string> s;
    return s;
}

inline void cfg_init(std::initializer_list<std::pair<std::string, std::string>> items) {
    auto& s = cfg_store();
    for (const auto& [k, v] : items) s[k] = v;
}

inline std::string cfg(const std::string& key) {
    auto& s = cfg_store();
    auto it = s.find(key);
    return it == s.end() ? "" : it->second;
}

inline int64_t cfg_int(const std::string& key) {
    auto v = cfg(key);
    if (v.empty()) return 0;
    try { return std::stoll(v); } catch (...) { return 0; }
}

inline std::string trim(const std::string& s);

// Runtime .env loader (KEY=VALUE)
inline std::unordered_map<std::string, std::string>& env_store() {
    static std::unordered_map<std::string, std::string> s;
    return s;
}

inline bool env_load(const std::string& filepath) {
    std::ifstream in(filepath);
    if (!in && filepath == ".env") {
        in.open("../.env");
    }
    if (!in) return false;
    auto& s = env_store();
    std::string line;
    while (std::getline(in, line)) {
        std::string t = trim(line);
        if (t.empty() || t[0] == '#') continue;
        auto eq = t.find('=');
        if (eq == std::string::npos) continue;
        std::string k = trim(t.substr(0, eq));
        std::string v = trim(t.substr(eq + 1));
        if (v.size() >= 2 && ((v.front() == '"' && v.back() == '"') || (v.front() == '\'' && v.back() == '\''))) {
            v = v.substr(1, v.size() - 2);
        }
        s[k] = v;
    }
    return true;
}

inline std::string env_get(const std::string& key) {
    auto& s = env_store();
    auto it = s.find(key);
    if (it != s.end() && !it->second.empty()) return it->second;
    const char* os_val = std::getenv(key.c_str());
    return os_val ? std::string(os_val) : "";
}

inline int64_t env_int(const std::string& key) {
    auto v = env_get(key);
    if (v.empty()) return 0;
    try { return std::stoll(v); } catch (...) { return 0; }
}

// Email dispatcher (supports real SSL/TLS SMTP like smtp.mail.ru:465 via system curl)
inline bool mail_send(const std::string& to, const std::string& subject, const std::string& body) {
    std::cout << "[vphp-mail] -> " << to << " | " << subject << " | " << body << "\n" << std::flush;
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

    std::string tmp_path = "vphp_mail_" + std::to_string(now_ms()) + ".eml";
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
        std::cout << "[vphp-mail] Письмо успешно доставлено на " << to << "\n" << std::flush;
        return true;
    }
    std::cerr << "[vphp-mail] Ошибка SMTP (код " << rc << ") — проверьте SMTP_USER / SMTP_PASS в .env\n" << std::flush;
    return false;
}

inline std::string gen_code_6() {
    int64_t v = (steady_ms() ^ (now_ms() * 31)) % 900000;
    if (v < 0) v = -v;
    return std::to_string(100000 + v);
}

inline void sleep_ms(int64_t ms) {
    std::this_thread::sleep_for(std::chrono::milliseconds(ms));
}

inline int64_t to_int(const std::string& s) {
    if (s.empty()) return 0;
    try { return std::stoll(s); } catch (...) { return 0; }
}

// Native HTTP client helpers (used by VPHP Bot SDK and webhooks)
inline std::string http_get(const std::string& url) {
    std::string out_file = "vphp_http_" + std::to_string(now_ms()) + ".tmp";
    std::string cmd = "curl -s \"" + url + "\" -o \"" + out_file + "\"";
    std::system(cmd.c_str());
    std::ifstream in(out_file, std::ios::binary);
    std::string res((std::istreambuf_iterator<char>(in)), std::istreambuf_iterator<char>());
    in.close();
    std::remove(out_file.c_str());
    return res;
}

inline std::string http_post_json(const std::string& url, const std::string& json_body) {
    std::string req_file = "vphp_req_" + std::to_string(now_ms()) + ".json";
    std::string res_file = "vphp_res_" + std::to_string(now_ms()) + ".tmp";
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

// Thread-safe in-memory KV & list store for native PHP backends
inline std::mutex& kv_mutex() {
    static std::mutex m;
    return m;
}
inline std::unordered_map<std::string, std::string>& kv_store() {
    static std::unordered_map<std::string, std::string> s;
    return s;
}
inline std::unordered_map<std::string, std::vector<std::string>>& kv_lists() {
    static std::unordered_map<std::string, std::vector<std::string>> s;
    return s;
}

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
        if (k.size() >= prefix.size() && k.compare(0, prefix.size(), prefix) == 0) {
            a.push(k);
        }
    }
    return a;
}

inline Array kv_search(const std::string& prefix, const std::string& query) {
    std::lock_guard<std::mutex> lock(kv_mutex());
    Array a;
    std::string q = query;
    std::transform(q.begin(), q.end(), q.begin(), [](unsigned char c) { return std::tolower(c); });
    for (const auto& [k, v] : kv_store()) {
        if (k.size() >= prefix.size() && k.compare(0, prefix.size(), prefix) == 0) {
            std::string vl = v;
            std::transform(vl.begin(), vl.end(), vl.begin(), [](unsigned char c) { return std::tolower(c); });
            if (q.empty() || vl.find(q) != std::string::npos) {
                a.push(v);
            }
        }
    }
    return a;
}

inline bool kv_save(const std::string& filepath) {
    std::lock_guard<std::mutex> lock(kv_mutex());
    std::ofstream out(filepath, std::ios::binary);
    if (!out) return false;
    for (const auto& [k, v] : kv_store()) {
        out << "K\t" << k << "\t" << v << "\n";
    }
    for (const auto& [k, vec] : kv_lists()) {
        for (const auto& item : vec) {
            out << "L\t" << k << "\t" << item << "\n";
        }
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

inline std::string gen_id(const std::string& prefix) {
    static std::mutex m;
    static int64_t seq = 1;
    std::lock_guard<std::mutex> lock(m);
    return prefix + "_" + std::to_string(now_ms()) + "_" + std::to_string(seq++);
}

inline std::string path_clean(const std::string& path) {
    auto q = path.find('?');
    return q == std::string::npos ? path : path.substr(0, q);
}

inline std::string query_get(const std::string& path, const std::string& key) {
    auto q = path.find('?');
    if (q == std::string::npos) return "";
    std::string qs = path.substr(q + 1);
    std::string needle = key + "=";
    size_t pos = 0;
    while (pos < qs.size()) {
        auto amp = qs.find('&', pos);
        std::string pair = amp == std::string::npos ? qs.substr(pos) : qs.substr(pos, amp - pos);
        if (pair.compare(0, needle.size(), needle) == 0) {
            return pair.substr(needle.size());
        }
        if (amp == std::string::npos) break;
        pos = amp + 1;
    }
    return "";
}

inline std::string json_raw_list(const Array& a) {
    std::string out = "[";
    for (size_t i = 0; i < a.entries.size(); ++i) {
        if (i > 0) out += ",";
        out += a.entries[i].second;
    }
    out += "]";
    return out;
}

inline std::string trim(const std::string& s) {
    size_t start = 0;
    while (start < s.size() && std::isspace(static_cast<unsigned char>(s[start]))) start++;
    size_t end = s.size();
    while (end > start && std::isspace(static_cast<unsigned char>(s[end - 1]))) end--;
    return s.substr(start, end - start);
}

inline std::string strtolower(std::string s) {
    std::transform(s.begin(), s.end(), s.begin(), [](unsigned char c) { return std::tolower(c); });
    return s;
}

inline std::string strtoupper(std::string s) {
    std::transform(s.begin(), s.end(), s.begin(), [](unsigned char c) { return std::toupper(c); });
    return s;
}

inline std::string str_replace(const std::string& from, const std::string& to, std::string subject) {
    if (from.empty()) return subject;
    size_t pos = 0;
    while ((pos = subject.find(from, pos)) != std::string::npos) {
        subject.replace(pos, from.size(), to);
        pos += to.size();
    }
    return subject;
}

inline bool str_starts_with(const std::string& s, const std::string& prefix) {
    return s.size() >= prefix.size() && s.compare(0, prefix.size(), prefix) == 0;
}

inline std::string str_after(const std::string& s, const std::string& prefix) {
    if (str_starts_with(s, prefix)) {
        return s.substr(prefix.size());
    }
    return "";
}

inline std::string json_escape(const std::string& s) {
    std::string out;
    out.reserve(s.size() + 4);
    for (char c : s) {
        switch (c) {
            case '"': out += "\\\""; break;
            case '\\': out += "\\\\"; break;
            case '\n': out += "\\n"; break;
            case '\r': out += "\\r"; break;
            case '\t': out += "\\t"; break;
            default: out += c; break;
        }
    }
    return out;
}

inline std::string json_encode(const Array& a) {
    if (a.is_list) {
        std::string out = "[";
        for (size_t i = 0; i < a.entries.size(); ++i) {
            if (i > 0) out += ",";
            out += "\"" + json_escape(a.entries[i].second) + "\"";
        }
        out += "]";
        return out;
    }
    std::string out = "{";
    for (size_t i = 0; i < a.entries.size(); ++i) {
        if (i > 0) out += ",";
        out += "\"" + json_escape(a.entries[i].first) + "\":\"" + json_escape(a.entries[i].second) + "\"";
    }
    out += "}";
    return out;
}

// Flat JSON object decoder {"k":"v", ...} -> vphp::Array
inline Array json_decode(const std::string& s) {
    Array res;
    res.is_list = false;
    size_t i = 0, n = s.size();
    auto skip_ws = [&]() { while (i < n && std::isspace(static_cast<unsigned char>(s[i]))) i++; };
    auto read_str = [&]() -> std::string {
        std::string out;
        if (i < n && s[i] == '"') {
            i++;
            while (i < n && s[i] != '"') {
                if (s[i] == '\\' && i + 1 < n) {
                    i++;
                    char esc = s[i++];
                    if (esc == 'n') out.push_back('\n');
                    else if (esc == 'r') out.push_back('\r');
                    else if (esc == 't') out.push_back('\t');
                    else out.push_back(esc);
                } else {
                    out.push_back(s[i++]);
                }
            }
            if (i < n) i++;
        }
        return out;
    };
    skip_ws();
    if (i < n && s[i] == '{') i++;
    while (i < n) {
        skip_ws();
        if (i >= n || s[i] == '}') break;
        std::string key = read_str();
        skip_ws();
        if (i < n && s[i] == ':') i++;
        skip_ws();
        std::string val;
        if (i < n && s[i] == '"') {
            val = read_str();
        } else {
            size_t start = i;
            while (i < n && s[i] != ',' && s[i] != '}' && !std::isspace(static_cast<unsigned char>(s[i]))) i++;
            val = s.substr(start, i - start);
        }
        if (!key.empty()) res.set(key, val);
        skip_ws();
        if (i < n && s[i] == ',') i++;
    }
    return res;
}

using HttpHandler = std::function<std::string(const std::string&, const std::string&, const std::string&)>;

inline bool rate_limit_allow(const std::string& ip, int max_per_min = 120) {
    static std::mutex mtx;
    static std::unordered_map<std::string, std::pair<int64_t, int>> counters;
    std::lock_guard<std::mutex> lock(mtx);
    int64_t now_min = steady_ms() / 60000;
    auto& entry = counters[ip];
    if (entry.first != now_min) {
        entry.first = now_min;
        entry.second = 1;
        return true;
    }
    entry.second++;
    return entry.second <= max_per_min;
}

// Per-request HTTP context (mutex-guarded by thread::id — safe with MinGW -static detached threads!)
struct ReqContext {
    std::string ip = "127.0.0.1";
    std::string ua;
    std::string auth;
};

inline std::mutex& req_ctx_mutex() {
    static std::mutex m;
    return m;
}

inline std::unordered_map<std::thread::id, ReqContext>& req_ctx_map() {
    static std::unordered_map<std::thread::id, ReqContext> m;
    return m;
}

struct ReqContextGuard {
    std::thread::id tid;
    ReqContextGuard(std::string ip, std::string ua, std::string auth) : tid(std::this_thread::get_id()) {
        std::lock_guard<std::mutex> lk(req_ctx_mutex());
        req_ctx_map()[tid] = ReqContext{std::move(ip), std::move(ua), std::move(auth)};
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
    if (!cached.empty()) {
        return json_decode(cached);
    }

    // Sanitize IP for URL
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
        std::string country = parsed.get("country");
        std::string city = parsed.get("city");
        res.set("ip", resolved_ip);
        res.set("country", country);
        res.set("country_code", cc);
        res.set("city", city);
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
    return "application/octet-stream";
}

inline bool is_backend_api_path(const std::string& full_path, const std::string& clean_path) {
    if (str_starts_with(clean_path, "/api/") || clean_path == "/api") return true;
    if (str_starts_with(clean_path, "/bot/") || clean_path == "/graphql") return true;
    if (str_starts_with(clean_path, "/media/")) return true;
    if (str_starts_with(clean_path, "/oauth/")) {
        // GET /oauth/authorize always renders the React consent page; POST /oauth/authorize hits the API
        if (clean_path == "/oauth/authorize") {
            return false;
        }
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
        std::cerr << "[vphp] Не удалось занять порт " << port << "\n";
        return;
    }
    listen(server_fd, 256);
    std::string static_dir = find_static_dir();
    std::cout << "[vphp] Нативный HTTP-сервер запущен на http://127.0.0.1:" << port << "\n" << std::flush;
    if (!static_dir.empty()) {
        std::cout << "[vphp] Встроенная раздача фронтенда (SPA) активна из: " << static_dir << "\n" << std::flush;
    }

    while (true) {
        sockaddr_in client_addr{};
#ifdef _WIN32
        int client_len = sizeof(client_addr);
        SOCKET client_fd = accept(server_fd, reinterpret_cast<sockaddr*>(&client_addr), &client_len);
        if (client_fd == INVALID_SOCKET) continue;
#else
        socklen_t client_len = sizeof(client_addr);
        int client_fd = accept(server_fd, reinterpret_cast<sockaddr*>(&client_addr), &client_len);
        if (client_fd < 0) continue;
#endif
        char ip_buf[INET_ADDRSTRLEN] = "unknown";
        inet_ntop(AF_INET, &client_addr.sin_addr, ip_buf, sizeof(ip_buf));
        std::string client_ip(ip_buf);

        std::thread([client_fd, client_ip, port, static_dir, handler]() {
            std::string cors_origin = env_get("CORS_ORIGIN");
            if (cors_origin.empty()) cors_origin = "*";
                std::string sec_headers =
                    "Access-Control-Allow-Origin: " + cors_origin + "\r\n"
                    "Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS\r\n"
                    "Access-Control-Allow-Headers: Content-Type, Authorization, X-Filename\r\n"
                    "X-Content-Type-Options: nosniff\r\n"
                    "X-Frame-Options: DENY\r\n"
                    "Referrer-Policy: no-referrer\r\n"
                    "X-XSS-Protection: 1; mode=block\r\n";

            if (!rate_limit_allow(client_ip, 300)) {
                std::string body = R"({"error":"rate_limited","message":"Слишком много запросов, попробуйте позже"})";
                std::string resp =
                    "HTTP/1.1 429 Too Many Requests\r\n"
                    "Content-Type: application/json; charset=utf-8\r\n" +
                    sec_headers +
                    "Connection: close\r\n"
                    "Content-Length: " + std::to_string(body.size()) + "\r\n\r\n" + body;
                send_all(client_fd, resp.data(), resp.size());
            } else {
                char buf[16384];
                int n = recv(client_fd, buf, sizeof(buf), 0);
                if (n > 0) {
                    std::string raw(buf, static_cast<size_t>(n));
                    if (raw.find("100-continue") != std::string::npos || raw.find("100-Continue") != std::string::npos) {
                        const char* cont = "HTTP/1.1 100 Continue\r\n\r\n";
                        send(client_fd, cont, static_cast<int>(std::strlen(cont)), 0);
                    }
                    // Parse first line quickly to know if this is a media upload (up to 10 MB)
                    std::istringstream first_iss(raw);
                    std::string method, path;
                    first_iss >> method >> path;

                    constexpr size_t MAX_MEDIA_BYTES = 10 * 1024 * 1024;  // 10 MB upload limit
                    constexpr size_t MAX_API_BYTES = 64 * 1024;           // 64 KB JSON limit
                    bool is_upload = (method == "POST" && str_starts_with(path, "/api/media/upload"));
                    size_t max_allowed = is_upload ? MAX_MEDIA_BYTES : MAX_API_BYTES;

                    size_t content_len = 0;
                    auto cl_pos = raw.find("Content-Length:");
                    if (cl_pos == std::string::npos) cl_pos = raw.find("content-length:");
                    if (cl_pos != std::string::npos) {
                        auto nl = raw.find("\r\n", cl_pos);
                        if (nl != std::string::npos) {
                            try { content_len = std::stoul(trim(raw.substr(cl_pos + 15, nl - (cl_pos + 15)))); } catch (...) {}
                        }
                    }

                    if (content_len > max_allowed) {
                        std::string err = R"json({"error":"file_too_large","message":"Превышен максимальный размер загрузки (максимум 10 МБ)"})json";
                        std::string resp =
                            "HTTP/1.1 413 Payload Too Large\r\n"
                            "Content-Type: application/json; charset=utf-8\r\n" +
                            sec_headers +
                            "Connection: close\r\n"
                            "Content-Length: " + std::to_string(err.size()) + "\r\n\r\n" + err;
                        send_all(client_fd, resp.data(), resp.size());
                    } else {
                        auto sep = raw.find("\r\n\r\n");
                        while (sep == std::string::npos && raw.size() < 16384) {
                            int more = recv(client_fd, buf, sizeof(buf), 0);
                            if (more <= 0) break;
                            raw.append(buf, static_cast<size_t>(more));
                            sep = raw.find("\r\n\r\n");
                        }
                        if (sep != std::string::npos && content_len > 0) {
                            raw.reserve(sep + 4 + content_len);
                            while ((raw.size() - (sep + 4)) < content_len && raw.size() < sep + 4 + max_allowed) {
                                int more = recv(client_fd, buf, sizeof(buf), 0);
                                if (more <= 0) break;
                                raw.append(buf, static_cast<size_t>(more));
                            }
                        }

                        std::string body = (sep != std::string::npos) ? raw.substr(sep + 4) : "";
                        std::string hdr_block = (sep != std::string::npos) ? raw.substr(0, sep) : raw;
                        std::string clean_p = path_clean(path);

                        // Populate per-request client IP (honoring proxy headers) & User-Agent via RAII guard
                        std::string real_ip = client_ip;
                        std::string xff = extract_http_header(hdr_block, "x-forwarded-for");
                        if (!xff.empty()) {
                            auto comma = xff.find(',');
                            real_ip = trim(comma == std::string::npos ? xff : xff.substr(0, comma));
                        } else {
                            std::string xri = extract_http_header(hdr_block, "x-real-ip");
                            if (!xri.empty()) real_ip = xri;
                        }
                        ReqContextGuard _req_ctx_guard(
                            real_ip,
                            extract_http_header(hdr_block, "user-agent"),
                            extract_http_header(hdr_block, "authorization")
                        );

                        if (method == "OPTIONS") {
                            std::string resp = "HTTP/1.1 204 No Content\r\n" + sec_headers + "Connection: close\r\n\r\n";
                            send_all(client_fd, resp.data(), resp.size());
                        } else if (is_upload) {
                            std::string ext = strtolower(query_get(path, "ext"));
                            std::string kind = "file";
                            if (ext == "png" || ext == "jpg" || ext == "jpeg" || ext == "webp" || ext == "gif") kind = "image";
                            else if (ext == "mp4" || ext == "webm" || ext == "mov") kind = "video";
                            else if (ext == "ogg" || ext == "mp3" || ext == "wav" || ext == "m4a" || ext == "audio_webm") {
                                kind = "audio";
                                if (ext == "audio_webm") ext = "webm";
                            }
                            if (kind == "file" || body.empty()) {
                                std::string err = R"({"error":"invalid_media","message":"Неподдерживаемый формат файла или пустой файл"})";
                                std::string resp = "HTTP/1.1 400 Bad Request\r\nContent-Type: application/json; charset=utf-8\r\n" + sec_headers + "Connection: close\r\nContent-Length: " + std::to_string(err.size()) + "\r\n\r\n" + err;
                                send_all(client_fd, resp.data(), resp.size());
                            } else {
                                std::filesystem::create_directories("media");
                                std::string fname = gen_id("m") + "." + ext;
                                std::ofstream out("media/" + fname, std::ios::binary);
                                out.write(body.data(), static_cast<std::streamsize>(body.size()));
                                out.close();
                                std::string ok = "{\"url\":\"/media/" + fname + "\",\"type\":\"" + kind + "\",\"size\":" + std::to_string(body.size()) + "}";
                                std::string resp = "HTTP/1.1 200 OK\r\nContent-Type: application/json; charset=utf-8\r\n" + sec_headers + "Connection: close\r\nContent-Length: " + std::to_string(ok.size()) + "\r\n\r\n" + ok;
                                send_all(client_fd, resp.data(), resp.size());
                            }
                        } else if (method == "GET" && str_starts_with(clean_p, "/media/")) {
                            std::string fname = str_after(clean_p, "/media/");
                            bool safe = !fname.empty() && fname.find("..") == std::string::npos &&
                                        fname.find('/') == std::string::npos && fname.find('\\') == std::string::npos;
                            std::ifstream in(safe ? ("media/" + fname) : "", std::ios::binary);
                            if (!safe || !in) {
                                std::string nf = R"({"error":"not_found","message":"Файл не найден"})";
                                std::string resp = "HTTP/1.1 404 Not Found\r\nContent-Type: application/json; charset=utf-8\r\n" + sec_headers + "Connection: close\r\nContent-Length: " + std::to_string(nf.size()) + "\r\n\r\n" + nf;
                                send_all(client_fd, resp.data(), resp.size());
                            } else {
                                std::string fdata((std::istreambuf_iterator<char>(in)), std::istreambuf_iterator<char>());
                                std::string mime = mime_for_path(fname);
                                std::string resp = "HTTP/1.1 200 OK\r\nContent-Type: " + mime + "\r\n" + sec_headers + "Cache-Control: public, max-age=31536000\r\nConnection: close\r\nContent-Length: " + std::to_string(fdata.size()) + "\r\n\r\n";
                                send_all(client_fd, resp.data(), resp.size());
                                send_all(client_fd, fdata.data(), fdata.size());
                            }
                        } else if (method == "GET" && !static_dir.empty() && !is_backend_api_path(path, clean_p)) {
                            // Secure static SPA file hosting from frontend/dist (with path traversal guard)
                            bool unsafe = clean_p.find("..") != std::string::npos ||
                                          clean_p.find('\\') != std::string::npos ||
                                          clean_p.find('\0') != std::string::npos;
                            if (unsafe) {
                                std::string bad = "Forbidden";
                                std::string resp = "HTTP/1.1 403 Forbidden\r\nContent-Type: text/plain\r\n" + sec_headers + "Connection: close\r\nContent-Length: " + std::to_string(bad.size()) + "\r\n\r\n" + bad;
                                send_all(client_fd, resp.data(), resp.size());
                            } else {
                                std::string rel = (clean_p == "/" || clean_p.empty()) ? "index.html" : clean_p.substr(1);
                                std::filesystem::path target = std::filesystem::path(static_dir) / rel;
                                bool is_asset = str_starts_with(clean_p, "/assets/");
                                if (!std::filesystem::exists(target) || std::filesystem::is_directory(target)) {
                                    // SPA client-side route fallback (/web, /login, /register, /settings, etc.)
                                    target = std::filesystem::path(static_dir) / "index.html";
                                    is_asset = false;
                                }
                                std::ifstream in(target, std::ios::binary);
                                if (!in) {
                                    std::string nf = "Not Found";
                                    std::string resp = "HTTP/1.1 404 Not Found\r\nContent-Type: text/plain\r\n" + sec_headers + "Connection: close\r\nContent-Length: " + std::to_string(nf.size()) + "\r\n\r\n" + nf;
                                    send_all(client_fd, resp.data(), resp.size());
                                } else {
                                    std::string fdata((std::istreambuf_iterator<char>(in)), std::istreambuf_iterator<char>());
                                    std::string mime = mime_for_path(target.string());
                                    std::string cc = is_asset ? "public, max-age=31536000, immutable" : "no-cache";
                                    std::string resp = "HTTP/1.1 200 OK\r\nContent-Type: " + mime + "\r\n" + sec_headers + "Cache-Control: " + cc + "\r\nConnection: close\r\nContent-Length: " + std::to_string(fdata.size()) + "\r\n\r\n";
                                    send_all(client_fd, resp.data(), resp.size());
                                    send_all(client_fd, fdata.data(), fdata.size());
                                }
                            }
                        } else {
                            std::string resp_body = handler(method, path, body);
                            std::string ctype = (!resp_body.empty() && resp_body[0] == '<')
                                ? "text/html; charset=utf-8"
                                : "application/json; charset=utf-8";
                            std::string resp =
                                "HTTP/1.1 200 OK\r\n"
                                "Content-Type: " + ctype + "\r\n" +
                                sec_headers +
                                "Connection: close\r\n"
                                "Content-Length: " + std::to_string(resp_body.size()) + "\r\n\r\n" + resp_body;
                            send_all(client_fd, resp.data(), resp.size());
                        }
                    }
                }
            }
#ifdef _WIN32
            closesocket(client_fd);
#else
            close(client_fd);
#endif
        }).detach();
    }
}

}  // namespace vphp
