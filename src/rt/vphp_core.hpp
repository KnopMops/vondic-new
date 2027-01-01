#pragma once

#include <algorithm>
#include <array>
#include <atomic>
#include <cctype>
#include <chrono>
#include <condition_variable>
#include <csignal>
#include <cstdint>
#include <cstdlib>
#include <cstring>
#include <ctime>
#include <filesystem>
#include <fstream>
#include <functional>
#include <future>
#include <iomanip>
#include <iostream>
#include <memory>
#include <mutex>
#include <queue>
#include <random>
#include <regex>
#ifndef _WIN32
#include <openssl/evp.h>
#include <openssl/rand.h>
#include <openssl/ssl.h>
#include <openssl/err.h>
#endif
#ifdef VPHP_USE_SQLITE
#include <sqlite3.h>
#endif
#include <sstream>
#include <string>
#include <thread>
#include <unordered_map>
#include <utility>
#include <variant>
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
#include <sys/select.h>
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

struct PhpException {
    std::string message;
};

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

inline void sleep_ms(int64_t ms) {
    std::this_thread::sleep_for(std::chrono::milliseconds(ms));
}

inline int64_t to_int(const std::string& s) {
    if (s.empty()) return 0;
    try { return std::stoll(s); } catch (...) { return 0; }
}

inline std::string coalesce(const std::string& a, const std::string& b) { return a.empty() ? b : a; }
inline int64_t coalesce(int64_t a, int64_t b) { return a == 0 ? b : a; }
inline bool is_empty(const std::string& s) { return s.empty(); }
inline bool is_empty(int64_t v) { return v == 0; }
inline bool is_empty(bool v) { return !v; }
inline bool is_empty(const Array& a) { return a.entries.empty(); }

// String & Array Standard Library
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

inline bool str_ends_with(const std::string& s, const std::string& suffix) {
    return s.size() >= suffix.size() && s.compare(s.size() - suffix.size(), suffix.size(), suffix) == 0;
}

inline std::string str_after(const std::string& s, const std::string& prefix) {
    return str_starts_with(s, prefix) ? s.substr(prefix.size()) : "";
}

inline int64_t strpos(const std::string& haystack, const std::string& needle, int64_t offset = 0) {
    if (offset < 0) offset = 0;
    if (static_cast<size_t>(offset) > haystack.size()) return -1;
    auto pos = haystack.find(needle, static_cast<size_t>(offset));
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

template <typename Fn>
inline Array array_map(Fn&& fn, const Array& a) {
    Array out;
    for (const auto& [k, v] : a.entries) {
        out.set(k, to_string(fn(v)));
    }
    return out;
}

template <typename Fn>
inline Array array_filter(const Array& a, Fn&& fn) {
    Array out;
    for (const auto& [k, v] : a.entries) {
        if (fn(v)) out.push(v);
    }
    return out;
}

// Embedded .cfg & runtime .env configuration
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
    return to_int(cfg(key));
}

inline std::unordered_map<std::string, std::string>& env_store() {
    static std::unordered_map<std::string, std::string> s;
    return s;
}

inline void env_mount_entry(const std::string& key, const std::vector<uint8_t>& masked) {
    std::string val;
    val.reserve(masked.size());
    for (size_t i = 0; i < masked.size(); ++i) {
        uint8_t mask = static_cast<uint8_t>((0x5Au ^ ((i * 31u + 17u) & 0xFFu)) & 0xFFu);
        val.push_back(static_cast<char>(masked[i] ^ mask));
    }
    env_store()[key] = val;
}

inline bool env_load(const std::string& filepath) {
    std::ifstream in(filepath);
    if (!in && filepath == ".env") {
        in.open("../.env");
    }
    if (!in) return !env_store().empty();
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
    return to_int(env_get(key));
}

// IDs, Paths, JSON & XSS Sanitizers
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

// =============================================================================
// VPHP v1.2.0 KPHP-Grade Core Extensions:
// 1. Nested Array to_string & Recursive Value (`mixed`) + JSON parser/serializer
// 2. Binary & Byte Helpers (ord, chr, bin2hex, hex2bin, base64, SHA-1, HMAC-SHA1/256)
// 3. Thread-Local Request Memory Arena (O(1) reset per HTTP request)
// 4. Async Coroutine Futures (fork / wait / wait_all)
// 5. PHP Call Stack Traces, Crash Handler & Graceful Shutdown
// =============================================================================

inline std::string to_string(const Array& a) {
    return json_encode(a);
}

// Recursive dynamic Value (maps to PHP `mixed`)
struct Value {
    using Map = std::vector<std::pair<std::string, Value>>;
    std::variant<std::monostate, bool, int64_t, double, std::string, Map> data;
    bool is_list = false;

    Value() : data(std::monostate{}) {}
    Value(std::nullptr_t) : data(std::monostate{}) {}
    Value(bool b) : data(b) {}
    Value(int64_t v) : data(v) {}
    Value(int v) : data(static_cast<int64_t>(v)) {}
    Value(double d) : data(d) {}
    Value(const std::string& s) : data(s) {}
    Value(const char* s) : data(std::string(s)) {}
    Value(const Array& a) : data(Map{}), is_list(a.is_list) {
        auto& m = std::get<Map>(data);
        m.reserve(a.entries.size());
        for (const auto& [k, v] : a.entries) {
            m.emplace_back(k, Value(v));
        }
    }

    bool is_null() const { return std::holds_alternative<std::monostate>(data); }
    bool is_array() const { return std::holds_alternative<Map>(data); }

    std::string as_string() const {
        if (std::holds_alternative<std::monostate>(data)) return "";
        if (std::holds_alternative<bool>(data)) return std::get<bool>(data) ? "1" : "";
        if (std::holds_alternative<int64_t>(data)) return std::to_string(std::get<int64_t>(data));
        if (std::holds_alternative<double>(data)) return to_string(std::get<double>(data));
        if (std::holds_alternative<std::string>(data)) return std::get<std::string>(data);
        return to_json();
    }

