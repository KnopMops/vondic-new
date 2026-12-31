#pragma once

namespace vphp {

// =============================================================================
// VPHP v1.4.0 Native Zero-Dependency Redis RESP2/RESP3 TCP Client
// =============================================================================

struct RedisRespValue {
    char kind = '+';  // '+', '-', ':', '$', '*', '_' (null)
    std::string str;
    int64_t num = 0;
    std::vector<RedisRespValue> items;
};

inline std::string redis_encode_command(const std::vector<std::string>& args) {
    std::string out = "*" + std::to_string(args.size()) + "\r\n";
    for (const auto& a : args) {
        out += "$" + std::to_string(a.size()) + "\r\n";
        out += a;
        out += "\r\n";
    }
    return out;
}

inline bool redis_parse_resp_buf(const std::string& buf, size_t& pos, RedisRespValue& out) {
    if (pos >= buf.size()) return false;
    char prefix = buf[pos++];
    auto read_line = [&](std::string& line) -> bool {
        auto crlf = buf.find("\r\n", pos);
        if (crlf == std::string::npos) return false;
        line = buf.substr(pos, crlf - pos);
        pos = crlf + 2;
        return true;
    };
    if (prefix == '+' || prefix == '-') {
        out.kind = prefix;
        return read_line(out.str);
    }
    if (prefix == ':') {
        std::string line;
        if (!read_line(line)) return false;
        out.kind = ':';
        out.num = to_int(line);
        out.str = line;
        return true;
    }
    if (prefix == '_') {
        std::string line;
        if (!read_line(line)) return false;
        out.kind = '_';
        out.str.clear();
        return true;
    }
    if (prefix == '$') {
        std::string line;
        if (!read_line(line)) return false;
        int64_t len = to_int(line);
        if (len < 0) {
            out.kind = '_';
            out.str.clear();
            return true;
        }
        size_t ulen = static_cast<size_t>(len);
        if (pos + ulen + 2 > buf.size()) return false;
        out.kind = '$';
        out.str = buf.substr(pos, ulen);
        pos += ulen + 2;
        return true;
    }
    if (prefix == '*') {
        std::string line;
        if (!read_line(line)) return false;
        int64_t cnt = to_int(line);
        if (cnt < 0) {
            out.kind = '_';
            return true;
        }
        out.kind = '*';
        out.items.clear();
        for (int64_t i = 0; i < cnt; ++i) {
            RedisRespValue elem;
            if (!redis_parse_resp_buf(buf, pos, elem)) return false;
            out.items.push_back(std::move(elem));
        }
        return true;
    }
    return false;
}

inline std::string redis_resp_to_string(const RedisRespValue& v) {
    if (v.kind == '_') return "";
    if (v.kind == ':') return std::to_string(v.num);
    if (v.kind == '+' || v.kind == '$' || v.kind == '-') return v.str;
    if (v.kind == '*') {
        Array arr;
        arr.is_list = true;
        for (const auto& it : v.items) arr.push(redis_resp_to_string(it));
        return json_encode(arr);
    }
    return "";
}

class RedisClient {
    std::mutex mu_;
    std::string host_ = "127.0.0.1";
    int port_ = 6379;
    std::string password_;
    int db_ = 0;
#ifdef _WIN32
    SOCKET sock_ = INVALID_SOCKET;
#else
    int sock_ = -1;
#endif

    void close_locked() {
#ifdef _WIN32
        if (sock_ != INVALID_SOCKET) {
            closesocket(sock_);
            sock_ = INVALID_SOCKET;
        }
#else
        if (sock_ >= 0) {
            ::close(sock_);
            sock_ = -1;
        }
#endif
    }

    bool is_open_locked() const {
#ifdef _WIN32
        return sock_ != INVALID_SOCKET;
#else
        return sock_ >= 0;
#endif
    }

    bool open_socket_locked() {
        close_locked();
#ifdef _WIN32
        static bool wsa_done = []() {
            WSADATA w;
            return WSAStartup(MAKEWORD(2, 2), &w) == 0;
        }();
        (void)wsa_done;
#endif
        struct addrinfo hints{}, *res = nullptr;
        hints.ai_family = AF_UNSPEC;
        hints.ai_socktype = SOCK_STREAM;
        std::string port_str = std::to_string(port_);
        if (getaddrinfo(host_.c_str(), port_str.c_str(), &hints, &res) != 0 || !res) {
            return false;
        }
        bool ok = false;
        for (auto* p = res; p != nullptr; p = p->ai_next) {
            auto fd = socket(p->ai_family, p->ai_socktype, p->ai_protocol);
#ifdef _WIN32
            if (fd == INVALID_SOCKET) continue;
            DWORD tv = 4000;
            setsockopt(fd, SOL_SOCKET, SO_RCVTIMEO, reinterpret_cast<const char*>(&tv), sizeof(tv));
            setsockopt(fd, SOL_SOCKET, SO_SNDTIMEO, reinterpret_cast<const char*>(&tv), sizeof(tv));
            if (::connect(fd, p->ai_addr, static_cast<int>(p->ai_addrlen)) == 0) {
                sock_ = fd;
                ok = true;
                break;
            }
            closesocket(fd);
#else
            if (fd < 0) continue;
            struct timeval tv{4, 0};
            setsockopt(fd, SOL_SOCKET, SO_RCVTIMEO, &tv, sizeof(tv));
            setsockopt(fd, SOL_SOCKET, SO_SNDTIMEO, &tv, sizeof(tv));
            if (::connect(fd, p->ai_addr, p->ai_addrlen) == 0) {
                sock_ = fd;
                ok = true;
                break;
            }
            ::close(fd);
#endif
        }
        freeaddrinfo(res);
        if (!ok) return false;

        if (!password_.empty()) {
            RedisRespValue r;
            if (!exec_locked({"AUTH", password_}, r) || r.kind == '-') {
                close_locked();
                return false;
            }
        }
        if (db_ > 0) {
            RedisRespValue r;
            if (!exec_locked({"SELECT", std::to_string(db_)}, r) || r.kind == '-') {
                close_locked();
                return false;
            }
        }
        return true;
    }

