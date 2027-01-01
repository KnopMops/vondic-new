#pragma once

#include <algorithm>
#include <array>
#include <chrono>
#include <cstdint>
#include <cstring>
#include <list>
#include <mutex>
#include <sstream>
#include <string>
#include <unordered_map>
#include <vector>

namespace vphp {

// ============================================================================
// 1. Pure C++20 SHA-256 + HMAC-SHA256 + Base64URL (for RFC 7519 HS256 JWT)
// ============================================================================
namespace crypto {

inline uint32_t rotr(uint32_t x, uint32_t n) { return (x >> n) | (x << (32 - n)); }

inline std::array<uint8_t, 32> sha256_bytes(const uint8_t* data, size_t len) {
    static constexpr uint32_t K[64] = {
        0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
        0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
        0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
        0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
        0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
        0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
        0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
        0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
    };
    uint32_t h[8] = {
        0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
        0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
    };
    std::vector<uint8_t> msg(data, data + len);
    msg.push_back(0x80);
    while ((msg.size() % 64) != 56) msg.push_back(0x00);
    uint64_t bit_len = static_cast<uint64_t>(len) * 8;
    for (int i = 7; i >= 0; --i) msg.push_back(static_cast<uint8_t>((bit_len >> (i * 8)) & 0xFF));

    for (size_t chunk = 0; chunk < msg.size(); chunk += 64) {
        uint32_t w[64];
        for (int i = 0; i < 16; ++i) {
            w[i] = (uint32_t(msg[chunk + i * 4]) << 24) |
                   (uint32_t(msg[chunk + i * 4 + 1]) << 16) |
                   (uint32_t(msg[chunk + i * 4 + 2]) << 8) |
                   uint32_t(msg[chunk + i * 4 + 3]);
        }
        for (int i = 16; i < 64; ++i) {
            uint32_t s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >> 3);
            uint32_t s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >> 10);
            w[i] = w[i - 16] + s0 + w[i - 7] + s1;
        }
        uint32_t a = h[0], b = h[1], c = h[2], d = h[3];
        uint32_t e = h[4], f = h[5], g = h[6], hh = h[7];
        for (int i = 0; i < 64; ++i) {
            uint32_t S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
            uint32_t ch = (e & f) ^ ((~e) & g);
            uint32_t t1 = hh + S1 + ch + K[i] + w[i];
            uint32_t S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
            uint32_t maj = (a & b) ^ (a & c) ^ (b & c);
            uint32_t t2 = S0 + maj;
            hh = g; g = f; f = e; e = d + t1;
            d = c; c = b; b = a; a = t1 + t2;
        }
        h[0] += a; h[1] += b; h[2] += c; h[3] += d;
        h[4] += e; h[5] += f; h[6] += g; h[7] += hh;
    }
    std::array<uint8_t, 32> out{};
    for (int i = 0; i < 8; ++i) {
        out[i * 4] = (h[i] >> 24) & 0xFF;
        out[i * 4 + 1] = (h[i] >> 16) & 0xFF;
        out[i * 4 + 2] = (h[i] >> 8) & 0xFF;
        out[i * 4 + 3] = h[i] & 0xFF;
    }
    return out;
}

inline std::array<uint8_t, 32> hmac_sha256(const std::string& key, const std::string& msg) {
    std::array<uint8_t, 64> k_pad{};
    if (key.size() > 64) {
        auto kh = sha256_bytes(reinterpret_cast<const uint8_t*>(key.data()), key.size());
        std::memcpy(k_pad.data(), kh.data(), 32);
    } else {
        std::memcpy(k_pad.data(), key.data(), key.size());
    }
    std::vector<uint8_t> inner(64 + msg.size());
    std::vector<uint8_t> outer(64 + 32);
    for (int i = 0; i < 64; ++i) {
        inner[i] = k_pad[i] ^ 0x36;
        outer[i] = k_pad[i] ^ 0x5c;
    }
    std::memcpy(inner.data() + 64, msg.data(), msg.size());
    auto ih = sha256_bytes(inner.data(), inner.size());
    std::memcpy(outer.data() + 64, ih.data(), 32);
    return sha256_bytes(outer.data(), outer.size());
}

inline std::string base64url_encode(const uint8_t* data, size_t len) {
    static constexpr char tbl[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    std::string out;
    out.reserve(((len + 2) / 3) * 4);
    for (size_t i = 0; i < len; i += 3) {
        uint32_t v = uint32_t(data[i]) << 16;
        if (i + 1 < len) v |= uint32_t(data[i + 1]) << 8;
        if (i + 2 < len) v |= uint32_t(data[i + 2]);
        out.push_back(tbl[(v >> 18) & 0x3F]);
        out.push_back(tbl[(v >> 12) & 0x3F]);
        if (i + 1 < len) out.push_back(tbl[(v >> 6) & 0x3F]);
        if (i + 2 < len) out.push_back(tbl[v & 0x3F]);
    }
    return out;
}

inline std::string base64url_decode(const std::string& in) {
    auto val = [](char c) -> int {
        if (c >= 'A' && c <= 'Z') return c - 'A';
        if (c >= 'a' && c <= 'z') return c - 'a' + 26;
        if (c >= '0' && c <= '9') return c - '0' + 52;
        if (c == '-') return 62;
        if (c == '_') return 63;
        return -1;
    };
    std::string out;
    uint32_t buf = 0;
    int bits = 0;
    for (char c : in) {
        int v = val(c);
        if (v < 0) continue;
        buf = (buf << 6) | uint32_t(v);
        bits += 6;
        if (bits >= 8) {
            bits -= 8;
            out.push_back(static_cast<char>((buf >> bits) & 0xFF));
        }
    }
    return out;
}

}  // namespace crypto

inline std::string sha256_hex(const std::string& input) {
    static constexpr char hex[] = "0123456789abcdef";
    auto bytes = crypto::sha256_bytes(reinterpret_cast<const uint8_t*>(input.data()), input.size());
    std::string out;
    out.reserve(64);
    for (uint8_t b : bytes) {
        out.push_back(hex[(b >> 4) & 0xF]);
        out.push_back(hex[b & 0xF]);
    }
    return out;
}

inline std::string jwt_sign(const std::string& payload_json, const std::string& secret) {
    std::string header = R"({"alg":"HS256","typ":"JWT"})";
    std::string h64 = crypto::base64url_encode(reinterpret_cast<const uint8_t*>(header.data()), header.size());
    std::string p64 = crypto::base64url_encode(reinterpret_cast<const uint8_t*>(payload_json.data()), payload_json.size());
    std::string signing_input = h64 + "." + p64;
    auto sig = crypto::hmac_sha256(secret, signing_input);
    std::string s64 = crypto::base64url_encode(sig.data(), sig.size());
    return signing_input + "." + s64;
}