    int64_t as_int() const {
        if (std::holds_alternative<int64_t>(data)) return std::get<int64_t>(data);
        if (std::holds_alternative<double>(data)) return static_cast<int64_t>(std::get<double>(data));
        if (std::holds_alternative<bool>(data)) return std::get<bool>(data) ? 1 : 0;
        if (std::holds_alternative<std::string>(data)) return to_int(std::get<std::string>(data));
        return 0;
    }

    void set(const std::string& key, const Value& val) {
        if (!std::holds_alternative<Map>(data)) {
            data = Map{};
            is_list = false;
        }
        auto& m = std::get<Map>(data);
        is_list = false;
        for (auto& [k, v] : m) {
            if (k == key) { v = val; return; }
        }
        m.emplace_back(key, val);
    }

    void push(const Value& val) {
        if (!std::holds_alternative<Map>(data)) {
            data = Map{};
            is_list = true;
        }
        auto& m = std::get<Map>(data);
        m.emplace_back(std::to_string(m.size()), val);
    }

    Value get(const std::string& key) const {
        if (!std::holds_alternative<Map>(data)) return Value();
        const auto& m = std::get<Map>(data);
        for (const auto& [k, v] : m) {
            if (k == key) return v;
        }
        return Value();
    }

    int64_t count() const {
        if (!std::holds_alternative<Map>(data)) return 0;
        return static_cast<int64_t>(std::get<Map>(data).size());
    }

    std::string to_json() const {
        if (std::holds_alternative<std::monostate>(data)) return "null";
        if (std::holds_alternative<bool>(data)) return std::get<bool>(data) ? "true" : "false";
        if (std::holds_alternative<int64_t>(data)) return std::to_string(std::get<int64_t>(data));
        if (std::holds_alternative<double>(data)) return to_string(std::get<double>(data));
        if (std::holds_alternative<std::string>(data)) return "\"" + json_escape(std::get<std::string>(data)) + "\"";
        const auto& m = std::get<Map>(data);
        if (is_list) {
            std::string out = "[";
            for (size_t i = 0; i < m.size(); ++i) {
                if (i > 0) out += ",";
                out += m[i].second.to_json();
            }
            out += "]";
            return out;
        }
        std::string out = "{";
        for (size_t i = 0; i < m.size(); ++i) {
            if (i > 0) out += ",";
            out += "\"" + json_escape(m[i].first) + "\":" + m[i].second.to_json();
        }
        out += "}";
        return out;
    }
};

inline std::string to_string(const Value& v) { return v.as_string(); }
inline bool is_empty(const Value& v) { return v.is_null() || v.as_string().empty(); }
inline std::string json_stringify(const Value& v) { return v.to_json(); }

inline Value json_parse(const std::string& s) {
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
    std::function<Value()> parse_val = [&]() -> Value {
        skip_ws();
        if (i >= n) return Value();
        char c = s[i];
        if (c == '"') return Value(read_str());
        if (c == '{') {
            i++;
            Value obj;
            obj.data = Value::Map{};
            obj.is_list = false;
            skip_ws();
            while (i < n && s[i] != '}') {
                std::string k = read_str();
                skip_ws();
                if (i < n && s[i] == ':') i++;
                obj.set(k, parse_val());
                skip_ws();
                if (i < n && s[i] == ',') { i++; skip_ws(); }
            }
            if (i < n && s[i] == '}') i++;
            return obj;
        }
        if (c == '[') {
            i++;
            Value arr;
            arr.data = Value::Map{};
            arr.is_list = true;
            skip_ws();
            while (i < n && s[i] != ']') {
                arr.push(parse_val());
                skip_ws();
                if (i < n && s[i] == ',') { i++; skip_ws(); }
            }
            if (i < n && s[i] == ']') i++;
            return arr;
        }
        if (s.compare(i, 4, "true") == 0) { i += 4; return Value(true); }
        if (s.compare(i, 5, "false") == 0) { i += 5; return Value(false); }
        if (s.compare(i, 4, "null") == 0) { i += 4; return Value(); }
        size_t start = i;
        bool is_flt = false;
        if (s[i] == '-') i++;
        while (i < n && (std::isdigit(static_cast<unsigned char>(s[i])) || s[i] == '.')) {
            if (s[i] == '.') is_flt = true;
            i++;
        }
        std::string num = s.substr(start, i - start);
        if (num.empty()) return Value();
        try {
            return is_flt ? Value(std::stod(num)) : Value(static_cast<int64_t>(std::stoll(num)));
        } catch (...) {
            return Value(num);
        }
    };
    return parse_val();
}

inline Value val_get(const Value& v, const std::string& key) { return v.get(key); }
inline std::string val_str(const Value& v) { return v.as_string(); }
inline int64_t val_int(const Value& v) { return v.as_int(); }

// ---- Byte & Binary Helpers (ord, chr, hex, base64, SHA-1, HMAC-SHA1/SHA256) ----
inline int64_t ord(const std::string& s) {
    return s.empty() ? 0 : static_cast<int64_t>(static_cast<unsigned char>(s[0]));
}

inline std::string chr(int64_t code) {
    return std::string(1, static_cast<char>(code & 0xFF));
}

inline std::string bin2hex(const std::string& bin) {
    static const char hex[] = "0123456789abcdef";
    std::string out;
    out.reserve(bin.size() * 2);
    for (unsigned char c : bin) {
        out.push_back(hex[(c >> 4) & 0xF]);
        out.push_back(hex[c & 0xF]);
    }
    return out;
}

inline std::string hex2bin(const std::string& hex) {
    auto hv = [](char c) -> int {
        if (c >= '0' && c <= '9') return c - '0';
        if (c >= 'a' && c <= 'f') return c - 'a' + 10;
        if (c >= 'A' && c <= 'F') return c - 'A' + 10;
        return -1;
    };
    std::string out;
    out.reserve(hex.size() / 2);
    for (size_t i = 0; i + 1 < hex.size(); i += 2) {
        int hi = hv(hex[i]), lo = hv(hex[i + 1]);
        if (hi < 0 || lo < 0) break;
        out.push_back(static_cast<char>((hi << 4) | lo));
    }
    return out;
}

