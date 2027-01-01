#pragma once

#include <algorithm>
#include <array>
#include <chrono>
#include <cstdint>
#include <cstring>
#include <iostream>
#include <mutex>
#include <string>
#include <thread>
#include <unordered_map>
#include <vector>

namespace vphp {

namespace ws_internal {

inline uint32_t rol32(uint32_t v, uint32_t b) { return (v << b) | (v >> (32 - b)); }

// RFC 3174 SHA-1 (required by RFC 6455 WebSocket handshake)
inline std::array<uint8_t, 20> sha1(const std::string& input) {
    uint32_t h0 = 0x67452301, h1 = 0xEFCDAB89, h2 = 0x98BADCFE, h3 = 0x10325476, h4 = 0xC3D2E1F0;
    std::vector<uint8_t> msg(input.begin(), input.end());
    uint64_t bit_len = static_cast<uint64_t>(msg.size()) * 8;
    msg.push_back(0x80);
    while ((msg.size() % 64) != 56) msg.push_back(0x00);
    for (int i = 7; i >= 0; --i) msg.push_back(static_cast<uint8_t>((bit_len >> (i * 8)) & 0xFF));

    for (size_t chunk = 0; chunk < msg.size(); chunk += 64) {
        uint32_t w[80];
        for (int i = 0; i < 16; ++i) {
            w[i] = (uint32_t(msg[chunk + i * 4]) << 24) |
                   (uint32_t(msg[chunk + i * 4 + 1]) << 16) |
                   (uint32_t(msg[chunk + i * 4 + 2]) << 8) |
                   uint32_t(msg[chunk + i * 4 + 3]);
        }
        for (int i = 16; i < 80; ++i) w[i] = rol32(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1);
        uint32_t a = h0, b = h1, c = h2, d = h3, e = h4;
        for (int i = 0; i < 80; ++i) {
            uint32_t f, k;
            if (i < 20) { f = (b & c) | ((~b) & d); k = 0x5A827999; }
            else if (i < 40) { f = b ^ c ^ d; k = 0x6ED9EBA1; }
            else if (i < 60) { f = (b & c) | (b & d) | (c & d); k = 0x8F1BBCDC; }
            else { f = b ^ c ^ d; k = 0xCA62C1D6; }
            uint32_t temp = rol32(a, 5) + f + e + k + w[i];
            e = d; d = c; c = rol32(b, 30); b = a; a = temp;
        }
        h0 += a; h1 += b; h2 += c; h3 += d; h4 += e;
    }
    std::array<uint8_t, 20> out{};
    uint32_t hs[5] = {h0, h1, h2, h3, h4};
    for (int i = 0; i < 5; ++i) {
        out[i * 4] = (hs[i] >> 24) & 0xFF;
        out[i * 4 + 1] = (hs[i] >> 16) & 0xFF;
        out[i * 4 + 2] = (hs[i] >> 8) & 0xFF;
        out[i * 4 + 3] = hs[i] & 0xFF;
    }
    return out;
}

inline std::string base64_std(const uint8_t* data, size_t len) {
    static constexpr char tbl[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    std::string out;
    out.reserve(((len + 2) / 3) * 4);
    for (size_t i = 0; i < len; i += 3) {
        uint32_t v = uint32_t(data[i]) << 16;
        if (i + 1 < len) v |= uint32_t(data[i + 1]) << 8;
        if (i + 2 < len) v |= uint32_t(data[i + 2]);
        out.push_back(tbl[(v >> 18) & 0x3F]);
        out.push_back(tbl[(v >> 12) & 0x3F]);
        out.push_back((i + 1 < len) ? tbl[(v >> 6) & 0x3F] : '=');
        out.push_back((i + 2 < len) ? tbl[v & 0x3F] : '=');
    }
    return out;
}

#ifdef _WIN32
using WsSock = SOCKET;
#else
using WsSock = int;
#endif

struct WsHub {
    std::mutex mtx;
    std::vector<WsSock> clients;
    std::unordered_map<WsSock, std::string> sock_users;
    std::unordered_map<std::string, int> user_conns;
    std::unordered_map<std::string, int64_t> last_seen;
};

inline WsHub& hub() {
    static WsHub h;
    return h;
}

inline std::vector<uint8_t> make_text_frame(const std::string& payload) {
    std::vector<uint8_t> frame;
    frame.push_back(0x81);  // FIN + Text frame
    size_t len = payload.size();
    if (len <= 125) {
        frame.push_back(static_cast<uint8_t>(len));
    } else if (len <= 65535) {
        frame.push_back(126);
        frame.push_back(static_cast<uint8_t>((len >> 8) & 0xFF));
        frame.push_back(static_cast<uint8_t>(len & 0xFF));
    } else {
        frame.push_back(127);
        for (int i = 7; i >= 0; --i) frame.push_back(static_cast<uint8_t>((len >> (i * 8)) & 0xFF));
    }
    frame.insert(frame.end(), payload.begin(), payload.end());
    return frame;
}

}  // namespace ws_internal

inline void ws_broadcast(const std::string& message) {
    auto frame = ws_internal::make_text_frame(message);
    auto& h = ws_internal::hub();
    decltype(h.clients) targets;
    {
        std::lock_guard<std::mutex> lock(h.mtx);
        targets = h.clients;
    }
    for (auto fd : targets) {
#ifdef _WIN32
        send(fd, reinterpret_cast<const char*>(frame.data()), static_cast<int>(frame.size()), 0);
#else
        send(fd, reinterpret_cast<const char*>(frame.data()), static_cast<int>(frame.size()), MSG_NOSIGNAL);
#endif
    }
}

inline std::string ws_online_users() {
    auto& h = ws_internal::hub();
    std::lock_guard<std::mutex> lock(h.mtx);
    std::string out = "{\"online\":[";
    bool first = true;
    for (const auto& [u, cnt] : h.user_conns) {
        if (cnt > 0) {
            if (!first) out += ",";
            first = false;
            out += "\"" + u + "\"";
        }
    }
    out += "],\"last_seen\":{";
    first = true;
    for (const auto& [u, ts] : h.last_seen) {
        if (!first) out += ",";
        first = false;
        out += "\"" + u + "\":" + std::to_string(ts);
    }
    out += "}}";
    return out;
}

inline void ws_start(int64_t port) {
    std::thread([port]() {
#ifdef _WIN32
        WSADATA wsa;
        WSAStartup(MAKEWORD(2, 2), &wsa);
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
            std::cerr << "[vphp-ws] Не удалось занять WS-порт " << port << "\n";
            return;
        }
        listen(server_fd, 256);
        std::cout << "[vphp-ws] Нативный WebSocket-сервер запущен на ws://127.0.0.1:" << port << "\n" << std::flush;

        while (true) {
#ifdef _WIN32
            SOCKET client_fd = accept(server_fd, nullptr, nullptr);
            if (client_fd == INVALID_SOCKET) continue;
#else
            int client_fd = accept(server_fd, nullptr, nullptr);
            if (client_fd < 0) continue;
#endif
            std::thread([client_fd]() {
                char buf[4096];
                int n = recv(client_fd, buf, sizeof(buf) - 1, 0);
                if (n <= 0) {
#ifdef _WIN32
                    closesocket(client_fd);
#else
                    close(client_fd);
#endif
                    return;
                }
                std::string req(buf, n);
                auto key_pos = req.find("Sec-WebSocket-Key:");
                if (key_pos == std::string::npos) key_pos = req.find("sec-websocket-key:");
                if (key_pos == std::string::npos) {
#ifdef _WIN32
                    closesocket(client_fd);
#else
                    close(client_fd);
#endif
                    return;
                }
                auto nl = req.find("\r\n", key_pos);
                std::string key = req.substr(key_pos + 18, nl - (key_pos + 18));
                while (!key.empty() && key.front() == ' ') key.erase(key.begin());
                while (!key.empty() && (key.back() == ' ' || key.back() == '\r')) key.pop_back();

                auto hash = ws_internal::sha1(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11");
                std::string accept_key = ws_internal::base64_std(hash.data(), hash.size());
                std::string handshake =
                    "HTTP/1.1 101 Switching Protocols\r\n"
                    "Upgrade: websocket\r\n"
                    "Connection: Upgrade\r\n"
                    "Sec-WebSocket-Accept: " + accept_key + "\r\n\r\n";
                send(client_fd, handshake.data(), static_cast<int>(handshake.size()), 0);

                // Extract ?user=<username> from GET /?user=... HTTP/1.1
                std::string ws_user;
                auto upos = req.find("user=");
                if (upos != std::string::npos && upos < 120) {
                    size_t s = upos + 5;
                    size_t e = s;
                    while (e < req.size() && req[e] != ' ' && req[e] != '&' && req[e] != '\r' && req[e] != '\n') e++;
                    std::string raw_user = req.substr(s, e - s);
                    for (char ch : raw_user) {
                        if ((ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') ||
                            (ch >= '0' && ch <= '9') || ch == '_' || ch == '-' || ch == '.') {
                            ws_user.push_back(ch);
                        }
                    }
                }

                {
                    auto& h = ws_internal::hub();
                    std::lock_guard<std::mutex> lock(h.mtx);
                    h.clients.push_back(client_fd);
                    if (!ws_user.empty()) {
                        h.sock_users[client_fd] = ws_user;
                        h.user_conns[ws_user]++;
                    }
                }
                if (!ws_user.empty()) {
                    ws_broadcast("{\"event\":\"presence.update\",\"username\":\"" + ws_user + "\",\"online\":true}");
                }

                // Buffered RFC 6455 frame reader (supports large WebRTC SDP offers/answers up to 64KB!)
                std::vector<uint8_t> rbuf;
                rbuf.reserve(16384);
                uint8_t tmp[8192];
                while (true) {
                    int rn = recv(client_fd, reinterpret_cast<char*>(tmp), sizeof(tmp), 0);
                    if (rn <= 0) break;
                    rbuf.insert(rbuf.end(), tmp, tmp + rn);

                    while (rbuf.size() >= 2) {
                        uint8_t opcode = rbuf[0] & 0x0F;
                        bool masked = (rbuf[1] & 0x80) != 0;
                        uint64_t plen = rbuf[1] & 0x7F;
                        size_t offset = 2;
                        if (plen == 126) {
                            if (rbuf.size() < 4) break;
                            plen = (uint64_t(rbuf[2]) << 8) | rbuf[3];
                            offset = 4;
                        } else if (plen == 127) {
                            if (rbuf.size() < 10) break;
                            plen = 0;
                            for (int b = 0; b < 8; ++b) plen = (plen << 8) | rbuf[2 + b];
                            offset = 10;
                        }
                        if (plen > 65536) { rbuf.clear(); break; }
                        size_t total_need = offset + (masked ? 4 : 0) + static_cast<size_t>(plen);
                        if (rbuf.size() < total_need) break;

                        if (opcode == 0x8) {
                            rbuf.clear();
                            goto ws_closed;
                        }
                        if (opcode == 0x9) {
                            // Pong reply (synchronized with ws_broadcast)
                            std::vector<uint8_t> pong = {0x8A, 0x00};
                            auto& h = ws_internal::hub();
                            std::lock_guard<std::mutex> lock(h.mtx);
                            send(client_fd, reinterpret_cast<const char*>(pong.data()), 2, 0);
                        } else if (opcode == 0x1 && masked) {
                            std::string msg(static_cast<size_t>(plen), '\0');
                            for (size_t i = 0; i < static_cast<size_t>(plen); ++i) {
                                msg[i] = static_cast<char>(rbuf[offset + 4 + i] ^ rbuf[offset + (i % 4)]);
                            }
                            ws_broadcast(msg);
                        }
                        rbuf.erase(rbuf.begin(), rbuf.begin() + total_need);
                    }
                }
                ws_closed:;

                bool went_offline = false;
                int64_t offline_ts = 0;
                {
                    auto& h = ws_internal::hub();
                    std::lock_guard<std::mutex> lock(h.mtx);
                    h.clients.erase(std::remove(h.clients.begin(), h.clients.end(), client_fd), h.clients.end());
                    auto it = h.sock_users.find(client_fd);
                    if (it != h.sock_users.end()) {
                        std::string u = it->second;
                        h.sock_users.erase(it);
                        if (--h.user_conns[u] <= 0) {
                            h.user_conns.erase(u);
                            offline_ts = std::chrono::duration_cast<std::chrono::milliseconds>(
                                std::chrono::system_clock::now().time_since_epoch()
                            ).count();
                            h.last_seen[u] = offline_ts;
                            went_offline = true;
                        }
                    }
                }
                if (went_offline && !ws_user.empty()) {
                    ws_broadcast("{\"event\":\"presence.update\",\"username\":\"" + ws_user + "\",\"online\":false,\"last_seen\":" + std::to_string(offline_ts) + "}");
                }
#ifdef _WIN32
                closesocket(client_fd);
#else
                close(client_fd);
#endif
            }).detach();
        }
    }).detach();
}

}  // namespace vphp
