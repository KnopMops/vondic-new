#pragma once

#include "vphp_core.hpp"

namespace vphp {

// ============================================================================
// Structured Configurable Console & File Logger (LOG_LEVEL, LOG_HTTP, LOG_COLOR, LOG_FILE)
// ============================================================================
inline int log_level_rank(const std::string& lvl) {
    std::string l = strtolower(trim(lvl));
    if (l == "debug") return 0;
    if (l == "info" || l.empty()) return 1;
    if (l == "warn" || l == "warning") return 2;
    if (l == "error" || l == "security") return 3;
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

}  // namespace vphp