inline std::string base64_encode(const std::string& in) {
    static const char* b64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    std::string out;
    out.reserve(((in.size() + 2) / 3) * 4);
    int val = 0, valb = -6;
    for (unsigned char c : in) {
        val = (val << 8) + c;
        valb += 8;
        while (valb >= 0) {
            out.push_back(b64[(val >> valb) & 0x3F]);
            valb -= 6;
        }
    }
    if (valb > -6) out.push_back(b64[((val << 8) >> (valb + 8)) & 0x3F]);
    while (out.size() % 4) out.push_back('=');
    return out;
}

inline std::string base64_decode(const std::string& in) {
    std::vector<int> T(256, -1);
    const char* b64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    for (int i = 0; i < 64; i++) T[static_cast<unsigned char>(b64[i])] = i;
    std::string out;
    int val = 0, valb = -8;
    for (unsigned char c : in) {
        if (T[c] == -1) break;
        val = (val << 6) + T[c];
        valb += 6;
        if (valb >= 0) {
            out.push_back(static_cast<char>((val >> valb) & 0xFF));
            valb -= 8;
        }
    }
    return out;
}

inline std::string base64url_encode(const std::string& in) {
    std::string s = base64_encode(in);
    for (char& c : s) {
        if (c == '+') c = '-';
        else if (c == '/') c = '_';
    }
    while (!s.empty() && s.back() == '=') s.pop_back();
    return s;
}

inline std::string base64url_decode(std::string in) {
    for (char& c : in) {
        if (c == '-') c = '+';
        else if (c == '_') c = '/';
    }
    while (in.size() % 4) in.push_back('=');
    return base64_decode(in);
}

inline std::string sha1_raw(const std::string& data) {
    uint32_t h0 = 0x67452301, h1 = 0xEFCDAB89, h2 = 0x98BADCFE, h3 = 0x10325476, h4 = 0xC3D2E1F0;
    std::vector<uint8_t> msg(data.begin(), data.end());
    uint64_t bit_len = static_cast<uint64_t>(msg.size()) * 8ULL;
    msg.push_back(0x80);
    while ((msg.size() % 64) != 56) msg.push_back(0x00);
    for (int i = 7; i >= 0; --i) msg.push_back(static_cast<uint8_t>((bit_len >> (i * 8)) & 0xFF));
    auto rotl = [](uint32_t x, uint32_t n) { return (x << n) | (x >> (32 - n)); };
    for (size_t off = 0; off < msg.size(); off += 64) {
        uint32_t w[80];
        for (int i = 0; i < 16; ++i) {
            w[i] = (static_cast<uint32_t>(msg[off + i * 4]) << 24) |
                   (static_cast<uint32_t>(msg[off + i * 4 + 1]) << 16) |
                   (static_cast<uint32_t>(msg[off + i * 4 + 2]) << 8) |
                   static_cast<uint32_t>(msg[off + i * 4 + 3]);
        }
        for (int i = 16; i < 80; ++i) w[i] = rotl(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1);
        uint32_t a = h0, b = h1, c = h2, d = h3, e = h4;
        for (int i = 0; i < 80; ++i) {
            uint32_t f, k;
            if (i < 20) { f = (b & c) | ((~b) & d); k = 0x5A827999; }
            else if (i < 40) { f = b ^ c ^ d; k = 0x6ED9EBA1; }
            else if (i < 60) { f = (b & c) | (b & d) | (c & d); k = 0x8F1BBCDC; }
            else { f = b ^ c ^ d; k = 0xCA62C1D6; }
            uint32_t tmp = rotl(a, 5) + f + e + k + w[i];
            e = d; d = c; c = rotl(b, 30); b = a; a = tmp;
        }
        h0 += a; h1 += b; h2 += c; h3 += d; h4 += e;
    }
    std::string out(20, '\0');
    uint32_t hs[5] = {h0, h1, h2, h3, h4};
    for (int i = 0; i < 5; ++i) {
        out[i * 4] = static_cast<char>((hs[i] >> 24) & 0xFF);
        out[i * 4 + 1] = static_cast<char>((hs[i] >> 16) & 0xFF);
        out[i * 4 + 2] = static_cast<char>((hs[i] >> 8) & 0xFF);
        out[i * 4 + 3] = static_cast<char>(hs[i] & 0xFF);
    }
    return out;
}

inline std::string sha1_hex(const std::string& data) { return bin2hex(sha1_raw(data)); }

inline std::string hmac_sha1_hex(const std::string& data, std::string key) {
    if (key.size() > 64) key = sha1_raw(key);
    key.resize(64, '\0');
    std::string o_pad(64, '\0'), i_pad(64, '\0');
    for (int i = 0; i < 64; ++i) {
        o_pad[i] = static_cast<char>(static_cast<unsigned char>(key[i]) ^ 0x5c);
        i_pad[i] = static_cast<char>(static_cast<unsigned char>(key[i]) ^ 0x36);
    }
    return bin2hex(sha1_raw(o_pad + sha1_raw(i_pad + data)));
}

// ---- Thread-Local Request Memory Arena (KPHP dl::Allocator pattern, O(1) reset) ----
class RequestArena {
    static constexpr size_t SLAB_SIZE = 4 * 1024 * 1024;  // 4 MB fast thread-local slab
    std::vector<uint8_t> slab_;
    std::vector<std::vector<uint8_t>> overflow_;
    size_t offset_ = 0;
    size_t peak_ = 0;

public:
    RequestArena() : slab_(SLAB_SIZE) {}

    void* alloc(size_t bytes, size_t align = 8) {
        size_t aligned = (offset_ + (align - 1)) & ~(align - 1);
        if (aligned + bytes <= slab_.size()) {
            void* p = slab_.data() + aligned;
            offset_ = aligned + bytes;
            if (offset_ > peak_) peak_ = offset_;
            return p;
        }
        overflow_.emplace_back(bytes);
        size_t total = offset_ + bytes;
        if (total > peak_) peak_ = total;
        return overflow_.back().data();
    }

