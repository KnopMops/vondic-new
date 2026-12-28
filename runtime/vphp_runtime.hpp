#pragma once

#include <algorithm>
#include <cctype>
#include <chrono>
#include <condition_variable>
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
#include <queue>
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
        HANDLE hOut = GetStdHandle(STD_OUTPUT_HANDLE);
        if (hOut != INVALID_HANDLE_VALUE) {
            DWORD mode = 0;
            if (GetConsoleMode(hOut, &mode)) {
                SetConsoleMode(hOut, mode | 0x0004);  // ENABLE_VIRTUAL_TERMINAL_PROCESSING
            }
        }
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

// Exception & VPHP v0.5.0 standard library helpers
struct PhpException {
    std::string message;
};

inline std::string coalesce(const std::string& a, const std::string& b) {
    return a.empty() ? b : a;
}
inline int64_t coalesce(int64_t a, int64_t b) {
    return a == 0 ? b : a;
}
inline bool is_empty(const std::string& s) { return s.empty(); }
inline bool is_empty(int64_t v) { return v == 0; }
inline bool is_empty(bool v) { return !v; }
inline bool is_empty(const Array& a) { return a.entries.empty(); }

inline bool str_ends_with(const std::string& s, const std::string& suffix) {
    return s.size() >= suffix.size() && s.compare(s.size() - suffix.size(), suffix.size(), suffix) == 0;
}

inline int64_t strpos(const std::string& haystack, const std::string& needle) {
    auto pos = haystack.find(needle);
    return pos == std::string::npos ? -1 : static_cast<int64_t>(pos);
}

inline std::string substr(const std::string& s, int64_t start, int64_t len = -1) {
    if (start < 0) start = static_cast<int64_t>(s.size()) + start;
    if (start < 0) start = 0;
    if (static_cast<size_t>(start) >= s.size()) return "";
    if (len < 0) return s.substr(static_cast<size_t>(start));
    return s.substr(static_cast<size_t>(start), static_cast<size_t>(len));
}

inline Array explode(const std::string& sep, const std::string& s) {
    Array out;
    if (sep.empty()) { out.push(s); return out; }
    size_t pos = 0;
    while (pos <= s.size()) {
        auto next = s.find(sep, pos);
        if (next == std::string::npos) {
            out.push(s.substr(pos));
            break;
        }
        out.push(s.substr(pos, next - pos));
        pos = next + sep.size();
    }
    return out;
}

inline std::string implode(const std::string& glue, const Array& a) {
    std::string out;
    for (size_t i = 0; i < a.entries.size(); ++i) {
        if (i > 0) out += glue;
        out += a.entries[i].second;
    }
    return out;
}

inline bool array_has(const Array& a, const std::string& key) {
    for (const auto& [k, _] : a.entries) {
        if (k == key) return true;
    }
    return false;
}

inline Array array_keys(const Array& a) {
    Array out;
    for (const auto& [k, _] : a.entries) out.push(k);
    return out;
}

// XSS / HTML sanitization helpers
inline std::string htmlspecialchars(const std::string& s) {
    std::string out;
    out.reserve(s.size() + 8);
    for (char c : s) {
        switch (c) {
            case '&': out += "&amp;"; break;
            case '<': out += "&lt;"; break;
            case '>': out += "&gt;"; break;
            case '"': out += "&quot;"; break;
            case '\'': out += "&#39;"; break;
            default: out.push_back(c); break;
        }
    }
    return out;
}

inline std::string sanitize_text(const std::string& input) {
    std::string s;
    s.reserve(input.size());
    for (char c : input) {
        if (c != '\0') s.push_back(c);
    }
    // Strip dangerous XSS script/protocol patterns case-insensitively
    static const char* banned[] = {
        "<script", "</script", "<iframe", "</iframe", "<object", "<embed",
        "javascript:", "vbscript:", "data:text/html", "onerror=", "onload=", "onclick=", "onmouseover="
    };
    for (const char* pat : banned) {
        std::string p(pat);
        while (true) {
            std::string low = strtolower(s);
            auto pos = low.find(p);
            if (pos == std::string::npos) break;
            s.erase(pos, p.size());
        }
    }
    return s;
}

