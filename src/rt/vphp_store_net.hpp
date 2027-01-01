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
    uint32_t rnd = 0;
#ifndef _WIN32
    if (RAND_bytes(reinterpret_cast<unsigned char*>(&rnd), sizeof(rnd)) != 1) {
        std::random_device rd;
        rnd = rd();
    }
#else
    std::random_device rd;
    rnd = rd();
#endif
    return std::to_string(100000U + (rnd % 900000U));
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

#ifdef _WIN32
#ifndef SECURITY_WIN32
#define SECURITY_WIN32
#endif
#include <security.h>
#include <schannel.h>
#else
#include <openssl/ssl.h>
#include <openssl/err.h>
#endif

inline std::string mail_b64_encode(const std::string& in) {
    static const char* T = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    std::string out;
    out.reserve(((in.size() + 2) / 3) * 4);
    int val = 0, valb = -6;
    for (unsigned char c : in) {
        val = (val << 8) + c;
        valb += 8;
        while (valb >= 0) {
            out.push_back(T[(val >> valb) & 0x3F]);
            valb -= 6;
        }
    }
    if (valb > -6) out.push_back(T[((val << 8) >> (valb + 8)) & 0x3F]);
    while (out.size() % 4) out.push_back('=');
    return out;
}

// 100% Native IPv4 TCP + TLS 1.2/1.3 Socket (Win32 Schannel on Windows, OpenSSL on Linux — ZERO curl, ZERO temp files!)
class NativeTlsSocket {
public:
#ifdef _WIN32
    SOCKET sock = INVALID_SOCKET;
    CredHandle cred{};
    CtxtHandle ctx{};
    bool has_cred = false;
    bool has_ctx = false;
    SecPkgContext_StreamSizes sizes{};
    std::vector<char> enc_buf;
#else
    int sock = -1;
    SSL_CTX* ssl_ctx = nullptr;
    SSL* ssl = nullptr;
#endif
    bool tls_active = false;
    std::string plain_buf;

    ~NativeTlsSocket() { close_all(); }

    void close_all() {
#ifdef _WIN32
        if (has_ctx) { DeleteSecurityContext(&ctx); has_ctx = false; }
        if (has_cred) { FreeCredentialsHandle(&cred); has_cred = false; }
        if (sock != INVALID_SOCKET) { closesocket(sock); sock = INVALID_SOCKET; }
#else
        if (ssl) { SSL_shutdown(ssl); SSL_free(ssl); ssl = nullptr; }
        if (ssl_ctx) { SSL_CTX_free(ssl_ctx); ssl_ctx = nullptr; }
        if (sock >= 0) { close(sock); sock = -1; }
#endif
        tls_active = false;
    }

    bool connect_tcp(const std::string& host, int port, int timeout_sec, std::string& err) {
#ifdef _WIN32
        WSADATA wsa{};
        WSAStartup(MAKEWORD(2, 2), &wsa);
#endif
        addrinfo hints{};
        hints.ai_family = AF_INET; // IPv4 avoids 20s broken IPv6 timeouts
        hints.ai_socktype = SOCK_STREAM;
        addrinfo* res = nullptr;
        std::string port_s = std::to_string(port);
        if (getaddrinfo(host.c_str(), port_s.c_str(), &hints, &res) != 0 || !res) {
            err = "DNS lookup failed for " + host;
            return false;
        }
        bool connected = false;
        for (addrinfo* p = res; p != nullptr; p = p->ai_next) {
#ifdef _WIN32
            SOCKET s = socket(p->ai_family, p->ai_socktype, p->ai_protocol);
            if (s == INVALID_SOCKET) continue;
            u_long nb = 1;
            ioctlsocket(s, FIONBIO, &nb);
            ::connect(s, p->ai_addr, static_cast<int>(p->ai_addrlen));
            fd_set wfds;
            FD_ZERO(&wfds);
            FD_SET(s, &wfds);
            timeval tv{ timeout_sec, 0 };
            if (select(0, nullptr, &wfds, nullptr, &tv) > 0) {
                int so_err = 0;
                int slen = sizeof(so_err);
                getsockopt(s, SOL_SOCKET, SO_ERROR, reinterpret_cast<char*>(&so_err), &slen);
                if (so_err == 0) {
                    nb = 0;
                    ioctlsocket(s, FIONBIO, &nb);
                    DWORD rto = static_cast<DWORD>(timeout_sec * 1000);
                    setsockopt(s, SOL_SOCKET, SO_RCVTIMEO, reinterpret_cast<const char*>(&rto), sizeof(rto));
                    setsockopt(s, SOL_SOCKET, SO_SNDTIMEO, reinterpret_cast<const char*>(&rto), sizeof(rto));
                    sock = s;
                    connected = true;
                    break;
                }
            }
            closesocket(s);
#else
            int s = socket(p->ai_family, p->ai_socktype, p->ai_protocol);
            if (s < 0) continue;
            timeval tv{ timeout_sec, 0 };
            setsockopt(s, SOL_SOCKET, SO_RCVTIMEO, &tv, sizeof(tv));
            setsockopt(s, SOL_SOCKET, SO_SNDTIMEO, &tv, sizeof(tv));
            if (::connect(s, p->ai_addr, p->ai_addrlen) == 0) {
                sock = s;
                connected = true;
                break;
            }
            close(s);
#endif
        }
        freeaddrinfo(res);
        if (!connected) err = "TCP connection timed out to " + host + ":" + port_s;
        return connected;
    }