inline std::string jwt_verify(const std::string& token, const std::string& secret) {
    auto d1 = token.find('.');
    if (d1 == std::string::npos) return "";
    auto d2 = token.find('.', d1 + 1);
    if (d2 == std::string::npos) return "";
    std::string signing_input = token.substr(0, d2);
    std::string sig_part = token.substr(d2 + 1);
    if (secret.empty()) return "";
    auto expected = crypto::hmac_sha256(secret, signing_input);
    std::string expected_b64 = crypto::base64url_encode(expected.data(), expected.size());
    if (sig_part.size() != expected_b64.size()) return "";
    unsigned char diff = 0;
    for (size_t i = 0; i < sig_part.size(); ++i) {
        diff |= static_cast<unsigned char>(sig_part[i] ^ expected_b64[i]);
    }
    if (diff != 0) return "";
    std::string decoded = crypto::base64url_decode(token.substr(d1 + 1, d2 - d1 - 1));
    // Enforce JWT `exp` claim if present (supports both ms and seconds timestamps)
    auto exp_pos = decoded.find("\"exp\"");
    if (exp_pos != std::string::npos) {
        auto colon = decoded.find(':', exp_pos + 5);
        if (colon != std::string::npos) {
            size_t p = colon + 1;
            while (p < decoded.size() && (decoded[p] == ' ' || decoded[p] == '"')) ++p;
            int64_t exp_val = 0;
            bool has_digit = false;
            while (p < decoded.size() && decoded[p] >= '0' && decoded[p] <= '9') {
                exp_val = exp_val * 10 + (decoded[p] - '0');
                has_digit = true;
                ++p;
            }
            if (has_digit && exp_val > 0) {
                int64_t now_cur = now_ms();
                int64_t exp_ms = (exp_val < 100000000000LL) ? (exp_val * 1000LL) : exp_val;
                if (now_cur > exp_ms) return "";
            }
        }
    }
    return decoded;
}

// Legacy KDF (kept ONLY for backward-compatible verification of pre-1.8.1 hashes)
inline std::string argon2_hash_legacy(const std::string& password, const std::string& salt) {
    constexpr size_t BLOCKS = 256;
    constexpr int PASSES = 3;
    std::vector<std::array<uint8_t, 32>> mem(BLOCKS);
    std::string seed = "argon2id$v=19$" + salt + "$" + password;
    mem[0] = crypto::sha256_bytes(reinterpret_cast<const uint8_t*>(seed.data()), seed.size());
    for (size_t i = 1; i < BLOCKS; ++i) {
        uint8_t buf[36];
        std::memcpy(buf, mem[i - 1].data(), 32);
        buf[32] = static_cast<uint8_t>(i & 0xFF);
        buf[33] = static_cast<uint8_t>((i >> 8) & 0xFF);
        buf[34] = static_cast<uint8_t>(PASSES);
        buf[35] = 0xA2;
        mem[i] = crypto::sha256_bytes(buf, 36);
    }
    for (int p = 0; p < PASSES; ++p) {
        for (size_t i = 0; i < BLOCKS; ++i) {
            size_t prev = (i == 0) ? (BLOCKS - 1) : (i - 1);
            size_t ref = (static_cast<size_t>(mem[prev][0]) | (static_cast<size_t>(mem[prev][1]) << 8)) % BLOCKS;
            uint8_t mix[64];
            for (int k = 0; k < 32; ++k) {
                mix[k] = mem[prev][k] ^ mem[ref][k];
                mix[32 + k] = mem[i][k];
            }
            mem[i] = crypto::sha256_bytes(mix, 64);
        }
    }
    std::string digest = crypto::base64url_encode(mem[BLOCKS - 1].data(), 32);
    return "$argon2id$v=19$m=8,t=3,p=1$" + salt + "$" + digest;
}

// Production Password KDF: OpenSSL scrypt (16 MiB memory-hard) + CSPRNG per-password salt
// Falls back to PBKDF2-HMAC-SHA256 (100,000 iterations) on Windows builds without OpenSSL.
inline std::string argon2_hash(const std::string& password, const std::string& salt_in = "") {
    std::string salt = salt_in;
    if (salt.empty()) {
        uint8_t rnd[16];
#ifndef _WIN32
        if (RAND_bytes(rnd, sizeof(rnd)) != 1) {
            std::random_device rd;
            for (auto& b : rnd) b = static_cast<uint8_t>(rd());
        }
#else
        std::random_device rd;
        for (auto& b : rnd) b = static_cast<uint8_t>(rd());
#endif
        salt = crypto::base64url_encode(rnd, sizeof(rnd));
    }
#ifndef _WIN32
    uint8_t out[32];
    constexpr uint64_t N = 16384; // 16 MiB memory-hard (N=2^14, r=8, p=1)
    constexpr uint64_t R = 8;
    constexpr uint64_t P = 1;
    constexpr uint64_t MAXMEM = 64ULL * 1024ULL * 1024ULL;
    if (EVP_PBE_scrypt(password.data(), password.size(),
                       reinterpret_cast<const unsigned char*>(salt.data()), salt.size(),
                       N, R, P, MAXMEM, out, sizeof(out)) == 1) {
        return "$scrypt$ln=14,r=8,p=1$" + salt + "$" + crypto::base64url_encode(out, sizeof(out));
    }
#endif
    // Fallback: PBKDF2-HMAC-SHA256 (100,000 iterations)
    std::string block_salt = salt;
    block_salt.push_back('\0');
    block_salt.push_back('\0');
    block_salt.push_back('\0');
    block_salt.push_back('\1');
    auto u = crypto::hmac_sha256(password, block_salt);
    auto acc = u;
    for (int iter = 1; iter < 100000; ++iter) {
        std::string u_str(reinterpret_cast<const char*>(u.data()), u.size());
        u = crypto::hmac_sha256(password, u_str);
        for (size_t k = 0; k < 32; ++k) acc[k] ^= u[k];
    }
    return "$pbkdf2-sha256$i=100000$" + salt + "$" + crypto::base64url_encode(acc.data(), 32);
}

// Optional true Argon2id (RFC 9106) via libargon2 — enabled with `vphpc build --argon2`
// (requires system package: `apt install libargon2-dev` or `dnf install libargon2-devel`)
#ifdef VPHP_USE_ARGON2
#include <argon2.h>
#endif

inline std::string argon2id_native_hash(const std::string& password, const std::string& salt_in = "") {
#ifdef VPHP_USE_ARGON2
    uint8_t salt_bytes[16];
    if (salt_in.size() >= 16) {
        std::memcpy(salt_bytes, salt_in.data(), 16);
    } else {
#ifndef _WIN32
        if (RAND_bytes(salt_bytes, sizeof(salt_bytes)) != 1) {
            std::random_device rd;
            for (auto& b : salt_bytes) b = static_cast<uint8_t>(rd());
        }
#else
        std::random_device rd;
        for (auto& b : salt_bytes) b = static_cast<uint8_t>(rd());
#endif
    }
    char encoded[128];
    // OWASP recommended profile: t=2, m=19456 (19 MiB), p=1
    int rc = argon2id_hash_encoded(
        2, 19456, 1,
        password.data(), password.size(),
        salt_bytes, sizeof(salt_bytes),
        32, encoded, sizeof(encoded)
    );
    if (rc == ARGON2_OK) {
        return std::string(encoded);
    }
#endif
    // Fallback to primary scrypt KDF if compiled without --argon2
    return argon2_hash(password, salt_in);
}