inline std::string safe_url(const std::string& raw) {
    std::string u = trim(sanitize_text(raw));
    if (u.empty()) return "";
    std::string low = strtolower(u);
    if (str_starts_with(low, "https://") || str_starts_with(low, "http://") || str_starts_with(low, "/media/")) {
        return u;
    }
    return "";
}

// ============================================================================
// Structured Configurable Console & File Logger (LOG_LEVEL, LOG_HTTP, LOG_COLOR, LOG_FILE)
// ============================================================================
inline int log_level_rank(const std::string& lvl) {
    std::string l = strtolower(trim(lvl));
    if (l == "debug") return 0;
    if (l == "info" || l.empty()) return 1;
    if (l == "warn" || l == "warning") return 2;
    if (l == "error") return 3;
    if (l == "security") return 3;
    if (l == "off" || l == "none") return 99;
    return 1;
}

inline std::string log_timestamp() {
    auto now = std::chrono::system_clock::now();
    std::time_t tt = std::chrono::system_clock::to_time_t(now);
    std::tm tm_buf{};
#ifdef _WIN32
    localtime_s(&tm_buf, &tt);
#else
    localtime_r(&tt, &tm_buf);
#endif
    char buf[32];
    std::strftime(buf, sizeof(buf), "%Y-%m-%d %H:%M:%S", &tm_buf);
    return std::string(buf);
}

inline void log_emit(const std::string& level, const std::string& color_code, const std::string& msg) {
    int configured = log_level_rank(env_get("LOG_LEVEL"));
    int cur = log_level_rank(level);
    if (level != "HTTP" && level != "SECURITY" && cur < configured) return;
    if (configured >= 99) return;

    static std::mutex log_mtx;
    std::lock_guard<std::mutex> lk(log_mtx);

    std::string ts = log_timestamp();
    std::string use_color_env = strtolower(env_get("LOG_COLOR"));
    bool use_color = (use_color_env != "false" && use_color_env != "0");

    if (use_color) {
        std::cout << "\033[90m[" << ts << "]\033[0m " << color_code << "[" << level << "]\033[0m " << msg << "\n" << std::flush;
    } else {
        std::cout << "[" << ts << "] [" << level << "] " << msg << "\n" << std::flush;
    }

    std::string log_file = env_get("LOG_FILE");
    if (!log_file.empty()) {
        std::filesystem::path lp(log_file);
        if (lp.has_parent_path()) {
            std::error_code ec;
            std::filesystem::create_directories(lp.parent_path(), ec);
        }
        std::ofstream f(log_file, std::ios::app);
        if (f) {
            f << "[" << ts << "] [" << level << "] " << msg << "\n";
        }
    }
}

inline void log_debug(const std::string& msg) { log_emit("DEBUG", "\033[90m", msg); }
inline void log_info(const std::string& msg) { log_emit("INFO", "\033[36m", msg); }
inline void log_warn(const std::string& msg) { log_emit("WARN", "\033[33m", msg); }
inline void log_error(const std::string& msg) { log_emit("ERROR", "\033[31m", msg); }
inline void log_security(const std::string& msg) { log_emit("SECURITY", "\033[91;1m", msg); }

inline void log_http(const std::string& method, const std::string& clean_path, int status, int64_t dur_ms, const std::string& ip) {
    std::string enabled = strtolower(env_get("LOG_HTTP"));
    if (enabled == "false" || enabled == "0") return;
    const char* col = (status >= 500) ? "\033[31m" : (status >= 400 ? "\033[33m" : "\033[32m");
    log_emit("HTTP", col, method + " " + clean_path + " -> " + std::to_string(status) + " (" + std::to_string(dur_ms) + "ms) ip=" + ip);
}