    bool start_tls(const std::string& host, std::string& err) {
#ifdef _WIN32
        SCHANNEL_CRED sc{};
        sc.dwVersion = SCHANNEL_CRED_VERSION;
        sc.dwFlags = SCH_CRED_NO_DEFAULT_CREDS | SCH_CRED_AUTO_CRED_VALIDATION | SCH_CRED_IGNORE_NO_REVOCATION_CHECK | SCH_CRED_IGNORE_REVOCATION_OFFLINE;
        TimeStamp ts{};
        if (AcquireCredentialsHandleA(nullptr, const_cast<LPSTR>(UNISP_NAME_A), SECPKG_CRED_OUTBOUND, nullptr, &sc, nullptr, nullptr, &cred, &ts) != SEC_E_OK) {
            err = "Schannel AcquireCredentialsHandle failed";
            return false;
        }
        has_cred = true;

        DWORD flags = ISC_REQ_SEQUENCE_DETECT | ISC_REQ_REPLAY_DETECT | ISC_REQ_CONFIDENTIALITY | ISC_REQ_ALLOCATE_MEMORY | ISC_REQ_STREAM;
        DWORD out_flags = 0;
        SecBuffer out_buf{ 0, SECBUFFER_TOKEN, nullptr };
        SecBufferDesc out_desc{ SECBUFFER_VERSION, 1, &out_buf };

        SECURITY_STATUS st = InitializeSecurityContextA(
            &cred, nullptr, const_cast<LPSTR>(host.c_str()), flags, 0, 0, nullptr, 0, &ctx, &out_desc, &out_flags, &ts
        );
        if (st != SEC_I_CONTINUE_NEEDED) {
            err = "Schannel initial handshake failed";
            return false;
        }
        has_ctx = true;
        if (out_buf.cbBuffer > 0 && out_buf.pvBuffer) {
            send(sock, static_cast<const char*>(out_buf.pvBuffer), static_cast<int>(out_buf.cbBuffer), 0);
            FreeContextBuffer(out_buf.pvBuffer);
        }

        enc_buf.clear();
        char rtmp[16384];
        while (st == SEC_I_CONTINUE_NEEDED || st == SEC_E_INCOMPLETE_MESSAGE) {
            if (enc_buf.empty() || st == SEC_E_INCOMPLETE_MESSAGE) {
                int n = recv(sock, rtmp, sizeof(rtmp), 0);
                if (n <= 0) { err = "TLS handshake closed by peer"; return false; }
                enc_buf.insert(enc_buf.end(), rtmp, rtmp + n);
            }
            SecBuffer in_bufs[2] = {
                { static_cast<unsigned long>(enc_buf.size()), SECBUFFER_TOKEN, enc_buf.data() },
                { 0, SECBUFFER_EMPTY, nullptr }
            };
            SecBufferDesc in_desc{ SECBUFFER_VERSION, 2, in_bufs };
            SecBuffer ob{ 0, SECBUFFER_TOKEN, nullptr };
            SecBufferDesc od{ SECBUFFER_VERSION, 1, &ob };
            st = InitializeSecurityContextA(
                &cred, &ctx, const_cast<LPSTR>(host.c_str()), flags, 0, 0, &in_desc, 0, nullptr, &od, &out_flags, &ts
            );
            if (st == SEC_E_INCOMPLETE_MESSAGE) continue;
            if (ob.cbBuffer > 0 && ob.pvBuffer) {
                send(sock, static_cast<const char*>(ob.pvBuffer), static_cast<int>(ob.cbBuffer), 0);
                FreeContextBuffer(ob.pvBuffer);
            }
            if (in_bufs[1].BufferType == SECBUFFER_EXTRA && in_bufs[1].cbBuffer > 0) {
                size_t extra = in_bufs[1].cbBuffer;
                enc_buf.erase(enc_buf.begin(), enc_buf.end() - static_cast<ptrdiff_t>(extra));
            } else {
                enc_buf.clear();
            }
            if (st != SEC_E_OK && st != SEC_I_CONTINUE_NEEDED) {
                err = "Schannel TLS handshake failed (status=" + std::to_string(static_cast<long>(st)) + ")";
                return false;
            }
        }
        if (QueryContextAttributesA(&ctx, SECPKG_ATTR_STREAM_SIZES, &sizes) != SEC_E_OK) {
            err = "Schannel QueryContextAttributes failed";
            return false;
        }
        tls_active = true;
        return true;
#else
        ssl_ctx = SSL_CTX_new(TLS_client_method());
        if (!ssl_ctx) { err = "OpenSSL SSL_CTX_new failed"; return false; }
        SSL_CTX_set_default_verify_paths(ssl_ctx);
        SSL_CTX_set_verify(ssl_ctx, SSL_VERIFY_PEER, nullptr);
        ssl = SSL_new(ssl_ctx);
        SSL_set_tlsext_host_name(ssl, host.c_str());
        SSL_set1_host(ssl, host.c_str());
        SSL_set_fd(ssl, sock);
        if (SSL_connect(ssl) != 1) {
            err = "OpenSSL TLS handshake failed";
            return false;
        }
        long vres = SSL_get_verify_result(ssl);
        if (vres != X509_V_OK) {
            err = "OpenSSL TLS certificate verification failed (code=" + std::to_string(vres) + ")";
            return false;
        }
        tls_active = true;
        return true;
#endif
    }