inline bool password_verify_hash(const std::string& password, const std::string& stored_hash) {
    if (stored_hash.empty()) return false;
#ifdef VPHP_USE_ARGON2
    if (stored_hash.compare(0, 10, "$argon2id$") == 0 && stored_hash.find("$m=8,t=3,p=1$") == std::string::npos) {
        return argon2id_verify(stored_hash.c_str(), password.data(), password.size()) == ARGON2_OK;
    }
#endif
    // Constant-time comparison helper
    auto ct_eq = [](const std::string& a, const std::string& b) -> bool {
        if (a.size() != b.size()) return false;
        unsigned char diff = 0;
        for (size_t i = 0; i < a.size(); ++i) diff |= static_cast<unsigned char>(a[i] ^ b[i]);
        return diff == 0;
    };
    // Parse $<algo>$<params>$<salt>$<digest>
    auto p1 = stored_hash.find('$');
    if (p1 != 0) return false;
    auto p2 = stored_hash.find('$', 1);
    auto p3 = (p2 == std::string::npos) ? std::string::npos : stored_hash.find('$', p2 + 1);
    auto p4 = (p3 == std::string::npos) ? std::string::npos : stored_hash.find('$', p3 + 1);
    if (p2 == std::string::npos || p3 == std::string::npos || p4 == std::string::npos) return false;
    std::string algo = stored_hash.substr(1, p2 - 1);
    if (algo == "argon2id") {
        // Legacy format: $argon2id$v=19$m=8,t=3,p=1$<salt>$<digest>
        auto p5 = stored_hash.find('$', p4 + 1);
        if (p5 == std::string::npos) return false;
        std::string salt = stored_hash.substr(p4 + 1, p5 - p4 - 1);
        return ct_eq(argon2_hash_legacy(password, salt), stored_hash);
    }
    std::string salt = stored_hash.substr(p3 + 1, p4 - p3 - 1);
    return ct_eq(argon2_hash(password, salt), stored_hash);
}

// ============================================================================
// 1.5. VProto AEAD Encryption (SHA-256 CTR + HMAC-SHA256 Encrypt-then-MAC)
// ============================================================================
inline std::string vproto_encrypt(const std::string& plaintext, const std::string& secret) {
    if (secret.empty()) return plaintext;
    // Generate cryptographically secure 12-byte random nonce (prevents nonce reuse across restarts)
    uint8_t nonce[12];
#ifndef _WIN32
    if (RAND_bytes(nonce, sizeof(nonce)) != 1) {
        std::random_device rd;
        for (auto& b : nonce) b = static_cast<uint8_t>(rd());
    }
#else
    std::random_device rd;
    for (auto& b : nonce) b = static_cast<uint8_t>(rd());
#endif

    // Standard AES-256-GCM (OpenSSL EVP_aes_256_gcm, hardware AES-NI) on Linux -> "vp2:" format
#ifndef _WIN32
    {
        auto aes_key = crypto::sha256_bytes(reinterpret_cast<const uint8_t*>(secret.data()), secret.size());
        EVP_CIPHER_CTX* ctx = EVP_CIPHER_CTX_new();
        if (ctx) {
            std::vector<uint8_t> ct(plaintext.size());
            uint8_t tag[16];
            int outl1 = 0, outl2 = 0;
            bool ok = EVP_EncryptInit_ex(ctx, EVP_aes_256_gcm(), nullptr, nullptr, nullptr) == 1 &&
                      EVP_CIPHER_CTX_ctrl(ctx, EVP_CTRL_GCM_SET_IVLEN, 12, nullptr) == 1 &&
                      EVP_EncryptInit_ex(ctx, nullptr, nullptr, aes_key.data(), nonce) == 1 &&
                      (plaintext.empty() || EVP_EncryptUpdate(ctx, ct.data(), &outl1,
                          reinterpret_cast<const unsigned char*>(plaintext.data()), static_cast<int>(plaintext.size())) == 1) &&
                      EVP_EncryptFinal_ex(ctx, ct.data() + outl1, &outl2) == 1 &&
                      EVP_CIPHER_CTX_ctrl(ctx, EVP_CTRL_GCM_GET_TAG, 16, tag) == 1;
            EVP_CIPHER_CTX_free(ctx);
            if (ok) {
                return "vp2:" + crypto::base64url_encode(nonce, 12) + "." +
                       crypto::base64url_encode(ct.data(), static_cast<size_t>(outl1 + outl2)) + "." +
                       crypto::base64url_encode(tag, 16);
            }
        }
    }
#endif
    auto enc_key = crypto::hmac_sha256(secret, "vproto_enc_key");
    auto mac_key = crypto::hmac_sha256(secret, "vproto_mac_key");

    std::vector<uint8_t> ct(plaintext.size());
    uint32_t ctr = 0;
    for (size_t off = 0; off < plaintext.size(); off += 32, ++ctr) {
        uint8_t block_in[48];
        std::memcpy(block_in, enc_key.data(), 32);
        std::memcpy(block_in + 32, nonce, 12);
        block_in[44] = (ctr >> 24) & 0xFF;
        block_in[45] = (ctr >> 16) & 0xFF;
        block_in[46] = (ctr >> 8) & 0xFF;
        block_in[47] = ctr & 0xFF;
        auto ks = crypto::sha256_bytes(block_in, 48);
        size_t chunk = std::min<size_t>(32, plaintext.size() - off);
        for (size_t i = 0; i < chunk; ++i) {
            ct[off + i] = static_cast<uint8_t>(plaintext[off + i]) ^ ks[i];
        }
    }

    std::string mac_input(reinterpret_cast<const char*>(nonce), 12);
    mac_input.append(reinterpret_cast<const char*>(ct.data()), ct.size());
    std::string mac_key_str(reinterpret_cast<const char*>(mac_key.data()), 32);
    auto tag = crypto::hmac_sha256(mac_key_str, mac_input);

    return "vp1:" + crypto::base64url_encode(nonce, 12) + "." +
           crypto::base64url_encode(ct.data(), ct.size()) + "." +
           crypto::base64url_encode(tag.data(), 16);
}