    // O(1) reset at the end of every HTTP request — eliminates fragmentation & per-request leaks
    void reset() {
        offset_ = 0;
        if (!overflow_.empty()) overflow_.clear();
    }

    size_t used() const {
        size_t u = offset_;
        for (const auto& b : overflow_) u += b.size();
        return u;
    }

    size_t peak() const { return peak_; }
};

inline RequestArena& tls_arena() {
    thread_local RequestArena arena;
    return arena;
}

struct RequestArenaScope {
    RequestArenaScope() { tls_arena().reset(); }
    ~RequestArenaScope() { tls_arena().reset(); }
};

inline void arena_reset() { tls_arena().reset(); }
inline int64_t arena_used_bytes() { return static_cast<int64_t>(tls_arena().used()); }
inline int64_t arena_peak_bytes() { return static_cast<int64_t>(tls_arena().peak()); }
inline std::string arena_alloc_str(const std::string& s) {
    char* p = static_cast<char*>(tls_arena().alloc(s.size() + 1, 1));
    std::memcpy(p, s.data(), s.size());
    p[s.size()] = '\0';
    return std::string(p, s.size());
}

// ---- KPHP-Style Async Futures (`fork` / `wait` / `wait_all`) ----
class FutureRuntime {
    std::mutex mtx_;
    std::condition_variable cv_;
    std::queue<std::function<void()>> queue_;
    std::vector<std::thread> workers_;
    std::unordered_map<int64_t, std::shared_future<std::string>> futures_;
    int64_t next_id_ = 1;
    bool stopping_ = false;

public:
    FutureRuntime() {
        size_t n = std::max<size_t>(4, std::min<size_t>(16, std::thread::hardware_concurrency()));
        for (size_t i = 0; i < n; ++i) {
            workers_.emplace_back([this]() {
                while (true) {
                    std::function<void()> task;
                    {
                        std::unique_lock<std::mutex> lk(mtx_);
                        cv_.wait(lk, [this]() { return stopping_ || !queue_.empty(); });
                        if (stopping_ && queue_.empty()) return;
                        task = std::move(queue_.front());
                        queue_.pop();
                    }
                    try { task(); } catch (...) {}
                }
            });
        }
    }

    ~FutureRuntime() {
        {
            std::lock_guard<std::mutex> lk(mtx_);
            stopping_ = true;
        }
        cv_.notify_all();
        for (auto& t : workers_) {
            if (t.joinable()) t.join();
        }
    }

    int64_t spawn(std::function<std::string()> fn) {
        auto prom = std::make_shared<std::promise<std::string>>();
        std::shared_future<std::string> fut = prom->get_future().share();
        int64_t id = 0;
        {
            std::lock_guard<std::mutex> lk(mtx_);
            id = next_id_++;
            futures_[id] = fut;
            queue_.push([prom, f = std::move(fn)]() {
                RequestArenaScope _scope;
                try {
                    prom->set_value(f());
                } catch (const PhpException& e) {
                    prom->set_value(std::string("{\"error\":\"async_exception\",\"message\":\"") + json_escape(e.message) + "\"}");
                } catch (const std::exception& e) {
                    prom->set_value(std::string("{\"error\":\"async_exception\",\"message\":\"") + json_escape(e.what()) + "\"}");
                } catch (...) {
                    prom->set_value("{\"error\":\"async_exception\",\"message\":\"unknown\"}");
                }
            });
        }
        cv_.notify_one();
        return id;
    }

    std::string await(int64_t id) {
        std::shared_future<std::string> fut;
        {
            std::lock_guard<std::mutex> lk(mtx_);
            auto it = futures_.find(id);
            if (it == futures_.end()) return "";
            fut = it->second;
            futures_.erase(it);
        }
        return fut.get();
    }
};

inline FutureRuntime& future_runtime() {
    static FutureRuntime rt;
    return rt;
}

template <typename Fn>
inline int64_t fork_task(Fn&& fn) {
    return future_runtime().spawn([f = std::forward<Fn>(fn)]() -> std::string {
        return to_string(f());
    });
}

inline std::string wait(int64_t future_id) {
    return future_runtime().await(future_id);
}

inline Array wait_all(const Array& future_ids) {
    Array out;
    for (const auto& [k, v] : future_ids.entries) {
        out.set(k, future_runtime().await(to_int(v)));
    }
    return out;
}

// ---- PHP Call Stack Tracing, Crash Diagnostics & Graceful Shutdown ----
inline std::vector<const char*>& tls_call_stack() {
    thread_local std::vector<const char*> stack;
    return stack;
}

struct TraceFrame {
    explicit TraceFrame(const char* name) { tls_call_stack().push_back(name); }
    ~TraceFrame() {
        auto& s = tls_call_stack();
        if (!s.empty()) s.pop_back();
    }
};

inline std::string php_backtrace() {
    const auto& s = tls_call_stack();
    std::string out;
    for (size_t i = s.size(); i > 0; --i) {
        if (!out.empty()) out += " <- ";
        out += s[i - 1];
    }
    return out.empty() ? "<main>" : out;
}

inline std::atomic<bool>& shutdown_flag() {
    static std::atomic<bool> flag{false};
    return flag;
}

inline bool shutdown_requested() {
    return shutdown_flag().load(std::memory_order_relaxed);
}

inline void handle_graceful_signal(int sig) {
    shutdown_flag().store(true, std::memory_order_relaxed);
    std::cerr << "\n[vphp] Получен сигнал " << sig << " — выполняется graceful shutdown...\n" << std::flush;
}

inline void handle_fatal_signal(int sig) {
    std::cerr << "\n[vphp][CRASH] Фатальный сигнал " << sig << " | PHP стек: " << php_backtrace() << "\n" << std::flush;
    std::_Exit(128 + sig);
}