// ============================================================================
// Site-Only Private API Gate (Signed HMAC Token + Origin/Referer Allowlist)
// ============================================================================
inline std::string site_gate_secret() {
    std::string s = env_get("JWT_SECRET");
    if (s.empty()) s = "vondic_site_gate_default_key";
    return s + "|vondic_site_gate_v1";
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
    // Valid for 12 hours (allow slight 5m clock skew)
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

inline bool is_origin_allowed(const std::string& origin, const std::string& host_hdr) {
    if (origin.empty()) return false;
    std::string o = strtolower(trim(origin));
    if (!host_hdr.empty()) {
        std::string h = strtolower(trim(host_hdr));
        if (o == "http://" + h || o == "https://" + h) return true;
    }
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

// PHP-callable wrapper for PostgreSQL Extended Query ($1, $2, ... binary parameter binding)
inline std::string pg_exec_params(const std::string& sql, const Array& params) {
    std::vector<std::string> vec;
    vec.reserve(params.entries.size());
    for (const auto& [_, v] : params.entries) vec.push_back(v);
    return pg_query_params(sql, vec);
}

// Nested JSON dot-path reader (e.g. json_get_path(raw, "user.profile.name"))
inline std::string json_get_path(const std::string& json_str, const std::string& dot_path) {
    Array segs = explode(".", dot_path);
    std::string cur = json_str;
    for (const auto& [_, key] : segs.entries) {
        std::string needle = "\"" + key + "\"";
        auto pos = cur.find(needle);
        if (pos == std::string::npos) return "";
        pos = cur.find(':', pos + needle.size());
        if (pos == std::string::npos) return "";
        pos++;
        while (pos < cur.size() && std::isspace(static_cast<unsigned char>(cur[pos]))) pos++;
        if (pos >= cur.size()) return "";
        if (cur[pos] == '{' || cur[pos] == '[') {
            char open = cur[pos], close = (open == '{') ? '}' : ']';
            int depth = 0;
            bool in_str = false;
            size_t start = pos;
            for (size_t i = pos; i < cur.size(); ++i) {
                char c = cur[i];
                if (c == '"' && (i == 0 || cur[i - 1] != '\\')) in_str = !in_str;
                else if (!in_str) {
                    if (c == open) depth++;
                    else if (c == close && --depth == 0) {
                        cur = cur.substr(start, i - start + 1);
                        break;
                    }
                }
            }
        } else if (cur[pos] == '"') {
            std::string val;
            pos++;
            while (pos < cur.size() && cur[pos] != '"') {
                if (cur[pos] == '\\' && pos + 1 < cur.size()) {
                    pos++;
                    char e = cur[pos++];
                    if (e == 'n') val.push_back('\n');
                    else if (e == 'r') val.push_back('\r');
                    else if (e == 't') val.push_back('\t');
                    else val.push_back(e);
                } else {
                    val.push_back(cur[pos++]);
                }
            }
            cur = val;
        } else {
            size_t start = pos;
            while (pos < cur.size() && cur[pos] != ',' && cur[pos] != '}' && cur[pos] != ']' && !std::isspace(static_cast<unsigned char>(cur[pos]))) pos++;
            cur = cur.substr(start, pos - start);
        }
    }
    return cur;
}

// Fixed-size Worker Thread Pool (prevents unbounded thread creation under heavy traffic)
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
        std::cerr << "[vphp] Не удалось занять порт " << port << "\n";
        return;
    }
    listen(server_fd, 256);
    std::string static_dir = find_static_dir();
    size_t n_workers = 16;
    HttpThreadPool worker_pool(n_workers);
    log_info("Нативный HTTP-сервер запущен на http://127.0.0.1:" + std::to_string(port) + " (ThreadPool=" + std::to_string(n_workers) + ", Keep-Alive)");
    if (!static_dir.empty()) {
        log_info("Встроенная раздача фронтенда (SPA) активна из: " + static_dir);
    }
    std::string strict_cfg = strtolower(env_get("STRICT_SITE_API"));
    bool strict_site_api = (strict_cfg != "false" && strict_cfg != "0");
    log_info(std::string("Защита внутреннего API (только сайт Vondic): ") + (strict_site_api ? "ВКЛЮЧЕНА" : "выключена"));

    while (true) {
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

        bool queued = worker_pool.submit([client_fd, client_ip, port, static_dir, strict_site_api, handler]() {
            char buf[16384];
            std::string leftover;
            for (int ka_req = 0; ka_req < 64; ++ka_req) {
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
                bool is_upload = (method == "POST" && str_starts_with(path, "/api/media/upload"));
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

                std::string cors_hdr = origin_ok
                    ? ("Access-Control-Allow-Origin: " + eff_origin + "\r\nVary: Origin\r\n")
                    : "";
                std::string sec_headers =
                    cors_hdr +
                    "Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS\r\n"
                    "Access-Control-Allow-Headers: Content-Type, Authorization, X-Filename, X-Vondic-Client, X-Vondic-Gate\r\n"
                    "X-Content-Type-Options: nosniff\r\n"
                    "X-Frame-Options: DENY\r\n"
                    "Referrer-Policy: strict-origin-when-cross-origin\r\n"
                    "Permissions-Policy: camera=(self), microphone=(self), display-capture=(self)\r\n"
                    "X-XSS-Protection: 1; mode=block\r\n";

                std::string csp_header =
                    "Content-Security-Policy: default-src 'self'; script-src 'self'; "
                    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
                    "font-src 'self' https://fonts.gstatic.com; "
                    "img-src 'self' data: blob: https:; media-src 'self' blob: https:; "
                    "connect-src 'self' ws: wss: http://127.0.0.1:8080 http://127.0.0.1:8081 http://localhost:8080 http://localhost:8081 https://*.cloudpub.ru wss://*.cloudpub.ru; "
                    "frame-ancestors 'none'; base-uri 'self'; form-action 'self'\r\n";

                if (content_len > max_allowed) {
                    std::string err = R"json({"error":"file_too_large","message":"Превышен максимальный размер загрузки (максимум 10 МБ)"})json";
                    std::string resp =
                        "HTTP/1.1 413 Payload Too Large\r\n"
                        "Content-Type: application/json; charset=utf-8\r\n" +
                        sec_headers +
                        "Connection: close\r\n"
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
                if (raw.size() > total_msg_len) {
                    leftover = raw.substr(total_msg_len);
                }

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
                    std::string resp = "HTTP/1.1 204 No Content\r\n" + sec_headers + conn_resp_hdr + "Content-Length: 0\r\n\r\n";
                    send_all(client_fd, resp.data(), resp.size());
                } else if (method == "GET" && clean_p == "/api/csrf") {
                    if (strict_site_api && !origin_ok) {
                        log_security("Блокировка /api/csrf с недоверенного источника: ip=" + real_ip + " origin=" + eff_origin);
                        std::string err = R"({"error":"forbidden_origin","message":"Доступ разрешён только с сайта Vondic"})";
                        std::string resp = "HTTP/1.1 403 Forbidden\r\nContent-Type: application/json; charset=utf-8\r\n" + sec_headers + conn_resp_hdr + "Content-Length: " + std::to_string(err.size()) + "\r\n\r\n" + err;
                        send_all(client_fd, resp.data(), resp.size());
                        log_http(method, clean_p, 403, steady_ms() - req_start_ms, real_ip);
                    } else {
                        std::string gate = site_gate_issue();
                        std::string ok = "{\"gate\":\"" + gate + "\"}";
                        std::string resp = "HTTP/1.1 200 OK\r\nContent-Type: application/json; charset=utf-8\r\n" + sec_headers + "Cache-Control: no-store\r\n" + conn_resp_hdr + "Content-Length: " + std::to_string(ok.size()) + "\r\n\r\n" + ok;
                        send_all(client_fd, resp.data(), resp.size());
                        log_http(method, clean_p, 200, steady_ms() - req_start_ms, real_ip);
                    }
                } else if (strict_site_api && is_internal_protected_api(clean_p) &&
                           !(method == "GET" && clean_p == "/oauth/authorize") &&
                           (!origin_ok ||
                            extract_http_header(hdr_block, "x-vondic-client") != "vondic-web" ||
                            !site_gate_verify(extract_http_header(hdr_block, "x-vondic-gate")))) {
                    log_security("Прямой доступ к скрытому API заблокирован: " + method + " " + clean_p + " ip=" + real_ip + " origin=" + eff_origin);
                    std::string err = R"({"error":"forbidden_api_access","message":"Прямой доступ к внутреннему API запрещён. Используйте веб-интерфейс Vondic."})";
                    std::string resp = "HTTP/1.1 403 Forbidden\r\nContent-Type: application/json; charset=utf-8\r\n" + sec_headers + conn_resp_hdr + "Content-Length: " + std::to_string(err.size()) + "\r\n\r\n" + err;
                    send_all(client_fd, resp.data(), resp.size());
                    log_http(method, clean_p, 403, steady_ms() - req_start_ms, real_ip);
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
                        std::string resp = "HTTP/1.1 400 Bad Request\r\nContent-Type: application/json; charset=utf-8\r\n" + sec_headers + conn_resp_hdr + "Content-Length: " + std::to_string(err.size()) + "\r\n\r\n" + err;
                        send_all(client_fd, resp.data(), resp.size());
                        log_http(method, clean_p, 400, steady_ms() - req_start_ms, real_ip);
                    } else {
                        std::filesystem::create_directories("media");
                        std::string fname = gen_id("m") + "." + ext;
                        std::ofstream out("media/" + fname, std::ios::binary);
                        out.write(body.data(), static_cast<std::streamsize>(body.size()));
                        out.close();
                        std::string ok = "{\"url\":\"/media/" + fname + "\",\"type\":\"" + kind + "\",\"size\":" + std::to_string(body.size()) + "}";
                        std::string resp = "HTTP/1.1 200 OK\r\nContent-Type: application/json; charset=utf-8\r\n" + sec_headers + conn_resp_hdr + "Content-Length: " + std::to_string(ok.size()) + "\r\n\r\n" + ok;
                        send_all(client_fd, resp.data(), resp.size());
                        log_http(method, clean_p, 200, steady_ms() - req_start_ms, real_ip);
                    }
                } else if (method == "GET" && str_starts_with(clean_p, "/media/")) {
                    std::string fname = str_after(clean_p, "/media/");
                    bool safe = !fname.empty() && fname.find("..") == std::string::npos &&
                                fname.find('/') == std::string::npos && fname.find('\\') == std::string::npos;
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
                                std::string meta = "<meta name=\"vondic-gate\" content=\"" + site_gate_issue() + "\" />";
                                auto head_end = fdata.find("</head>");
                                if (head_end != std::string::npos) {
                                    fdata.insert(head_end, meta);
                                }
                            }
                            std::string cc = is_asset ? "public, max-age=31536000, immutable" : "no-cache";
                            std::string resp = "HTTP/1.1 200 OK\r\nContent-Type: " + mime + "\r\n" + csp_header + sec_headers + "Cache-Control: " + cc + "\r\n" + conn_resp_hdr + "Content-Length: " + std::to_string(fdata.size()) + "\r\n\r\n";
                            send_all(client_fd, resp.data(), resp.size());
                            send_all(client_fd, fdata.data(), fdata.size());
                            if (!is_asset) log_http(method, clean_p, 200, steady_ms() - req_start_ms, real_ip);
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
                        conn_resp_hdr +
                        "Content-Length: " + std::to_string(resp_body.size()) + "\r\n\r\n" + resp_body;
                    send_all(client_fd, resp.data(), resp.size());
                    log_http(method, clean_p, 200, steady_ms() - req_start_ms, real_ip);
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
}

}  // namespace vphp