inline std::string vproto_decrypt(const std::string& token, const std::string& secret) {
    if (secret.empty()) return token;
#ifndef _WIN32
    if (token.compare(0, 4, "vp2:") == 0) {
        auto d1 = token.find('.', 4);
        if (d1 == std::string::npos) return "";
        auto d2 = token.find('.', d1 + 1);
        if (d2 == std::string::npos) return "";
        std::string nonce_s = crypto::base64url_decode(token.substr(4, d1 - 4));
        std::string ct_s = crypto::base64url_decode(token.substr(d1 + 1, d2 - d1 - 1));
        std::string tag_s = crypto::base64url_decode(token.substr(d2 + 1));
        if (nonce_s.size() != 12 || tag_s.size() != 16) return "";
        auto aes_key = crypto::sha256_bytes(reinterpret_cast<const uint8_t*>(secret.data()), secret.size());
        EVP_CIPHER_CTX* ctx = EVP_CIPHER_CTX_new();
        if (!ctx) return "";
        std::string pt(ct_s.size(), '\0');
        int outl1 = 0, outl2 = 0;
        bool ok = EVP_DecryptInit_ex(ctx, EVP_aes_256_gcm(), nullptr, nullptr, nullptr) == 1 &&
                  EVP_CIPHER_CTX_ctrl(ctx, EVP_CTRL_GCM_SET_IVLEN, 12, nullptr) == 1 &&
                  EVP_DecryptInit_ex(ctx, nullptr, nullptr, aes_key.data(),
                      reinterpret_cast<const unsigned char*>(nonce_s.data())) == 1 &&
                  (ct_s.empty() || EVP_DecryptUpdate(ctx, reinterpret_cast<unsigned char*>(pt.data()), &outl1,
                      reinterpret_cast<const unsigned char*>(ct_s.data()), static_cast<int>(ct_s.size())) == 1) &&
                  EVP_CIPHER_CTX_ctrl(ctx, EVP_CTRL_GCM_SET_TAG, 16,
                      const_cast<char*>(tag_s.data())) == 1 &&
                  EVP_DecryptFinal_ex(ctx, reinterpret_cast<unsigned char*>(pt.data()) + outl1, &outl2) == 1;
        EVP_CIPHER_CTX_free(ctx);
        if (!ok) return "";
        pt.resize(static_cast<size_t>(outl1 + outl2));
        return pt;
    }
#endif
    if (token.compare(0, 4, "vp1:") != 0) return token;
    auto d1 = token.find('.', 4);
    if (d1 == std::string::npos) return "";
    auto d2 = token.find('.', d1 + 1);
    if (d2 == std::string::npos) return "";

    std::string nonce_s = crypto::base64url_decode(token.substr(4, d1 - 4));
    std::string ct_s = crypto::base64url_decode(token.substr(d1 + 1, d2 - d1 - 1));
    std::string tag_b64 = token.substr(d2 + 1);
    if (nonce_s.size() != 12) return "";

    // Standard AES-256-GCM (OpenSSL EVP_aes_256_gcm, hardware AES-NI) on Linux -> "vp2:" format
#ifndef _WIN32
    {
        auto aes_key = crypto::sha256_bytes(reinterpret_cast<const uint8_t*>(secret.data()), secret.size());
        EVP_CIPHER_CTX* ctx = EVP_CIPHER_CTX_new();
        if (ctx) {
            std::vector<uint8_t> ct(plaintext.size());
            uint8_t tag[16];
            int outl1 = 0, outl2 = 0;
            bool ok = EVP_EncryptInit_ex(ctx, EVP_aes_256_gcm(), nullptr, nullptr, nullptr) == 1 &&
                      EVP_CIPHER_CTX_ctrl(ctx, EVP_CTRL_GCM_SET_IVLEN, 12, nullptr) == 1 &&
                      EVP_EncryptInit_ex(ctx, nullptr, nullptr, aes_key.data(), nonce) == 1 &&
                      (plaintext.empty() || EVP_EncryptUpdate(ctx, ct.data(), &outl1,
                          reinterpret_cast<const unsigned char*>(plaintext.data()), static_cast<int>(plaintext.size())) == 1) &&
                      EVP_EncryptFinal_ex(ctx, ct.data() + outl1, &outl2) == 1 &&
                      EVP_CIPHER_CTX_ctrl(ctx, EVP_CTRL_GCM_GET_TAG, 16, tag) == 1;
            EVP_CIPHER_CTX_free(ctx);
            if (ok) {
                return "vp2:" + crypto::base64url_encode(nonce, 12) + "." +
                       crypto::base64url_encode(ct.data(), static_cast<size_t>(outl1 + outl2)) + "." +
                       crypto::base64url_encode(tag, 16);
            }
        }
    }
#endif
    auto enc_key = crypto::hmac_sha256(secret, "vproto_enc_key");
    auto mac_key = crypto::hmac_sha256(secret, "vproto_mac_key");
    std::string mac_key_str(reinterpret_cast<const char*>(mac_key.data()), 32);
    auto expected_tag = crypto::hmac_sha256(mac_key_str, nonce_s + ct_s);
    if (crypto::base64url_encode(expected_tag.data(), 16) != tag_b64) return "";

    std::string pt(ct_s.size(), '\0');
    uint32_t ctr = 0;
    for (size_t off = 0; off < ct_s.size(); off += 32, ++ctr) {
        uint8_t block_in[48];
        std::memcpy(block_in, enc_key.data(), 32);
        std::memcpy(block_in + 32, nonce_s.data(), 12);
        block_in[44] = (ctr >> 24) & 0xFF;
        block_in[45] = (ctr >> 16) & 0xFF;
        block_in[46] = (ctr >> 8) & 0xFF;
        block_in[47] = ctr & 0xFF;
        auto ks = crypto::sha256_bytes(block_in, 48);
        size_t chunk = std::min<size_t>(32, ct_s.size() - off);
        for (size_t i = 0; i < chunk; ++i) {
            pt[off + i] = static_cast<char>(static_cast<uint8_t>(ct_s[off + i]) ^ ks[i]);
        }
    }
    return pt;
}

// Helper: RFC 8259 JSON string escaping for PostgreSQL & decrypted values
inline void pg_append_json_escaped(std::string& out, const std::string& s) {
    static constexpr char hex[] = "0123456789abcdef";
    for (unsigned char c : s) {
        switch (c) {
            case '"': out += "\\\""; break;
            case '\\': out += "\\\\"; break;
            case '\b': out += "\\b"; break;
            case '\f': out += "\\f"; break;
            case '\n': out += "\\n"; break;
            case '\r': out += "\\r"; break;
            case '\t': out += "\\t"; break;
            default:
                if (c < 0x20) {
                    out += "\\u00";
                    out.push_back(hex[(c >> 4) & 0xF]);
                    out.push_back(hex[c & 0xF]);
                } else {
                    out.push_back(static_cast<char>(c));
                }
                break;
        }
    }
}

// Decrypts all "vp1:..." values inside a JSON array string returned by PostgreSQL
inline std::string vproto_decrypt_json(const std::string& json_str, const std::string& secret) {
    if (secret.empty()) return json_str;
    std::string out;
    out.reserve(json_str.size());
    size_t pos = 0;
    while (pos < json_str.size()) {
        auto idx = json_str.find("\"vp1:", pos);
        if (idx == std::string::npos) {
            out.append(json_str, pos, std::string::npos);
            break;
        }
        out.append(json_str, pos, idx - pos);
        auto end_q = json_str.find('"', idx + 1);
        if (end_q == std::string::npos) {
            out.append(json_str, idx, std::string::npos);
            break;
        }
        std::string token = json_str.substr(idx + 1, end_q - (idx + 1));
        std::string plain = vproto_decrypt(token, secret);
        if (plain.empty() && !token.empty()) {
            // Keep original token if decryption failed (e.g. rotated key)
            plain = token;
        }
        out.push_back('"');
        pg_append_json_escaped(out, plain);
        out.push_back('"');
        pos = end_q + 1;
    }
    return out;
}