    bool write_all(const std::string& data) {
        if (!tls_active) {
            size_t off = 0;
            while (off < data.size()) {
                int n = send(sock, data.data() + off, static_cast<int>(data.size() - off), 0);
                if (n <= 0) return false;
                off += static_cast<size_t>(n);
            }
            return true;
        }
#ifdef _WIN32
        size_t off = 0;
        while (off < data.size()) {
            size_t chunk = std::min<size_t>(data.size() - off, sizes.cbMaximumMessage);
            std::vector<char> msg(sizes.cbHeader + chunk + sizes.cbTrailer);
            std::memcpy(msg.data() + sizes.cbHeader, data.data() + off, chunk);
            SecBuffer bufs[4] = {
                { sizes.cbHeader, SECBUFFER_STREAM_HEADER, msg.data() },
                { static_cast<unsigned long>(chunk), SECBUFFER_DATA, msg.data() + sizes.cbHeader },
                { sizes.cbTrailer, SECBUFFER_STREAM_TRAILER, msg.data() + sizes.cbHeader + chunk },
                { 0, SECBUFFER_EMPTY, nullptr }
            };
            SecBufferDesc desc{ SECBUFFER_VERSION, 4, bufs };
            if (EncryptMessage(&ctx, 0, &desc, 0) != SEC_E_OK) return false;
            size_t total = bufs[0].cbBuffer + bufs[1].cbBuffer + bufs[2].cbBuffer;
            size_t sent = 0;
            while (sent < total) {
                int n = send(sock, msg.data() + sent, static_cast<int>(total - sent), 0);
                if (n <= 0) return false;
                sent += static_cast<size_t>(n);
            }
            off += chunk;
        }
        return true;
#else
        size_t off = 0;
        while (off < data.size()) {
            int n = SSL_write(ssl, data.data() + off, static_cast<int>(data.size() - off));
            if (n <= 0) return false;
            off += static_cast<size_t>(n);
        }
        return true;
#endif
    }

    bool read_more() {
        char rtmp[8192];
        if (!tls_active) {
            int n = recv(sock, rtmp, sizeof(rtmp), 0);
            if (n <= 0) return false;
            plain_buf.append(rtmp, static_cast<size_t>(n));
            return true;
        }
#ifdef _WIN32
        while (true) {
            if (!enc_buf.empty()) {
                SecBuffer bufs[4] = {
                    { static_cast<unsigned long>(enc_buf.size()), SECBUFFER_DATA, enc_buf.data() },
                    { 0, SECBUFFER_EMPTY, nullptr },
                    { 0, SECBUFFER_EMPTY, nullptr },
                    { 0, SECBUFFER_EMPTY, nullptr }
                };
                SecBufferDesc desc{ SECBUFFER_VERSION, 4, bufs };
                SECURITY_STATUS st = DecryptMessage(&ctx, &desc, 0, nullptr);
                if (st == SEC_E_OK) {
                    std::vector<char> next_extra;
                    for (int i = 0; i < 4; ++i) {
                        if (bufs[i].BufferType == SECBUFFER_DATA && bufs[i].cbBuffer > 0) {
                            plain_buf.append(static_cast<const char*>(bufs[i].pvBuffer), bufs[i].cbBuffer);
                        } else if (bufs[i].BufferType == SECBUFFER_EXTRA && bufs[i].cbBuffer > 0) {
                            const char* ep = static_cast<const char*>(bufs[i].pvBuffer);
                            next_extra.assign(ep, ep + bufs[i].cbBuffer);
                        }
                    }
                    enc_buf = std::move(next_extra);
                    if (!plain_buf.empty()) return true;
                } else if (st != SEC_E_INCOMPLETE_MESSAGE) {
                    return false;
                }
            }
            int n = recv(sock, rtmp, sizeof(rtmp), 0);
            if (n <= 0) return false;
            enc_buf.insert(enc_buf.end(), rtmp, rtmp + n);
        }
#else
        int n = SSL_read(ssl, rtmp, sizeof(rtmp));
        if (n <= 0) return false;
        plain_buf.append(rtmp, static_cast<size_t>(n));
        return true;
#endif
    }

    int read_smtp_reply(std::string& full_reply) {
        full_reply.clear();
        while (true) {
            size_t nl = plain_buf.find("\r\n");
            while (nl == std::string::npos) {
                if (!read_more()) return -1;
                nl = plain_buf.find("\r\n");
            }
            std::string line = plain_buf.substr(0, nl);
            plain_buf.erase(0, nl + 2);
            full_reply += line + "\n";
            if (line.size() >= 4 && std::isdigit(static_cast<unsigned char>(line[0])) &&
                std::isdigit(static_cast<unsigned char>(line[1])) &&
                std::isdigit(static_cast<unsigned char>(line[2])) && line[3] == ' ') {
                return std::atoi(line.substr(0, 3).c_str());
            }
            if (line.size() == 3 && std::isdigit(static_cast<unsigned char>(line[0]))) {
                return std::atoi(line.c_str());
            }
        }
    }
};

