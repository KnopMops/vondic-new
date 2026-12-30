#pragma once

#include <algorithm>
#include <cctype>
#include <chrono>
#include <condition_variable>
#include <csignal>
#include <cstdint>
#include <cstdlib>
#include <ctime>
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

}  // namespace vphp