// ---- VPHP v1.3.0: ScopeGuard (finally), EnumCase, Closures/HOF & Regex Stdlib ----
template <typename F>
struct ScopeGuard {
    F fn;
    explicit ScopeGuard(F&& f) : fn(std::forward<F>(f)) {}
    ~ScopeGuard() { fn(); }
};

template <typename F>
inline ScopeGuard<F> make_scope_guard(F&& f) {
    return ScopeGuard<F>(std::forward<F>(f));
}

template <typename T>
struct EnumCase {
    std::string prop_name;
    T prop_value;
    const EnumCase* operator->() const { return this; }
    bool operator==(const EnumCase& o) const { return prop_name == o.prop_name && prop_value == o.prop_value; }
    bool operator!=(const EnumCase& o) const { return !(*this == o); }
    bool operator==(const T& v) const { return prop_value == v; }
    bool operator!=(const T& v) const { return prop_value != v; }
};

template <typename T>
inline std::string to_string(const EnumCase<T>& e) {
    return to_string(e.prop_value);
}

template <typename Fn, typename T>
inline auto array_reduce(const Array& arr, Fn&& fn, T initial) {
    auto acc = initial;
    for (const auto& [_, v] : arr.entries) {
        acc = fn(acc, v);
    }
    return acc;
}

inline bool array_key_exists(const std::string& key, const Array& arr) {
    for (const auto& [k, _] : arr.entries) {
        if (k == key) return true;
    }
    return false;
}

inline std::regex compile_php_regex(const std::string& php_pat) {
    if (php_pat.size() >= 2) {
        char delim = php_pat[0];
        auto last = php_pat.rfind(delim);
        if (last != std::string::npos && last > 0) {
            std::string body = php_pat.substr(1, last - 1);
            std::string flags = php_pat.substr(last + 1);
            auto syntax = std::regex::ECMAScript;
            if (flags.find('i') != std::string::npos) syntax |= std::regex::icase;
            return std::regex(body, syntax);
        }
    }
    return std::regex(php_pat, std::regex::ECMAScript);
}

inline int64_t preg_match(const std::string& pattern, const std::string& subject) {
    try {
        return std::regex_search(subject, compile_php_regex(pattern)) ? 1 : 0;
    } catch (...) {
        return 0;
    }
}

inline std::string preg_replace(const std::string& pattern, const std::string& replacement, const std::string& subject) {
    try {
        return std::regex_replace(subject, compile_php_regex(pattern), replacement);
    } catch (...) {
        return subject;
    }
}

template <typename A, typename B>
inline void assert_eq(const A& actual, const B& expected, const std::string& msg = "") {
    std::string sa = to_string(actual);
    std::string se = to_string(expected);
    if (sa != se) {
        throw PhpException((msg.empty() ? "Assertion failed" : msg) + ": expected '" + se + "', got '" + sa + "'");
    }
}

inline void assert_true(bool cond, const std::string& msg = "") {
    if (!cond) {
        throw PhpException(msg.empty() ? "Assertion failed: expected true" : msg);
    }
}

// ---- Standard PHP File & Directory I/O (v1.4.0) ----
inline bool file_exists(const std::string& path) {
    std::error_code ec;
    return std::filesystem::exists(path, ec);
}

inline bool is_dir(const std::string& path) {
    std::error_code ec;
    return std::filesystem::is_directory(path, ec);
}

inline bool mkdir_p(const std::string& path) {
    std::error_code ec;
    return std::filesystem::create_directories(path, ec) || std::filesystem::is_directory(path, ec);
}

inline bool unlink(const std::string& path) {
    std::error_code ec;
    return std::filesystem::remove(path, ec);
}

inline std::string file_get_contents(const std::string& path) {
    std::ifstream in(path, std::ios::binary);
    if (!in.is_open()) return "";
    std::ostringstream ss;
    ss << in.rdbuf();
    return ss.str();
}

inline int64_t file_put_contents(const std::string& path, const std::string& data) {
    std::error_code ec;
    auto p = std::filesystem::path(path);
    if (p.has_parent_path()) std::filesystem::create_directories(p.parent_path(), ec);
    std::ofstream out(path, std::ios::binary | std::ios::trunc);
    if (!out.is_open()) return -1;
    out.write(data.data(), static_cast<std::streamsize>(data.size()));
    return static_cast<int64_t>(data.size());
}

// ---- VPHP v1.5.0: Zero-Dependency RFC 1951/1952 Gzip (LZ77 + Fixed/Dynamic Huffman + CRC32) ----
inline uint32_t crc32_bytes(const uint8_t* data, size_t len) {
    static const auto table = []() {
        std::array<uint32_t, 256> t{};
        for (uint32_t i = 0; i < 256; ++i) {
            uint32_t c = i;
            for (int k = 0; k < 8; ++k) c = (c & 1) ? (0xEDB88320U ^ (c >> 1)) : (c >> 1);
            t[i] = c;
        }
        return t;
    }();
    uint32_t crc = 0xFFFFFFFFU;
    for (size_t i = 0; i < len; ++i) crc = table[(crc ^ data[i]) & 0xFFU] ^ (crc >> 8);
    return crc ^ 0xFFFFFFFFU;
}