inline bool native_smtp_deliver(
    const std::string& host,
    int port,
    bool implicit_ssl,
    const std::string& from,
    const std::string& to,
    const std::string& user,
    const std::string& pass,
    const std::string& eml,
    std::string& err_out
) {
    NativeTlsSocket s;
    if (!s.connect_tcp(host, port, 8, err_out)) return false;
    if (implicit_ssl && !s.start_tls(host, err_out)) return false;

    std::string rep;
    int code = s.read_smtp_reply(rep);
    if (code != 220) { err_out = "SMTP greeting failed: " + trim(rep); return false; }

    std::string ehlo_dom = env_get("SMTP_EHLO_DOMAIN");
    if (ehlo_dom.empty()) ehlo_dom = "localhost";
    if (!s.write_all("EHLO " + ehlo_dom + "\r\n") || s.read_smtp_reply(rep) != 250) {
        err_out = "SMTP EHLO failed: " + trim(rep); return false;
    }
    if (!implicit_ssl) {
        if (!s.write_all("STARTTLS\r\n") || s.read_smtp_reply(rep) != 220) {
            err_out = "SMTP STARTTLS failed: " + trim(rep); return false;
        }
        if (!s.start_tls(host, err_out)) return false;
        if (!s.write_all("EHLO " + ehlo_dom + "\r\n") || s.read_smtp_reply(rep) != 250) {
            err_out = "SMTP post-TLS EHLO failed: " + trim(rep); return false;
        }
    }

    if (!s.write_all("AUTH LOGIN\r\n") || s.read_smtp_reply(rep) != 334) {
        err_out = "SMTP AUTH LOGIN rejected: " + trim(rep); return false;
    }
    if (!s.write_all(mail_b64_encode(user) + "\r\n") || s.read_smtp_reply(rep) != 334) {
        err_out = "SMTP username rejected: " + trim(rep); return false;
    }
    code = s.write_all(mail_b64_encode(pass) + "\r\n") ? s.read_smtp_reply(rep) : -1;
    if (code != 235) {
        err_out = "SMTP auth failed (code " + std::to_string(code) + "): " + trim(rep);
        return false;
    }
    auto sanitize_addr = [](const std::string& addr) {
        std::string out;
        out.reserve(addr.size());
        for (char c : addr) {
            if (c != '\r' && c != '\n' && c != '<' && c != '>' && c != '\0') out.push_back(c);
        }
        return out;
    };
    std::string safe_from = sanitize_addr(from);
    std::string safe_to = sanitize_addr(to);
    if (!s.write_all("MAIL FROM:<" + safe_from + ">\r\n") || s.read_smtp_reply(rep) != 250) {
        err_out = "MAIL FROM failed: " + trim(rep); return false;
    }
    if (!s.write_all("RCPT TO:<" + safe_to + ">\r\n") || (code = s.read_smtp_reply(rep), code != 250 && code != 251)) {
        err_out = "RCPT TO failed: " + trim(rep); return false;
    }
    if (!s.write_all("DATA\r\n") || s.read_smtp_reply(rep) != 354) {
        err_out = "DATA failed: " + trim(rep); return false;
    }
    if (!s.write_all(eml + "\r\n.\r\n") || s.read_smtp_reply(rep) != 250) {
        err_out = "Message body rejected: " + trim(rep); return false;
    }
    s.write_all("QUIT\r\n");
    return true;
}

// In-process Async Mail Broker (non-blocking HTTP + background native TLS/SMTP worker with 465->587 fallback)
struct MailJob {
    std::string to;
    std::string subject;
    std::string body;
};

class AsyncMailBroker {
    std::mutex mtx;
    std::condition_variable cv;
    std::queue<MailJob> q;
    bool started = false;

    void worker_loop() {
        while (true) {
            MailJob job;
            {
                std::unique_lock<std::mutex> lk(mtx);
                cv.wait(lk, [this]() { return !q.empty(); });
                job = std::move(q.front());
                q.pop();
            }
            std::string host = trim(env_get("SMTP_HOST"));
            std::string user = trim(env_get("SMTP_USER"));
            std::string pass = trim(env_get("SMTP_PASS"));
            if (host.empty() || user.empty() || pass.empty()) continue;

            int port = static_cast<int>(env_int("SMTP_PORT"));
            if (port == 0) port = 465;
            std::string from = trim(env_get("SMTP_FROM"));
            if (from.empty()) from = user;
            std::string sec_mode = strtolower(trim(env_get("SMTP_SECURE")));
            bool implicit_ssl = (port == 465) || (sec_mode == "ssl" && port != 587 && port != 2525);

            auto clean_hdr_addr = [](const std::string& s) {
                std::string out;
                out.reserve(s.size());
                for (char c : s) {
                    if (c != '\r' && c != '\n' && c != '<' && c != '>' && c != '\0') out.push_back(c);
                }
                return out;
            };
            std::string app_label = env_get("APP_NAME");
            if (app_label.empty()) app_label = "VPHP";
            std::string eml =
                "From: " + clean_hdr_addr(app_label) + " <" + clean_hdr_addr(from) + ">\r\n"
                "To: <" + clean_hdr_addr(job.to) + ">\r\n"
                "Subject: =?UTF-8?B?" + mail_b64_encode(job.subject) + "?=\r\n"
                "Message-ID: <" + gen_id("vmsg") + "@" + host + ">\r\n"
                "MIME-Version: 1.0\r\n"
                "Content-Type: text/plain; charset=UTF-8\r\n"
                "Content-Transfer-Encoding: 8bit\r\n\r\n" +
                job.body;

            std::string err;
            bool ok = native_smtp_deliver(host, port, implicit_ssl, from, job.to, user, pass, eml, err);
            if (!ok && port == 465) {
                log_warn("[mail-broker] Порт 465 недоступен (" + err + "), пробую нативный STARTTLS на 587...");
                std::string err587;
                ok = native_smtp_deliver(host, 587, false, from, job.to, user, pass, eml, err587);
                if (!ok && !err587.empty()) err = err587;
            }
            if (ok) {
                log_info("[mail-broker] Письмо доставлено (Native TLS SMTP) -> " + job.to);
            } else {
                log_error("[mail-broker] Ошибка нативного TLS SMTP (" + host + ":" + std::to_string(port) + "): " + err);
            }
        }
    }

public:
    void enqueue(MailJob job) {
        std::lock_guard<std::mutex> lk(mtx);
        if (!started) {
            started = true;
            std::thread(&AsyncMailBroker::worker_loop, this).detach();
        }
        q.push(std::move(job));
        cv.notify_one();
    }
};