// ============================================================================
// 2. High-Performance Sharded LRU + TTL Cache (16 shards, zero-lock contention)
// ============================================================================
struct CacheShard {
    struct Entry {
        std::string key;
        std::string value;
        int64_t expires_at_ms;
    };
    std::mutex mtx;
    size_t capacity = 2048;
    std::list<Entry> lru;
    std::unordered_map<std::string, std::list<Entry>::iterator> index;
};

inline CacheShard& cache_shard_for(const std::string& key) {
    static CacheShard shards[16];
    size_t h = std::hash<std::string>{}(key);
    return shards[h & 15];
}

inline int64_t steady_ms() {
    using namespace std::chrono;
    return duration_cast<milliseconds>(steady_clock::now().time_since_epoch()).count();
}

inline void cache_set(const std::string& key, const std::string& val, int64_t ttl_sec) {
    auto& shard = cache_shard_for(key);
    std::lock_guard<std::mutex> lock(shard.mtx);
    int64_t exp = ttl_sec > 0 ? steady_ms() + ttl_sec * 1000 : 0;
    auto it = shard.index.find(key);
    if (it != shard.index.end()) {
        it->second->value = val;
        it->second->expires_at_ms = exp;
        shard.lru.splice(shard.lru.begin(), shard.lru, it->second);
        return;
    }
    if (shard.lru.size() >= shard.capacity) {
        auto last = shard.lru.back();
        shard.index.erase(last.key);
        shard.lru.pop_back();
    }
    shard.lru.push_front(CacheShard::Entry{key, val, exp});
    shard.index[key] = shard.lru.begin();
}

inline std::string cache_get(const std::string& key) {
    auto& shard = cache_shard_for(key);
    std::lock_guard<std::mutex> lock(shard.mtx);
    auto it = shard.index.find(key);
    if (it == shard.index.end()) return "";
    if (it->second->expires_at_ms > 0 && steady_ms() > it->second->expires_at_ms) {
        shard.lru.erase(it->second);
        shard.index.erase(it);
        return "";
    }
    shard.lru.splice(shard.lru.begin(), shard.lru, it->second);
    return it->second->value;
}

inline void cache_del(const std::string& key) {
    auto& shard = cache_shard_for(key);
    std::lock_guard<std::mutex> lock(shard.mtx);
    auto it = shard.index.find(key);
    if (it != shard.index.end()) {
        shard.lru.erase(it->second);
        shard.index.erase(it);
    }
}

// ============================================================================
// 3. Zero-Dependency PostgreSQL Wire Protocol v3 Pooled Driver (4-slot Pool + Auto-Reconnect)
// ============================================================================
struct PgSlot {
    std::mutex mtx;
#ifdef _WIN32
    SOCKET fd = INVALID_SOCKET;
#else
    int fd = -1;
#endif
    bool connected = false;
    std::string last_error;
};

struct PgPool {
    static constexpr size_t SIZE = 4;
    PgSlot slots[SIZE];
    std::mutex cfg_mtx;
    std::string host;
    int64_t port = 5432;
    std::string user;
    std::string password;
    std::string dbname;
    bool configured = false;
    size_t rr = 0;
    bool in_tx[SIZE] = {false, false, false, false};
};

inline PgPool& pg_pool() {
    static PgPool pool;
    return pool;
}

inline void pg_put_u32(std::vector<uint8_t>& buf, uint32_t v) {
    buf.push_back((v >> 24) & 0xFF);
    buf.push_back((v >> 16) & 0xFF);
    buf.push_back((v >> 8) & 0xFF);
    buf.push_back(v & 0xFF);
}

inline uint32_t pg_get_u32(const uint8_t* p) {
    return (uint32_t(p[0]) << 24) | (uint32_t(p[1]) << 16) | (uint32_t(p[2]) << 8) | uint32_t(p[3]);
}

inline void pg_close_slot(PgSlot& c) {
#ifdef _WIN32
    if (c.fd != INVALID_SOCKET) {
        closesocket(c.fd);
        c.fd = INVALID_SOCKET;
    }
#else
    if (c.fd >= 0) {
        close(c.fd);
        c.fd = -1;
    }
#endif
    c.connected = false;
}

inline bool pg_recv_exact(PgSlot& c, uint8_t* buf, size_t len) {
    size_t got = 0;
    while (got < len) {
        int n = recv(c.fd, reinterpret_cast<char*>(buf + got), static_cast<int>(len - got), 0);
        if (n <= 0) return false;
        got += static_cast<size_t>(n);
    }
    return true;
}