    bool exec_locked(const std::vector<std::string>& args, RedisRespValue& out) {
        if (!is_open_locked()) return false;
        std::string wire = redis_encode_command(args);
        size_t sent = 0;
        while (sent < wire.size()) {
            auto n = ::send(sock_, wire.data() + sent, static_cast<int>(wire.size() - sent), 0);
            if (n <= 0) {
                close_locked();
                return false;
            }
            sent += static_cast<size_t>(n);
        }
        std::string buf;
        char chunk[4096];
        while (true) {
            size_t pos = 0;
            if (!buf.empty() && redis_parse_resp_buf(buf, pos, out)) {
                return true;
            }
            auto n = ::recv(sock_, chunk, sizeof(chunk), 0);
            if (n <= 0) {
                close_locked();
                return false;
            }
            buf.append(chunk, static_cast<size_t>(n));
            if (buf.size() > 8 * 1024 * 1024) {
                close_locked();
                return false;
            }
        }
    }

public:
    bool connect(const std::string& host, int port, const std::string& password, int db) {
        std::lock_guard<std::mutex> lk(mu_);
        host_ = host.empty() ? "127.0.0.1" : host;
        port_ = port > 0 ? port : 6379;
        password_ = password;
        db_ = db >= 0 ? db : 0;
        return open_socket_locked();
    }

    void close() {
        std::lock_guard<std::mutex> lk(mu_);
        close_locked();
    }

    bool command(const std::vector<std::string>& args, RedisRespValue& out) {
        std::lock_guard<std::mutex> lk(mu_);
        if (!is_open_locked() && !open_socket_locked()) return false;
        if (exec_locked(args, out)) return true;
        // One transparent reconnect attempt
        if (!open_socket_locked()) return false;
        return exec_locked(args, out);
    }
};

inline RedisClient& default_redis() {
    static RedisClient cli;
    return cli;
}

inline bool redis_connect(const std::string& host = "127.0.0.1", int64_t port = 6379, const std::string& password = "", int64_t db = 0) {
    return default_redis().connect(host, static_cast<int>(port), password, static_cast<int>(db));
}

inline void redis_close() { default_redis().close(); }

inline std::string redis_cmd(const Array& args) {
    std::vector<std::string> vec;
    vec.reserve(args.entries.size());
    for (const auto& [_, v] : args.entries) vec.push_back(v);
    RedisRespValue r;
    if (!default_redis().command(vec, r)) return "";
    return redis_resp_to_string(r);
}

inline std::string redis_get(const std::string& key) {
    RedisRespValue r;
    if (!default_redis().command({"GET", key}, r)) return "";
    return redis_resp_to_string(r);
}

inline bool redis_set(const std::string& key, const std::string& val, int64_t ttl_sec = 0) {
    RedisRespValue r;
    bool ok = (ttl_sec > 0)
        ? default_redis().command({"SET", key, val, "EX", std::to_string(ttl_sec)}, r)
        : default_redis().command({"SET", key, val}, r);
    return ok && r.kind != '-';
}

inline int64_t redis_del(const std::string& key) {
    RedisRespValue r;
    if (!default_redis().command({"DEL", key}, r)) return 0;
    return r.num;
}

inline bool redis_exists(const std::string& key) {
    RedisRespValue r;
    if (!default_redis().command({"EXISTS", key}, r)) return false;
    return r.num > 0;
}

inline int64_t redis_incr(const std::string& key) {
    RedisRespValue r;
    if (!default_redis().command({"INCR", key}, r)) return 0;
    return r.num;
}

inline bool redis_expire(const std::string& key, int64_t ttl_sec) {
    RedisRespValue r;
    if (!default_redis().command({"EXPIRE", key, std::to_string(ttl_sec)}, r)) return false;
    return r.num > 0;
}

inline std::string redis_hget(const std::string& key, const std::string& field) {
    RedisRespValue r;
    if (!default_redis().command({"HGET", key, field}, r)) return "";
    return redis_resp_to_string(r);
}

inline int64_t redis_hset(const std::string& key, const std::string& field, const std::string& val) {
    RedisRespValue r;
    if (!default_redis().command({"HSET", key, field, val}, r)) return 0;
    return r.num;
}

inline int64_t redis_lpush(const std::string& key, const std::string& val) {
    RedisRespValue r;
    if (!default_redis().command({"LPUSH", key, val}, r)) return 0;
    return r.num;
}

inline std::string redis_rpop(const std::string& key) {
    RedisRespValue r;
    if (!default_redis().command({"RPOP", key}, r)) return "";
    return redis_resp_to_string(r);
}

inline int64_t redis_publish(const std::string& channel, const std::string& message) {
    RedisRespValue r;
    if (!default_redis().command({"PUBLISH", channel, message}, r)) return 0;
    return r.num;
}

inline std::string redis_resp_roundtrip_test(const std::string& raw_resp) {
    size_t pos = 0;
    RedisRespValue v;
    if (!redis_parse_resp_buf(raw_resp, pos, v)) return "";
    return redis_resp_to_string(v);
}

}  // namespace vphp