inline AsyncMailBroker& mail_broker() {
    static AsyncMailBroker b;
    return b;
}

// --- Native Apache Kafka Wire Protocol Producer (ProduceRequest v3, RecordBatch v2, CRC32C) ---
inline uint32_t kafka_crc32c(const uint8_t* data, size_t len) {
    uint32_t crc = 0xFFFFFFFFu;
    for (size_t i = 0; i < len; ++i) {
        crc ^= data[i];
        for (int b = 0; b < 8; ++b) {
            crc = (crc & 1u) ? ((crc >> 1) ^ 0x82F63B78u) : (crc >> 1);
        }
    }
    return crc ^ 0xFFFFFFFFu;
}

inline void kafka_be16(std::string& b, int16_t v) {
    uint16_t u = static_cast<uint16_t>(v);
    b.push_back(static_cast<char>((u >> 8) & 0xFF));
    b.push_back(static_cast<char>(u & 0xFF));
}

inline void kafka_be32(std::string& b, int32_t v) {
    uint32_t u = static_cast<uint32_t>(v);
    b.push_back(static_cast<char>((u >> 24) & 0xFF));
    b.push_back(static_cast<char>((u >> 16) & 0xFF));
    b.push_back(static_cast<char>((u >> 8) & 0xFF));
    b.push_back(static_cast<char>(u & 0xFF));
}

inline void kafka_be64(std::string& b, int64_t v) {
    uint64_t u = static_cast<uint64_t>(v);
    for (int i = 7; i >= 0; --i) {
        b.push_back(static_cast<char>((u >> (i * 8)) & 0xFF));
    }
}

inline void kafka_varint(std::string& b, int64_t val) {
    uint64_t u = (static_cast<uint64_t>(val) << 1) ^ static_cast<uint64_t>(val >> 63);
    while (u >= 0x80u) {
        b.push_back(static_cast<char>((u & 0x7Fu) | 0x80u));
        u >>= 7;
    }
    b.push_back(static_cast<char>(u & 0x7Fu));
}

inline std::string kafka_build_produce_v3(
    int32_t corr_id,
    const std::string& topic,
    const std::string& key,
    const std::string& value
) {
    // 1. Build Record (v2)
    std::string rec_body;
    rec_body.push_back(0); // attributes
    kafka_varint(rec_body, 0); // timestampDelta
    kafka_varint(rec_body, 0); // offsetDelta
    if (key.empty()) {
        kafka_varint(rec_body, -1);
    } else {
        kafka_varint(rec_body, static_cast<int64_t>(key.size()));
        rec_body.append(key);
    }
    kafka_varint(rec_body, static_cast<int64_t>(value.size()));
    rec_body.append(value);
    kafka_varint(rec_body, 0); // headersCount

    std::string rec;
    kafka_varint(rec, static_cast<int64_t>(rec_body.size()));
    rec.append(rec_body);

    // 2. Build RecordBatch (v2) CRC-covered tail
    int64_t ts = now_ms();
    std::string crc_part;
    kafka_be16(crc_part, 0);   // attributes
    kafka_be32(crc_part, 0);   // lastOffsetDelta
    kafka_be64(crc_part, ts);  // baseTimestamp
    kafka_be64(crc_part, ts);  // maxTimestamp
    kafka_be64(crc_part, -1);  // producerId
    kafka_be16(crc_part, -1);  // producerEpoch
    kafka_be32(crc_part, -1);  // baseSequence
    kafka_be32(crc_part, 1);   // recordsCount
    crc_part.append(rec);

    uint32_t crc = kafka_crc32c(reinterpret_cast<const uint8_t*>(crc_part.data()), crc_part.size());

    std::string batch;
    kafka_be64(batch, 0); // baseOffset
    kafka_be32(batch, static_cast<int32_t>(4 + 1 + 4 + crc_part.size())); // batchLength
    kafka_be32(batch, 0); // partitionLeaderEpoch
    batch.push_back(2);   // magic = 2
    kafka_be32(batch, static_cast<int32_t>(crc));
    batch.append(crc_part);

    // 3. Build ProduceRequest v3 (API key 0, version 3)
    std::string req;
    kafka_be16(req, 0);        // api_key = Produce
    kafka_be16(req, 3);        // api_version = 3
    kafka_be32(req, corr_id);  // correlation_id
    std::string cid = env_get("KAFKA_CLIENT_ID");
    if (cid.empty()) cid = "vphp-client";
    kafka_be16(req, static_cast<int16_t>(cid.size()));
    req.append(cid);
    kafka_be16(req, -1);       // transactional_id = null
    kafka_be16(req, 1);        // acks = 1 (leader)
    kafka_be32(req, 3000);     // timeout_ms = 3000
    kafka_be32(req, 1);        // topics count
    kafka_be16(req, static_cast<int16_t>(topic.size()));
    req.append(topic);
    kafka_be32(req, 1);        // partitions count
    kafka_be32(req, 0);        // partition 0
    kafka_be32(req, static_cast<int32_t>(batch.size()));
    req.append(batch);

    std::string framed;
    kafka_be32(framed, static_cast<int32_t>(req.size()));
    framed.append(req);
    return framed;
}

struct KafkaJob {
    std::string topic;
    std::string key;
    std::string payload;
};