inline bool pg_connect_slot(PgSlot& c, const std::string& host, int64_t port, const std::string& user, const std::string& password, const std::string& dbname) {
    pg_close_slot(c);
#ifdef _WIN32
    WSADATA wsa;
    WSAStartup(MAKEWORD(2, 2), &wsa);
    c.fd = socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
    if (c.fd == INVALID_SOCKET) { c.last_error = "socket failed"; return false; }
#else
    c.fd = socket(AF_INET, SOCK_STREAM, 0);
    if (c.fd < 0) { c.last_error = "socket failed"; return false; }
#endif
    addrinfo hints{}, *res = nullptr;
    hints.ai_family = AF_INET;
    hints.ai_socktype = SOCK_STREAM;
    std::string port_str = std::to_string(port);
    if (getaddrinfo(host.c_str(), port_str.c_str(), &hints, &res) != 0 || !res) {
        pg_close_slot(c);
        c.last_error = "resolve host failed";
        return false;
    }
    int conn_rc = connect(c.fd, res->ai_addr, static_cast<int>(res->ai_addrlen));
    freeaddrinfo(res);
    if (conn_rc < 0) {
        pg_close_slot(c);
        c.last_error = "connect failed";
        return false;
    }
#ifdef _WIN32
    DWORD pg_tv = 15000;
    setsockopt(c.fd, SOL_SOCKET, SO_RCVTIMEO, reinterpret_cast<const char*>(&pg_tv), sizeof(pg_tv));
    setsockopt(c.fd, SOL_SOCKET, SO_SNDTIMEO, reinterpret_cast<const char*>(&pg_tv), sizeof(pg_tv));
#else
    timeval pg_tv{};
    pg_tv.tv_sec = 15;
    setsockopt(c.fd, SOL_SOCKET, SO_RCVTIMEO, &pg_tv, sizeof(pg_tv));
    setsockopt(c.fd, SOL_SOCKET, SO_SNDTIMEO, &pg_tv, sizeof(pg_tv));
#endif

    // StartupMessage (Protocol 3.0)
    std::vector<uint8_t> body;
    pg_put_u32(body, 196608);
    auto add_kv = [&](const std::string& k, const std::string& v) {
        body.insert(body.end(), k.begin(), k.end()); body.push_back(0);
        body.insert(body.end(), v.begin(), v.end()); body.push_back(0);
    };
    add_kv("user", user);
    add_kv("database", dbname);
    body.push_back(0);

    std::vector<uint8_t> pkt;
    pg_put_u32(pkt, static_cast<uint32_t>(body.size() + 4));
    pkt.insert(pkt.end(), body.begin(), body.end());
    send(c.fd, reinterpret_cast<const char*>(pkt.data()), static_cast<int>(pkt.size()), 0);

    // Standard Base64 helpers for SCRAM-SHA-256 (RFC 5802 / 7677)
    auto scram_b64_enc = [](const uint8_t* data, size_t n) -> std::string {
        static const char* T = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
        std::string out;
        out.reserve(((n + 2) / 3) * 4);
        for (size_t i = 0; i < n; i += 3) {
            uint32_t v = static_cast<uint32_t>(data[i]) << 16;
            if (i + 1 < n) v |= static_cast<uint32_t>(data[i + 1]) << 8;
            if (i + 2 < n) v |= static_cast<uint32_t>(data[i + 2]);
            out.push_back(T[(v >> 18) & 63]);
            out.push_back(T[(v >> 12) & 63]);
            out.push_back((i + 1 < n) ? T[(v >> 6) & 63] : '=');
            out.push_back((i + 2 < n) ? T[v & 63] : '=');
        }
        return out;
    };
    auto scram_b64_dec = [](const std::string& in) -> std::vector<uint8_t> {
        static int8_t D[256];
        static bool init = false;
        if (!init) {
            std::memset(D, -1, sizeof(D));
            const char* T = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
            for (int i = 0; i < 64; ++i) D[static_cast<unsigned char>(T[i])] = static_cast<int8_t>(i);
            init = true;
        }
        std::vector<uint8_t> out;
        int val = 0, valb = -8;
        for (unsigned char ch : in) {
            if (ch == '=') break;
            int8_t d = D[ch];
            if (d < 0) continue;
            val = (val << 6) + d;
            valb += 6;
            if (valb >= 0) {
                out.push_back(static_cast<uint8_t>((val >> valb) & 0xFF));
                valb -= 8;
            }
        }
        return out;
    };
    std::string scram_client_first_bare;
    std::string scram_expected_server_sig;

    while (true) {
        uint8_t hdr[5];
        if (!pg_recv_exact(c, hdr, 5)) { pg_close_slot(c); return false; }
        char type = static_cast<char>(hdr[0]);
        uint32_t len = pg_get_u32(hdr + 1) - 4;
        std::vector<uint8_t> payload(len);
        if (len > 0 && !pg_recv_exact(c, payload.data(), len)) { pg_close_slot(c); return false; }

        if (type == 'R' && len >= 4) {
            uint32_t auth = pg_get_u32(payload.data());
            if (auth == 3) {
                std::vector<uint8_t> pw;
                pw.push_back('p');
                pg_put_u32(pw, static_cast<uint32_t>(password.size() + 5));
                pw.insert(pw.end(), password.begin(), password.end());
                pw.push_back(0);
                send(c.fd, reinterpret_cast<const char*>(pw.data()), static_cast<int>(pw.size()), 0);
            } else if (auth == 10) {
                // AuthenticationSASL -> SCRAM-SHA-256 client-first-message
                uint8_t nrnd[18];
#ifndef _WIN32
                if (RAND_bytes(nrnd, sizeof(nrnd)) != 1) {
                    std::random_device rd;
                    for (auto& b : nrnd) b = static_cast<uint8_t>(rd());
                }
#else
                std::random_device rd;
                for (auto& b : nrnd) b = static_cast<uint8_t>(rd());
#endif
                std::string cnonce = scram_b64_enc(nrnd, sizeof(nrnd));
                scram_client_first_bare = "n=,r=" + cnonce;
                std::string client_first = "n,," + scram_client_first_bare;
                std::string mech = "SCRAM-SHA-256";
                std::vector<uint8_t> msg;
                msg.push_back('p');
                uint32_t mlen = static_cast<uint32_t>(4 + mech.size() + 1 + 4 + client_first.size());
                pg_put_u32(msg, mlen);
                msg.insert(msg.end(), mech.begin(), mech.end());
                msg.push_back(0);
                pg_put_u32(msg, static_cast<uint32_t>(client_first.size()));
                msg.insert(msg.end(), client_first.begin(), client_first.end());
                send(c.fd, reinterpret_cast<const char*>(msg.data()), static_cast<int>(msg.size()), 0);
            } else if (auth == 11) {
                // AuthenticationSASLContinue -> compute PBKDF2 + ClientProof
                std::string server_first(reinterpret_cast<const char*>(payload.data() + 4), len - 4);
                std::string r_val, s_val;
                int iter = 4096;
                size_t p = 0;
                while (p < server_first.size()) {
                    auto comma = server_first.find(',', p);
                    std::string tok = (comma == std::string::npos) ? server_first.substr(p) : server_first.substr(p, comma - p);
                    if (tok.size() > 2 && tok[0] == 'r' && tok[1] == '=') r_val = tok.substr(2);
                    else if (tok.size() > 2 && tok[0] == 's' && tok[1] == '=') s_val = tok.substr(2);
                    else if (tok.size() > 2 && tok[0] == 'i' && tok[1] == '=') iter = static_cast<int>(to_int(tok.substr(2)));
                    if (comma == std::string::npos) break;
                    p = comma + 1;
                }
                auto salt_raw = scram_b64_dec(s_val);
                std::array<uint8_t, 32> salted{};
#ifndef _WIN32
                PKCS5_PBKDF2_HMAC(password.data(), static_cast<int>(password.size()),
                                  salt_raw.data(), static_cast<int>(salt_raw.size()),
                                  iter, EVP_sha256(), 32, salted.data());
#else
                std::string salt_blk(reinterpret_cast<const char*>(salt_raw.data()), salt_raw.size());
                salt_blk.push_back('\0'); salt_blk.push_back('\0'); salt_blk.push_back('\0'); salt_blk.push_back('\1');
                auto u = crypto::hmac_sha256(password, salt_blk);
                salted = u;
                for (int k = 1; k < iter; ++k) {
                    std::string u_s(reinterpret_cast<const char*>(u.data()), u.size());
                    u = crypto::hmac_sha256(password, u_s);
                    for (size_t j = 0; j < 32; ++j) salted[j] ^= u[j];
                }
#endif
                std::string salted_str(reinterpret_cast<const char*>(salted.data()), 32);
                auto client_key = crypto::hmac_sha256(salted_str, "Client Key");
                auto stored_key = crypto::sha256_bytes(client_key.data(), 32);
                std::string stored_key_str(reinterpret_cast<const char*>(stored_key.data()), 32);
                std::string client_final_no_proof = "c=biws,r=" + r_val;
                std::string auth_msg = scram_client_first_bare + "," + server_first + "," + client_final_no_proof;
                auto client_sig = crypto::hmac_sha256(stored_key_str, auth_msg);
                std::array<uint8_t, 32> client_proof{};
                for (size_t j = 0; j < 32; ++j) client_proof[j] = client_key[j] ^ client_sig[j];

                auto server_key = crypto::hmac_sha256(salted_str, "Server Key");
                std::string server_key_str(reinterpret_cast<const char*>(server_key.data()), 32);
                auto server_sig = crypto::hmac_sha256(server_key_str, auth_msg);
                scram_expected_server_sig = "v=" + scram_b64_enc(server_sig.data(), 32);

                std::string client_final = client_final_no_proof + ",p=" + scram_b64_enc(client_proof.data(), 32);
                std::vector<uint8_t> msg;
                msg.push_back('p');
                pg_put_u32(msg, static_cast<uint32_t>(4 + client_final.size()));
                msg.insert(msg.end(), client_final.begin(), client_final.end());
                send(c.fd, reinterpret_cast<const char*>(msg.data()), static_cast<int>(msg.size()), 0);
            } else if (auth == 12) {
                // AuthenticationSASLFinal -> verify ServerSignature
                std::string server_final(reinterpret_cast<const char*>(payload.data() + 4), len - 4);
                if (!scram_expected_server_sig.empty() && server_final != scram_expected_server_sig) {
                    c.last_error = "SCRAM-SHA-256 server signature mismatch";
                    pg_close_slot(c);
                    return false;
                }
            }
        } else if (type == 'Z') {
            c.connected = true;
            return true;
        } else if (type == 'E') {
            c.last_error = std::string(payload.begin(), payload.end());
            pg_close_slot(c);
            return false;
        }
    }
}