inline std::string gzip_compress(const std::string& input) {
    struct BitWriter {
        std::string out;
        uint32_t bitbuf = 0;
        int bitcnt = 0;
        void put_bits(uint32_t val, int n) {
            bitbuf |= (val << bitcnt);
            bitcnt += n;
            while (bitcnt >= 8) {
                out.push_back(static_cast<char>(bitbuf & 0xFFU));
                bitbuf >>= 8;
                bitcnt -= 8;
            }
        }
        void put_huff(uint32_t code, int bits) {
            uint32_t rev = 0;
            for (int i = 0; i < bits; ++i) rev = (rev << 1) | ((code >> i) & 1U);
            put_bits(rev, bits);
        }
        void emit_lit(uint32_t sym) {
            if (sym <= 143) put_huff(0x30U + sym, 8);
            else if (sym <= 255) put_huff(0x190U + (sym - 144), 9);
            else if (sym <= 279) put_huff(sym - 256, 7);
            else put_huff(0xC0U + (sym - 280), 8);
        }
        void flush() {
            if (bitcnt > 0) {
                out.push_back(static_cast<char>(bitbuf & 0xFFU));
                bitbuf = 0;
                bitcnt = 0;
            }
        }
    };

    static constexpr uint16_t LEN_BASE[29] = {
        3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258
    };
    static constexpr uint8_t LEN_EXTRA[29] = {
        0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0
    };
    static constexpr uint16_t DIST_BASE[30] = {
        1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,
        1025,1537,2049,3073,4097,6145,8193,12289,16385,24577
    };
    static constexpr uint8_t DIST_EXTRA[30] = {
        0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13
    };

    BitWriter bw;
    bw.out.reserve(input.size() / 2 + 32);
    // RFC 1952 Gzip header (10 bytes)
    const unsigned char hdr[10] = {0x1F, 0x8B, 0x08, 0x00, 0, 0, 0, 0, 0x00, 0xFF};
    bw.out.append(reinterpret_cast<const char*>(hdr), 10);

    // BFINAL=1, BTYPE=01 (Fixed Huffman)
    bw.put_bits(1, 1);
    bw.put_bits(1, 2);

    const uint8_t* src = reinterpret_cast<const uint8_t*>(input.data());
    const size_t n = input.size();
    constexpr size_t HASH_SIZE = 16384;
    std::vector<int32_t> head(HASH_SIZE, -1);

    auto hash3 = [&](size_t i) -> size_t {
        return ((uint32_t(src[i]) << 10) ^ (uint32_t(src[i + 1]) << 5) ^ uint32_t(src[i + 2])) & (HASH_SIZE - 1);
    };

    size_t i = 0;
    while (i < n) {
        size_t best_len = 0;
        size_t best_dist = 0;
        if (i + 3 <= n) {
            size_t h = hash3(i);
            int32_t prev = head[h];
            head[h] = static_cast<int32_t>(i);
            if (prev >= 0 && i > static_cast<size_t>(prev) && (i - static_cast<size_t>(prev)) <= 32768) {
                size_t dist = i - static_cast<size_t>(prev);
                size_t max_l = std::min<size_t>(258, n - i);
                size_t l = 0;
                while (l < max_l && src[static_cast<size_t>(prev) + l] == src[i + l]) l++;
                if (l >= 3) {
                    best_len = l;
                    best_dist = dist;
                }
            }
        }
        if (best_len >= 3) {
            int lc = 0;
            while (lc < 28 && best_len >= LEN_BASE[lc + 1]) lc++;
            bw.emit_lit(257 + static_cast<uint32_t>(lc));
            if (LEN_EXTRA[lc] > 0) bw.put_bits(static_cast<uint32_t>(best_len - LEN_BASE[lc]), LEN_EXTRA[lc]);

            int dc = 0;
            while (dc < 29 && best_dist >= DIST_BASE[dc + 1]) dc++;
            bw.put_huff(static_cast<uint32_t>(dc), 5);
            if (DIST_EXTRA[dc] > 0) bw.put_bits(static_cast<uint32_t>(best_dist - DIST_BASE[dc]), DIST_EXTRA[dc]);

            size_t end_i = i + best_len;
            for (size_t k = i + 1; k < end_i && k + 3 <= n; ++k) {
                head[hash3(k)] = static_cast<int32_t>(k);
            }
            i = end_i;
        } else {
            bw.emit_lit(src[i]);
            i++;
        }
    }
    bw.emit_lit(256); // End-of-block
    bw.flush();

    uint32_t crc = crc32_bytes(src, n);
    uint32_t isize = static_cast<uint32_t>(n & 0xFFFFFFFFU);
    for (int k = 0; k < 4; ++k) bw.out.push_back(static_cast<char>((crc >> (k * 8)) & 0xFFU));
    for (int k = 0; k < 4; ++k) bw.out.push_back(static_cast<char>((isize >> (k * 8)) & 0xFFU));
    return bw.out;
}