class AsyncKafkaBroker {
    std::mutex mtx;
    std::condition_variable cv;
    std::queue<KafkaJob> q;
    bool started = false;
    int32_t corr = 1;
    std::atomic<int64_t> sent_ok{0};
    std::atomic<int64_t> sent_err{0};

    bool send_one(const std::string& host, int port, const KafkaJob& job, std::string& err) {
        NativeTlsSocket sock;
        if (!sock.connect_tcp(host, port, 3, err)) return false;
        std::string pkt = kafka_build_produce_v3(corr++, job.topic, job.key, job.payload);
        if (!sock.write_all(pkt)) {
            err = "TCP write failed";
            return false;
        }
        // Read 4-byte response length + response body
        char hdr[4];
        size_t got = 0;
        while (got < 4) {
            int n = static_cast<int>(recv(sock.sock, hdr + got, static_cast<int>(4 - got), 0));
            if (n <= 0) { err = "Broker closed before ACK"; return false; }
            got += static_cast<size_t>(n);
        }
        uint32_t rlen = (static_cast<uint8_t>(hdr[0]) << 24) |
                        (static_cast<uint8_t>(hdr[1]) << 16) |
                        (static_cast<uint8_t>(hdr[2]) << 8) |
                        static_cast<uint8_t>(hdr[3]);
        if (rlen > 0 && rlen < 1048576) {
            std::string resp(rlen, '\0');
            size_t rgot = 0;
            while (rgot < rlen) {
                int n = static_cast<int>(recv(sock.sock, &resp[rgot], static_cast<int>(rlen - rgot), 0));
                if (n <= 0) break;
                rgot += static_cast<size_t>(n);
            }
        }
        return true;
    }

    void worker_loop() {
        while (true) {
            KafkaJob job;
            {
                std::unique_lock<std::mutex> lk(mtx);
                cv.wait(lk, [this]() { return !q.empty(); });
                job = std::move(q.front());
                q.pop();
            }
            std::string brokers = trim(env_get("KAFKA_BROKERS"));
            if (brokers.empty()) continue;
            auto comma = brokers.find(',');
            std::string first = trim(comma == std::string::npos ? brokers : brokers.substr(0, comma));
            std::string host = first;
            int port = 9092;
            auto colon = first.rfind(':');
            if (colon != std::string::npos) {
                host = first.substr(0, colon);
                port = static_cast<int>(to_int(first.substr(colon + 1)));
                if (port <= 0) port = 9092;
            }
            std::string err;
            if (send_one(host, port, job, err)) {
                sent_ok.fetch_add(1);
                log_debug("[kafka] -> " + job.topic + " key=" + job.key);
            } else {
                sent_err.fetch_add(1);
                log_warn("[kafka] Ошибка доставки в " + host + ":" + std::to_string(port) + " (" + job.topic + "): " + err);
            }
        }
    }

public:
    bool enqueue(const std::string& topic, const std::string& key, const std::string& payload) {
        std::string en = strtolower(trim(env_get("KAFKA_ENABLED")));
        std::string brokers = trim(env_get("KAFKA_BROKERS"));
        if (brokers.empty() || en == "false" || en == "0") return false;
        std::lock_guard<std::mutex> lk(mtx);
        if (!started) {
            started = true;
            std::thread(&AsyncKafkaBroker::worker_loop, this).detach();
        }
        if (q.size() > 4096) q.pop();
        q.push(KafkaJob{topic, key, payload});
        cv.notify_one();
        return true;
    }

    std::string status_json() {
        std::string brokers = trim(env_get("KAFKA_BROKERS"));
        std::string en = strtolower(trim(env_get("KAFKA_ENABLED")));
        bool active = !brokers.empty() && en != "false" && en != "0";
        return "{\"enabled\":" + std::string(active ? "true" : "false") +
               ",\"brokers\":\"" + json_escape(brokers) +
               "\",\"published\":" + std::to_string(sent_ok.load()) +
               ",\"errors\":" + std::to_string(sent_err.load()) + "}";
    }
};

inline AsyncKafkaBroker& kafka_broker() {
    static AsyncKafkaBroker k;
    return k;
}

inline bool kafka_publish(const std::string& topic, const std::string& key, const std::string& payload) {
    return kafka_broker().enqueue(topic, key, payload);
}

inline std::string kafka_status() {
    return kafka_broker().status_json();
}

inline bool mail_send(const std::string& to, const std::string& subject, const std::string& body) {
    std::string mail_id = gen_id("mail");
    std::string payload =
        "{\"id\":\"" + mail_id +
        "\",\"to\":\"" + json_escape(to) +
        "\",\"subject\":\"" + json_escape(subject) +
        "\",\"body\":\"" + json_escape(body) +
        "\",\"ts\":" + std::to_string(now_ms()) + "}";

    std::string via_kafka = strtolower(trim(env_get("MAIL_VIA_KAFKA")));
    bool strict_kafka = (via_kafka == "true" || via_kafka == "1");
    std::string mail_topic = env_get("MAIL_TOPIC");
    if (mail_topic.empty()) mail_topic = "vphp.mail";
    bool kafka_ok = kafka_publish(mail_topic, to, payload);

    if (strict_kafka) {
        if (kafka_ok) {
            log_info("[mail] Задача отправлена в Kafka (topic=" + mail_topic + ", id=" + mail_id + ") -> " + to + " | " + subject);
        } else {
            log_error("[mail] MAIL_VIA_KAFKA=true, но Kafka выключена или KAFKA_BROKERS не задан!");
        }
        return kafka_ok;
    }

    log_info("[mail] В локальную очередь SMTP -> " + to + " | " + subject);
    if (trim(env_get("SMTP_HOST")).empty() || trim(env_get("SMTP_USER")).empty() || trim(env_get("SMTP_PASS")).empty()) {
        log_warn("[mail] SMTP не настроен в .env (пропуск отправки)");
        return true;
    }
    mail_broker().enqueue(MailJob{ to, subject, body });
    return true;
}