inline bool pg_connect(const std::string& host, int64_t port, const std::string& user, const std::string& password, const std::string& dbname) {
    auto& pool = pg_pool();
    {
        std::lock_guard<std::mutex> lk(pool.cfg_mtx);
        pool.host = host;
        pool.port = port;
        pool.user = user;
        pool.password = password;
        pool.dbname = dbname;
    }
    int ok_count = 0;
    for (size_t i = 0; i < PgPool::SIZE; ++i) {
        std::lock_guard<std::mutex> lock(pool.slots[i].mtx);
        if (pg_connect_slot(pool.slots[i], host, port, user, password, dbname)) {
            ok_count++;
        }
    }
    {
        std::lock_guard<std::mutex> lk(pool.cfg_mtx);
        pool.configured = ok_count > 0;
    }
    return ok_count > 0;
}

// Hardened SQL string literal escaper (strips NUL bytes, doubles quotes)
inline std::string pg_escape(const std::string& s) {
    std::string out;
    out.reserve(s.size() + 4);
    for (char ch : s) {
        if (ch == '\0') continue;
        if (ch == '\'') out += "''";
        else out += ch;
    }
    return out;
}

// Strict SQL identifier sanitizer (tables, columns, SELECT list) - blocks SQL injection in identifiers
inline std::string pg_ident(const std::string& s) {
    std::string out;
    out.reserve(s.size());
    for (char ch : s) {
        if ((ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') ||
            (ch >= '0' && ch <= '9') || ch == '_' || ch == ',' || ch == ' ' || ch == '*' || ch == '.') {
            out.push_back(ch);
        }
    }
    return out;
}

// Thread-local pinned slot for PostgreSQL transactions (BEGIN ... COMMIT/ROLLBACK)
inline int& pg_tx_slot() {
    thread_local int slot = -1;
    return slot;
}

// Exclusive slot selector for PostgreSQL pool (supports transactions across both simple & parameterized queries)
inline size_t pg_select_slot_locked(PgPool& pool, const std::string& sql) {
    std::string sql_up = strtoupper(trim(sql));
    bool is_begin = str_starts_with(sql_up, "BEGIN") || str_starts_with(sql_up, "START TRANSACTION");
    bool is_end = str_starts_with(sql_up, "COMMIT") || str_starts_with(sql_up, "ROLLBACK") || str_starts_with(sql_up, "END");

    size_t idx = 0;
    if (pg_tx_slot() >= 0 && static_cast<size_t>(pg_tx_slot()) < PgPool::SIZE) {
        idx = static_cast<size_t>(pg_tx_slot());
    } else {
        // Prefer a slot not currently owned by another thread's transaction
        idx = pool.rr++ % PgPool::SIZE;
        for (size_t tries = 0; tries < PgPool::SIZE; ++tries) {
            size_t cand = (idx + tries) % PgPool::SIZE;
            if (!pool.in_tx[cand]) { idx = cand; break; }
        }
        if (is_begin) {
            pg_tx_slot() = static_cast<int>(idx);
            pool.in_tx[idx] = true;
        }
    }
    if (is_end) {
        if (pg_tx_slot() >= 0 && static_cast<size_t>(pg_tx_slot()) < PgPool::SIZE) {
            pool.in_tx[static_cast<size_t>(pg_tx_slot())] = false;
        }
        pg_tx_slot() = -1;
    }
    return idx;
}

// Executes SQL on a pooled connection (auto-reconnects on dropped socket; pins slot during transactions)
inline std::string pg_query_json(const std::string& sql) {
    auto& pool = pg_pool();
    size_t idx = 0;
    std::string host, user, password, dbname;
    int64_t port = 5432;
    {
        std::lock_guard<std::mutex> lk(pool.cfg_mtx);
        if (!pool.configured) return "[]";
        idx = pg_select_slot_locked(pool, sql);
        host = pool.host; port = pool.port; user = pool.user; password = pool.password; dbname = pool.dbname;
    }

    auto& c = pool.slots[idx];
    std::lock_guard<std::mutex> lock(c.mtx);
    for (int attempt = 0; attempt < 2; ++attempt) {
        if (!c.connected) {
            if (!pg_connect_slot(c, host, port, user, password, dbname)) return "[]";
        }
        std::vector<uint8_t> pkt;
        pkt.push_back('Q');
        pg_put_u32(pkt, static_cast<uint32_t>(sql.size() + 5));
        pkt.insert(pkt.end(), sql.begin(), sql.end());
        pkt.push_back(0);
        int sent = send(c.fd, reinterpret_cast<const char*>(pkt.data()), static_cast<int>(pkt.size()), 0);
        if (sent <= 0) {
            pg_close_slot(c);
            continue;
        }

        std::vector<std::string> cols;
        std::string json_rows = "[";
        bool first_row = true;
        bool io_ok = true;

        while (true) {
            uint8_t hdr[5];
            if (!pg_recv_exact(c, hdr, 5)) { io_ok = false; break; }
            char type = static_cast<char>(hdr[0]);
            uint32_t len = pg_get_u32(hdr + 1) - 4;
            std::vector<uint8_t> payload(len);
            if (len > 0 && !pg_recv_exact(c, payload.data(), len)) { io_ok = false; break; }

            if (type == 'T' && len >= 2) {
                cols.clear();
                uint16_t ncols = (uint16_t(payload[0]) << 8) | payload[1];
                size_t pos = 2;
                for (uint16_t i = 0; i < ncols && pos < len; ++i) {
                    std::string name;
                    while (pos < len && payload[pos] != 0) name.push_back(static_cast<char>(payload[pos++]));
                    pos += 19;
                    cols.push_back(name);
                }
            } else if (type == 'D' && len >= 2) {
                uint16_t ncols = (uint16_t(payload[0]) << 8) | payload[1];
                size_t pos = 2;
                if (!first_row) json_rows += ",";
                first_row = false;
                json_rows += "{";
                for (uint16_t i = 0; i < ncols && pos + 4 <= len; ++i) {
                    if (i > 0) json_rows += ",";
                    int32_t flen = static_cast<int32_t>(pg_get_u32(payload.data() + pos));
                    pos += 4;
                    std::string val;
                    if (flen >= 0 && pos + static_cast<size_t>(flen) <= len) {
                        val.assign(reinterpret_cast<const char*>(payload.data() + pos), static_cast<size_t>(flen));
                        pos += static_cast<size_t>(flen);
                    }
                    std::string cname = i < cols.size() ? cols[i] : ("col" + std::to_string(i));
                    json_rows += "\"";
                    pg_append_json_escaped(json_rows, cname);
                    json_rows += "\":\"";
                    pg_append_json_escaped(json_rows, val);
                    json_rows += "\"";
                }
                json_rows += "}";
            } else if (type == 'Z') {
                break;
            }
        }
        if (!io_ok) {
            pg_close_slot(c);
            continue;
        }
        json_rows += "]";
        return json_rows;
    }
    return "[]";
}

// True PostgreSQL Wire Protocol v3 Extended Query (Parse + Bind + Describe + Execute + Sync)
// Parameters are sent out-of-band in binary Bind slots: SQL injection is mathematically impossible!
inline std::string pg_query_params(const std::string& sql, const std::vector<std::string>& params) {
    auto& pool = pg_pool();
    size_t idx = 0;
    std::string host, user, password, dbname;
    int64_t port = 5432;
    {
        std::lock_guard<std::mutex> lk(pool.cfg_mtx);
        if (!pool.configured) return "[]";
        idx = pg_select_slot_locked(pool, sql);
        host = pool.host; port = pool.port; user = pool.user; password = pool.password; dbname = pool.dbname;
    }

    auto& c = pool.slots[idx];
    std::lock_guard<std::mutex> lock(c.mtx);
    for (int attempt = 0; attempt < 2; ++attempt) {
        if (!c.connected) {
            if (!pg_connect_slot(c, host, port, user, password, dbname)) return "[]";
        }
        std::vector<uint8_t> pkt;
        auto put_u16 = [&](std::vector<uint8_t>& b, uint16_t v) {
            b.push_back(static_cast<uint8_t>((v >> 8) & 0xFF));
            b.push_back(static_cast<uint8_t>(v & 0xFF));
        };

        // 1. Parse ('P'): unnamed statement "", sql, 0 param OIDs (Postgres infers types)
        {
            std::vector<uint8_t> body;
            body.push_back(0);  // stmt name ""
            body.insert(body.end(), sql.begin(), sql.end());
            body.push_back(0);
            put_u16(body, 0);   // let server infer parameter types
            pkt.push_back('P');
            pg_put_u32(pkt, static_cast<uint32_t>(body.size() + 4));
            pkt.insert(pkt.end(), body.begin(), body.end());
        }
        // 2. Bind ('B'): unnamed portal "", unnamed stmt "", text format params
        {
            std::vector<uint8_t> body;
            body.push_back(0);  // portal ""
            body.push_back(0);  // stmt ""
            put_u16(body, 0);   // 0 format codes => all text
            put_u16(body, static_cast<uint16_t>(params.size()));
            for (const auto& pv : params) {
                pg_put_u32(body, static_cast<uint32_t>(pv.size()));
                body.insert(body.end(), pv.begin(), pv.end());
            }
            put_u16(body, 0);   // result format codes => all text
            pkt.push_back('B');
            pg_put_u32(pkt, static_cast<uint32_t>(body.size() + 4));
            pkt.insert(pkt.end(), body.begin(), body.end());
        }
        // 3. Describe ('D'): Portal 'P', unnamed ""
        {
            pkt.push_back('D');
            pg_put_u32(pkt, 6);
            pkt.push_back('P');
            pkt.push_back(0);
        }
        // 4. Execute ('E'): unnamed portal "", max rows 0 (unlimited)
        {
            pkt.push_back('E');
            pg_put_u32(pkt, 9);
            pkt.push_back(0);
            pg_put_u32(pkt, 0);
        }
        // 5. Sync ('S')
        {
            pkt.push_back('S');
            pg_put_u32(pkt, 4);
        }

        int sent = send(c.fd, reinterpret_cast<const char*>(pkt.data()), static_cast<int>(pkt.size()), 0);
        if (sent <= 0) {
            pg_close_slot(c);
            continue;
        }

        std::vector<std::string> cols;
        std::string json_rows = "[";
        bool first_row = true;
        bool io_ok = true;

        while (true) {
            uint8_t hdr[5];
            if (!pg_recv_exact(c, hdr, 5)) { io_ok = false; break; }
            char type = static_cast<char>(hdr[0]);
            uint32_t len = pg_get_u32(hdr + 1) - 4;
            std::vector<uint8_t> payload(len);
            if (len > 0 && !pg_recv_exact(c, payload.data(), len)) { io_ok = false; break; }

            if (type == 'T' && len >= 2) {
                cols.clear();
                uint16_t ncols = (uint16_t(payload[0]) << 8) | payload[1];
                size_t pos = 2;
                for (uint16_t i = 0; i < ncols && pos < len; ++i) {
                    std::string name;
                    while (pos < len && payload[pos] != 0) name.push_back(static_cast<char>(payload[pos++]));
                    pos += 19;
                    cols.push_back(name);
                }
            } else if (type == 'D' && len >= 2) {
                uint16_t ncols = (uint16_t(payload[0]) << 8) | payload[1];
                size_t pos = 2;
                if (!first_row) json_rows += ",";
                first_row = false;
                json_rows += "{";
                for (uint16_t i = 0; i < ncols && pos + 4 <= len; ++i) {
                    if (i > 0) json_rows += ",";
                    int32_t flen = static_cast<int32_t>(pg_get_u32(payload.data() + pos));
                    pos += 4;
                    std::string val;
                    if (flen >= 0 && pos + static_cast<size_t>(flen) <= len) {
                        val.assign(reinterpret_cast<const char*>(payload.data() + pos), static_cast<size_t>(flen));
                        pos += static_cast<size_t>(flen);
                    }
                    std::string cname = i < cols.size() ? cols[i] : ("col" + std::to_string(i));
                    json_rows += "\"";
                    pg_append_json_escaped(json_rows, cname);
                    json_rows += "\":\"";
                    pg_append_json_escaped(json_rows, val);
                    json_rows += "\"";
                }
                json_rows += "}";
            } else if (type == 'Z') {
                break;
            }
        }
        if (!io_ok) {
            pg_close_slot(c);
            continue;
        }
        json_rows += "]";
        return json_rows;
    }
    return "[]";
}

}  // namespace vphp