inline std::string gzip_decompress(const std::string& gz) {
    if (gz.size() < 18) return "";
    const uint8_t* p = reinterpret_cast<const uint8_t*>(gz.data());
    if (p[0] != 0x1F || p[1] != 0x8B || p[2] != 0x08) return "";
    uint8_t flg = p[3];
    size_t pos = 10;
    if (flg & 0x04) {
        if (pos + 2 > gz.size()) return "";
        uint16_t xlen = static_cast<uint16_t>(p[pos] | (p[pos + 1] << 8));
        pos += 2 + xlen;
    }
    if (flg & 0x08) { while (pos < gz.size() && p[pos] != 0) pos++; pos++; }
    if (flg & 0x10) { while (pos < gz.size() && p[pos] != 0) pos++; pos++; }
    if (flg & 0x02) pos += 2;
    if (pos + 8 > gz.size()) return "";

    size_t data_end = gz.size() - 8;
    uint32_t bitbuf = 0;
    int bitcnt = 0;
    auto need_bits = [&](int n) -> bool {
        while (bitcnt < n) {
            if (pos >= data_end) return false;
            bitbuf |= static_cast<uint32_t>(p[pos++]) << bitcnt;
            bitcnt += 8;
        }
        return true;
    };
    auto get_bits = [&](int n) -> uint32_t {
        if (n == 0) return 0;
        if (!need_bits(n)) return 0;
        uint32_t v = bitbuf & ((1U << n) - 1U);
        bitbuf >>= n;
        bitcnt -= n;
        return v;
    };

    struct HuffTree {
        std::array<int, 16> count{};
        std::vector<int> symbol;
        void build(const std::vector<int>& lengths) {
            count.fill(0);
            for (int l : lengths) if (l > 0 && l < 16) count[l]++;
            std::array<int, 16> offs{};
            for (int i = 1; i < 15; ++i) offs[i + 1] = offs[i] + count[i];
            symbol.assign(lengths.size(), 0);
            for (size_t s = 0; s < lengths.size(); ++s) {
                int l = lengths[s];
                if (l > 0 && l < 16) symbol[offs[l]++] = static_cast<int>(s);
            }
        }
    };
    auto decode_sym = [&](const HuffTree& t) -> int {
        int code = 0, first = 0, index = 0;
        for (int len = 1; len <= 15; ++len) {
            code |= static_cast<int>(get_bits(1));
            int c = t.count[len];
            if (code - c < first) return t.symbol[static_cast<size_t>(index + (code - first))];
            index += c;
            first = (first + c) << 1;
            code <<= 1;
        }
        return -1;
    };

    static constexpr uint16_t LEN_BASE[29] = {
        3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258
    };
    static constexpr uint8_t LEN_EXTRA[29] = {
        0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0
    };
    static constexpr uint16_t DIST_BASE[30] = {
        1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,
        1025,1537,2049,3073,4097,6145,8193,12289,16385,24577
    };
    static constexpr uint8_t DIST_EXTRA[30] = {
        0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13
    };

    std::string out;
    bool bfinal = false;
    while (!bfinal) {
        if (!need_bits(3)) return "";
        bfinal = get_bits(1) != 0;
        uint32_t btype = get_bits(2);
        if (btype == 0) {
            bitbuf = 0; bitcnt = 0;
            if (pos + 4 > data_end) return "";
            uint16_t len = static_cast<uint16_t>(p[pos] | (p[pos + 1] << 8));
            pos += 4;
            if (pos + len > data_end) return "";
            out.append(reinterpret_cast<const char*>(p + pos), len);
            pos += len;
        } else if (btype == 1 || btype == 2) {
            HuffTree lit_tree, dist_tree;
            if (btype == 1) {
                std::vector<int> ll(288);
                for (int i = 0; i <= 143; ++i) ll[i] = 8;
                for (int i = 144; i <= 255; ++i) ll[i] = 9;
                for (int i = 256; i <= 279; ++i) ll[i] = 7;
                for (int i = 280; i <= 287; ++i) ll[i] = 8;
                lit_tree.build(ll);
                dist_tree.build(std::vector<int>(30, 5));
            } else {
                int hlit = static_cast<int>(get_bits(5)) + 257;
                int hdist = static_cast<int>(get_bits(5)) + 1;
                int hclen = static_cast<int>(get_bits(4)) + 4;
                static constexpr int ORDER[19] = {16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15};
                std::vector<int> clens(19, 0);
                for (int i = 0; i < hclen; ++i) clens[ORDER[i]] = static_cast<int>(get_bits(3));
                HuffTree cl_tree;
                cl_tree.build(clens);
                std::vector<int> all_lens;
                all_lens.reserve(static_cast<size_t>(hlit + hdist));
                while (static_cast<int>(all_lens.size()) < hlit + hdist) {
                    int sym = decode_sym(cl_tree);
                    if (sym < 0) return "";
                    if (sym < 16) all_lens.push_back(sym);
                    else if (sym == 16) {
                        int rep = static_cast<int>(get_bits(2)) + 3;
                        int prev = all_lens.empty() ? 0 : all_lens.back();
                        for (int r = 0; r < rep; ++r) all_lens.push_back(prev);
                    } else if (sym == 17) {
                        int rep = static_cast<int>(get_bits(3)) + 3;
                        for (int r = 0; r < rep; ++r) all_lens.push_back(0);
                    } else {
                        int rep = static_cast<int>(get_bits(7)) + 11;
                        for (int r = 0; r < rep; ++r) all_lens.push_back(0);
                    }
                }
                lit_tree.build(std::vector<int>(all_lens.begin(), all_lens.begin() + hlit));
                dist_tree.build(std::vector<int>(all_lens.begin() + hlit, all_lens.end()));
            }
            while (true) {
                int sym = decode_sym(lit_tree);
                if (sym < 0) return "";
                if (sym < 256) {
                    out.push_back(static_cast<char>(sym));
                } else if (sym == 256) {
                    break;
                } else {
                    int lc = sym - 257;
                    if (lc < 0 || lc >= 29) return "";
                    size_t length = LEN_BASE[lc] + get_bits(LEN_EXTRA[lc]);
                    int dc = decode_sym(dist_tree);
                    if (dc < 0 || dc >= 30) return "";
                    size_t dist = DIST_BASE[dc] + get_bits(DIST_EXTRA[dc]);
                    if (dist == 0 || dist > out.size()) return "";
                    for (size_t k = 0; k < length; ++k) out.push_back(out[out.size() - dist]);
                }
            }
        } else {
            return "";
        }
    }

    uint32_t expected_crc = static_cast<uint32_t>(p[data_end]) |
                            (static_cast<uint32_t>(p[data_end + 1]) << 8) |
                            (static_cast<uint32_t>(p[data_end + 2]) << 16) |
                            (static_cast<uint32_t>(p[data_end + 3]) << 24);
    uint32_t actual_crc = crc32_bytes(reinterpret_cast<const uint8_t*>(out.data()), out.size());
    if (actual_crc != expected_crc) return "";
    return out;
}

// ---- VPHP v1.5.0: Prometheus Metrics Registry (Counters, Gauges, Latency Summaries) ----
inline int64_t core_steady_ms() {
    return std::chrono::duration_cast<std::chrono::milliseconds>(
        std::chrono::steady_clock::now().time_since_epoch()
    ).count();
}

struct MetricsRegistry {
    std::mutex mu;
    int64_t start_ms = core_steady_ms();
    std::atomic<int64_t> http_requests{0};
    std::atomic<int64_t> http_errors{0};
    std::atomic<int64_t> http_active{0};
    std::atomic<int64_t> http_duration_ms_sum{0};
    std::atomic<int64_t> http_gzip_saved_bytes{0};
    std::unordered_map<std::string, int64_t> counters;
    std::unordered_map<std::string, double> gauges;
    std::unordered_map<std::string, std::pair<double, int64_t>> summaries;
};