// Native Production HTTP/HTTPS Client (pure sockets + OpenSSL/Schannel, zero shell/curl calls)
inline Array http_request(
    const std::string& method_raw,
    const std::string& url_raw,
    const Array& headers = Array{},
    const std::string& body = "",
    int64_t timeout_ms = 15000
) {
    Array res;
    res.is_list = false;
    res.set("status", "0");
    res.set("ok", "false");
    res.set("body", "");
    res.set("headers", "");

    std::string url = safe_url(url_raw);
    if (url.empty()) return res;

    bool is_https = false;
    std::string rest;
    if (str_starts_with(url, "https://")) {
        is_https = true;
        rest = url.substr(8);
    } else if (str_starts_with(url, "http://")) {
        is_https = false;
        rest = url.substr(7);
    } else {
        return res;
    }

    auto slash = rest.find('/');
    std::string host_port = (slash == std::string::npos) ? rest : rest.substr(0, slash);
    std::string path = (slash == std::string::npos) ? "/" : rest.substr(slash);
    if (host_port.empty()) return res;

    std::string host = host_port;
    int port = is_https ? 443 : 80;
    auto colon = host_port.rfind(':');
    if (colon != std::string::npos && host_port.find(']') == std::string::npos) {
        host = host_port.substr(0, colon);
        int parsed_port = static_cast<int>(to_int(host_port.substr(colon + 1)));
        if (parsed_port > 0 && parsed_port <= 65535) port = parsed_port;
    }
    if (host.empty()) return res;

    std::string method = strtoupper(trim(method_raw));
    if (method != "GET" && method != "POST" && method != "PUT" && method != "PATCH" &&
        method != "DELETE" && method != "HEAD" && method != "OPTIONS") {
        method = "GET";
    }

    int tsec = static_cast<int>((timeout_ms > 0) ? ((timeout_ms + 999) / 1000) : 15);
    if (tsec < 1) tsec = 1;
    if (tsec > 120) tsec = 120;

    NativeTlsSocket client;
    std::string err;
    if (!client.connect_tcp(host, port, tsec, err)) {
        return res;
    }
    if (is_https) {
        if (!client.start_tls(host, err)) {
            return res;
        }
    }

    std::string req = method + " " + path + " HTTP/1.1\r\n";
    req += "Host: " + host_port + "\r\n";
    req += "Connection: close\r\n";
    req += "User-Agent: VPHP/1.8\r\n";

    bool has_cl = false;
    for (const auto& [hk, hv] : headers.entries) {
        std::string clean_k = trim(hk);
        std::string clean_v = trim(hv);
        bool safe = !clean_k.empty();
        for (char c : clean_k) if (c == '\r' || c == '\n' || c == ':') safe = false;
        for (char c : clean_v) if (c == '\r' || c == '\n') safe = false;
        if (safe) {
            if (strtolower(clean_k) == "content-length") has_cl = true;
            req += clean_k + ": " + clean_v + "\r\n";
        }
    }
    if (!body.empty() && !has_cl) {
        req += "Content-Length: " + std::to_string(body.size()) + "\r\n";
    }
    req += "\r\n";
    req += body;

    if (!client.write_all(req)) {
        return res;
    }

    std::string raw_resp;
    while (client.read_more()) {
        raw_resp.append(client.plain_buf);
        client.plain_buf.clear();
        if (raw_resp.size() > 32 * 1024 * 1024) break; // 32MB safety cap
    }

    auto hdr_end = raw_resp.find("\r\n\r\n");
    std::string raw_hdr = (hdr_end == std::string::npos) ? raw_resp : raw_resp.substr(0, hdr_end);
    std::string raw_body = (hdr_end == std::string::npos) ? "" : raw_resp.substr(hdr_end + 4);

    // Decode chunked transfer encoding if present
    if (strtolower(raw_hdr).find("transfer-encoding: chunked") != std::string::npos) {
        std::string decoded;
        size_t p = 0;
        while (p < raw_body.size()) {
            auto crlf = raw_body.find("\r\n", p);
            if (crlf == std::string::npos) break;
            std::string hex_len = trim(raw_body.substr(p, crlf - p));
            auto semi = hex_len.find(';');
            if (semi != std::string::npos) hex_len = hex_len.substr(0, semi);
            size_t chunk_len = 0;
            try { chunk_len = std::stoull(hex_len, nullptr, 16); } catch (...) { break; }
            p = crlf + 2;
            if (chunk_len == 0 || p + chunk_len > raw_body.size()) break;
            decoded.append(raw_body, p, chunk_len);
            p += chunk_len + 2;
        }
        raw_body = std::move(decoded);
    }

    int64_t status_code = 0;
    size_t pos = 0;
    while (pos < raw_hdr.size()) {
        auto nl = raw_hdr.find('\n', pos);
        std::string line = (nl == std::string::npos) ? raw_hdr.substr(pos) : raw_hdr.substr(pos, nl - pos);
        if (str_starts_with(line, "HTTP/")) {
            auto sp = line.find(' ');
            if (sp != std::string::npos) {
                status_code = to_int(trim(line.substr(sp + 1)));
            }
        }
        if (nl == std::string::npos) break;
        pos = nl + 1;
    }

    res.set("status", std::to_string(status_code));
    res.set("ok", (status_code >= 200 && status_code < 300) ? "true" : "false");
    res.set("body", raw_body);
    res.set("headers", trim(raw_hdr));
    return res;
}