inline MetricsRegistry& metrics_registry() {
    static MetricsRegistry reg;
    return reg;
}

inline std::string metrics_clean_name(const std::string& name) {
    std::string out;
    out.reserve(name.size());
    for (char c : name) {
        if (std::isalnum(static_cast<unsigned char>(c)) || c == '_' || c == ':') out.push_back(c);
        else out.push_back('_');
    }
    return out.empty() ? "vphp_custom" : out;
}

inline void metrics_inc(const std::string& name, int64_t delta = 1) {
    auto& r = metrics_registry();
    std::lock_guard<std::mutex> lk(r.mu);
    r.counters[metrics_clean_name(name)] += delta;
}

inline void metrics_gauge(const std::string& name, double val) {
    auto& r = metrics_registry();
    std::lock_guard<std::mutex> lk(r.mu);
    r.gauges[metrics_clean_name(name)] = val;
}

inline void metrics_observe_ms(const std::string& name, double ms) {
    auto& r = metrics_registry();
    std::lock_guard<std::mutex> lk(r.mu);
    auto& p = r.summaries[metrics_clean_name(name)];
    p.first += ms;
    p.second += 1;
}

inline std::string metrics_export_prometheus() {
    auto& r = metrics_registry();
    std::ostringstream ss;
    int64_t uptime_sec = std::max<int64_t>(0, (core_steady_ms() - r.start_ms) / 1000);
    ss << "# HELP vphp_uptime_seconds Process uptime in seconds\n"
       << "# TYPE vphp_uptime_seconds gauge\n"
       << "vphp_uptime_seconds " << uptime_sec << "\n"
       << "# HELP vphp_http_requests_total Total HTTP requests handled\n"
       << "# TYPE vphp_http_requests_total counter\n"
       << "vphp_http_requests_total " << r.http_requests.load() << "\n"
       << "# HELP vphp_http_errors_total Total HTTP 5xx errors\n"
       << "# TYPE vphp_http_errors_total counter\n"
       << "vphp_http_errors_total " << r.http_errors.load() << "\n"
       << "# HELP vphp_http_active_connections Current active HTTP connections\n"
       << "# TYPE vphp_http_active_connections gauge\n"
       << "vphp_http_active_connections " << r.http_active.load() << "\n"
       << "# HELP vphp_http_request_duration_ms_sum Sum of HTTP request durations in ms\n"
       << "# TYPE vphp_http_request_duration_ms_sum counter\n"
       << "vphp_http_request_duration_ms_sum " << r.http_duration_ms_sum.load() << "\n"
       << "# HELP vphp_http_gzip_saved_bytes_total Total response bytes saved by Gzip compression\n"
       << "# TYPE vphp_http_gzip_saved_bytes_total counter\n"
       << "vphp_http_gzip_saved_bytes_total " << r.http_gzip_saved_bytes.load() << "\n";

    std::lock_guard<std::mutex> lk(r.mu);
    for (const auto& [k, v] : r.counters) {
        ss << "# TYPE " << k << " counter\n" << k << " " << v << "\n";
    }
    for (const auto& [k, v] : r.gauges) {
        ss << "# TYPE " << k << " gauge\n" << k << " " << v << "\n";
    }
    for (const auto& [k, p] : r.summaries) {
        ss << "# TYPE " << k << " summary\n"
           << k << "_sum " << p.first << "\n"
           << k << "_count " << p.second << "\n";
    }
    return ss.str();
}

// ---- VPHP v1.5.0: SSE, Streaming & Custom HTTP Response Builders ----
inline std::string sse_event(const std::string& event, const std::string& data, const std::string& id = "") {
    std::string out;
    if (!id.empty()) out += "id: " + id + "\n";
    if (!event.empty()) out += "event: " + event + "\n";
    size_t pos = 0;
    while (pos <= data.size()) {
        auto nl = data.find('\n', pos);
        if (nl == std::string::npos) {
            out += "data: " + data.substr(pos) + "\n";
            break;
        }
        out += "data: " + data.substr(pos, nl - pos) + "\n";
        pos = nl + 1;
    }
    out += "\n";
    return out;
}

inline std::string sse_response(const std::string& events_payload) {
    return std::string("\x01VPHP_SSE\x01") + events_payload;
}

inline std::string stream_response(const Array& chunks, const std::string& content_type = "text/plain; charset=utf-8") {
    std::string out = std::string("\x01VPHP_STREAM\x01") + content_type + "\x01";
    for (const auto& [_, c] : chunks.entries) {
        out += std::to_string(c.size()) + "\x02" + c;
    }
    return out;
}

inline std::string http_response(int64_t status_code, const std::string& content_type, const std::string& body) {
    return std::string("\x01VPHP_RESP\x01") + std::to_string(status_code) + "\x01" + content_type + "\x01" + body;
}

// ---- Standard PHP Scalar Cast & Math Helpers ----
template <typename T>
inline std::string strval(const T& v) { return to_string(v); }
inline int64_t intval(int64_t v) { return v; }
inline int64_t intval(int v) { return static_cast<int64_t>(v); }
inline int64_t intval(double v) { return static_cast<int64_t>(v); }
template <typename T>
inline int64_t intval(const T& v) { return to_int(v); }
template <typename T>
inline double floatval(const T& v) { return std::stod(to_string(v)); }
template <typename T>
inline bool boolval(const T& v) { return !is_empty(v); }
inline int64_t intdiv(int64_t a, int64_t b) { return b == 0 ? 0 : (a / b); }

inline void install_runtime_guards() {
    std::signal(SIGINT, handle_graceful_signal);
    std::signal(SIGTERM, handle_graceful_signal);
    std::signal(SIGSEGV, handle_fatal_signal);
    std::signal(SIGABRT, handle_fatal_signal);
    std::signal(SIGFPE, handle_fatal_signal);
}

}  // namespace vphp