inline std::string http_get(const std::string& url) {
    Array r = http_request("GET", url);
    return r.get("body");
}

inline std::string http_post_json(const std::string& url, const std::string& json_body) {
    Array hdrs;
    hdrs.is_list = false;
    hdrs.set("Content-Type", "application/json");
    Array r = http_request("POST", url, hdrs, json_body);
    return r.get("body");
}

inline int64_t http_request_async(
    const std::string& method_raw,
    const std::string& url_raw,
    const Array& headers = Array{},
    const std::string& body = "",
    int64_t timeout_ms = 15000
) {
    return fork_task([method_raw, url_raw, headers, body, timeout_ms]() {
        return json_encode(http_request(method_raw, url_raw, headers, body, timeout_ms));
    });
}

// Non-blocking async HTTP calls (returns Future ID; await via wait($id) or fire-and-forget!)
inline int64_t http_get_async(const std::string& url) {
    return fork_task([url]() { return http_get(url); });
}

inline int64_t http_post_json_async(const std::string& url, const std::string& json_body) {
    return fork_task([url, json_body]() { return http_post_json(url, json_body); });
}

inline std::string extract_html_meta(const std::string& html, const std::string& key) {
    std::string low = strtolower(html);
    std::string klow = strtolower(key);
    size_t pos = low.find(klow);
    if (pos == std::string::npos) return "";
    size_t tag_start = low.rfind("<meta", pos);
    size_t tag_end = low.find('>', pos);
    if (tag_start == std::string::npos || tag_end == std::string::npos || tag_end - tag_start > 512) return "";
    std::string tag = html.substr(tag_start, tag_end - tag_start + 1);
    std::string tag_low = low.substr(tag_start, tag_end - tag_start + 1);
    size_t cp = tag_low.find("content=");
    if (cp == std::string::npos) return "";
    cp += 8;
    if (cp >= tag.size()) return "";
    char q = tag[cp];
    if (q == '"' || q == '\'') {
        size_t endq = tag.find(q, cp + 1);
        if (endq != std::string::npos) return trim(sanitize_text(tag.substr(cp + 1, endq - cp - 1)));
    }
    return "";
}

inline bool is_private_ip(const std::string& ip);

inline std::string link_preview_fetch(const std::string& raw_url) {
    std::string url = safe_url(raw_url);
    if (url.empty() || url.size() > 512) return "{}";
    for (char c : url) {
        if (c == '"' || c == '\'' || c == '`' || c == '$' || c == ';' || c == '|' || c == '&' || c == '<' || c == '>' || c == '\n' || c == '\r' || c == ' ') {
            return "{}";
        }
    }
    size_t scheme_end = url.find("://");
    if (scheme_end == std::string::npos) return "{}";
    std::string rest = url.substr(scheme_end + 3);
    size_t slash = rest.find('/');
    std::string hostport = (slash == std::string::npos) ? rest : rest.substr(0, slash);
    size_t colon = hostport.find(':');
    std::string host = strtolower((colon == std::string::npos) ? hostport : hostport.substr(0, colon));
    if (host.empty() || host == "localhost" || is_private_ip(host) ||
        str_ends_with(host, ".local") || str_ends_with(host, ".internal") || host == "169.254.169.254") {
        return "{}";
    }
    std::string ck = "linkprev:" + sha256_hex(url);
    std::string cached = cache_get(ck);
    if (!cached.empty()) return cached;

    std::string out_file = gen_id("lp") + ".tmp";
    std::string cmd = "curl -sL --max-time 3 --max-redirs 3 --range 0-65535 -A \"VondicBot/1.0\" \"" + url + "\" -o \"" + out_file + "\"";
    std::system(cmd.c_str());
    std::ifstream in(out_file, std::ios::binary);
    std::string html((std::istreambuf_iterator<char>(in)), std::istreambuf_iterator<char>());
    in.close();
    std::remove(out_file.c_str());

    std::string title = extract_html_meta(html, "og:title");
    if (title.empty()) {
        std::string low = strtolower(html);
        size_t t1 = low.find("<title");
        if (t1 != std::string::npos) {
            size_t gt = low.find('>', t1);
            size_t t2 = low.find("</title>", gt == std::string::npos ? t1 : gt);
            if (gt != std::string::npos && t2 != std::string::npos && t2 > gt && (t2 - gt) < 300) {
                title = trim(sanitize_text(html.substr(gt + 1, t2 - gt - 1)));
            }
        }
    }
    std::string desc = extract_html_meta(html, "og:description");
    if (desc.empty()) desc = extract_html_meta(html, "name=\"description\"");
    std::string image = safe_url(extract_html_meta(html, "og:image"));
    if (title.size() > 140) title = title.substr(0, 140);
    if (desc.size() > 220) desc = desc.substr(0, 220);

    std::string out = "{\"url\":";
    pg_append_json_escaped(out, url);
    out += ",\"domain\":";
    pg_append_json_escaped(out, host);
    out += ",\"title\":";
    pg_append_json_escaped(out, title.empty() ? host : title);
    out += ",\"description\":";
    pg_append_json_escaped(out, desc);
    out += ",\"image\":";
    pg_append_json_escaped(out, image);
    out += "}";
    cache_set(ck, out, 600);
    return out;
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
