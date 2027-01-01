#pragma once

namespace vphp {

// =============================================================================
// VPHP v1.4.0 Embedded Zero-Dependency Local SQL Engine + Unified PDO Wrapper
// Supports:
//   - pdo_connect("sqlite::memory:") / pdo_connect("sqlite:app.db") (zero external DLL/SO!)
//   - pdo_connect("pgsql:host=...;port=...;dbname=...;user=...;password=...") (routes to PG pool)
// =============================================================================

struct LocalSqlTable {
    std::vector<std::string> columns;
    std::vector<std::unordered_map<std::string, std::string>> rows;
};

struct LocalSqlDb {
    std::string driver = "sqlite";
    std::string filepath;  // empty = :memory:
    std::unordered_map<std::string, LocalSqlTable> tables;

    void save_disk() const {
        if (filepath.empty()) return;
        std::string tmp = filepath + ".vtmp";
        std::ofstream out(tmp, std::ios::binary | std::ios::trunc);
        if (!out.is_open()) return;
        for (const auto& [tname, tbl] : tables) {
            out << "T\t" << tname;
            for (const auto& c : tbl.columns) out << "\t" << c;
            out << "\n";
            for (const auto& row : tbl.rows) {
                Array a;
                a.is_list = false;
                for (const auto& [k, v] : row) a.set(k, v);
                out << "R\t" << tname << "\t" << json_encode(a) << "\n";
            }
        }
        out.close();
        std::error_code ec;
        std::filesystem::rename(tmp, filepath, ec);
        if (ec) {
            std::filesystem::remove(filepath, ec);
            std::filesystem::rename(tmp, filepath, ec);
        }
    }

    void load_disk() {
        if (filepath.empty()) return;
        std::ifstream in(filepath, std::ios::binary);
        if (!in.is_open()) return;
        std::string line;
        while (std::getline(in, line)) {
            if (!line.empty() && line.back() == '\r') line.pop_back();
            if (line.size() < 3) continue;
            if (line[0] == 'T' && line[1] == '\t') {
                std::vector<std::string> parts;
                size_t s = 2;
                while (s <= line.size()) {
                    auto t = line.find('\t', s);
                    if (t == std::string::npos) {
                        parts.push_back(line.substr(s));
                        break;
                    }
                    parts.push_back(line.substr(s, t - s));
                    s = t + 1;
                }
                if (!parts.empty()) {
                    auto& tbl = tables[parts[0]];
                    tbl.columns.assign(parts.begin() + 1, parts.end());
                }
            } else if (line[0] == 'R' && line[1] == '\t') {
                auto tab2 = line.find('\t', 2);
                if (tab2 == std::string::npos) continue;
                std::string tname = line.substr(2, tab2 - 2);
                std::string j = line.substr(tab2 + 1);
                Array parsed = json_decode(j);
                std::unordered_map<std::string, std::string> row;
                for (const auto& [k, v] : parsed.entries) row[k] = v;
                tables[tname].rows.push_back(std::move(row));
            }
        }
    }
};

inline std::mutex& pdo_mutex() { static std::mutex m; return m; }
inline std::unordered_map<std::string, LocalSqlDb>& pdo_conns() {
    static std::unordered_map<std::string, LocalSqlDb> m;
    return m;
}
inline std::atomic<int64_t>& pdo_seq() { static std::atomic<int64_t> n{1}; return n; }

inline std::string pdo_escape_sql_val(const std::string& v) {
    std::string out = "'";
    for (char c : v) {
        if (c == '\'') out += "''";
        else out.push_back(c);
    }
    out.push_back('\'');
    return out;
}

inline std::string pdo_bind_params(const std::string& sql, const Array& params) {
    if (params.entries.empty()) return sql;
    std::string out;
    out.reserve(sql.size() + 64);
    size_t q_idx = 0;
    bool in_sq = false;
    for (size_t i = 0; i < sql.size(); ++i) {
        char c = sql[i];
        if (c == '\'' && (i == 0 || sql[i - 1] != '\\')) {
            in_sq = !in_sq;
            out.push_back(c);
            continue;
        }
        if (!in_sq && c == '?' && q_idx < params.entries.size()) {
            out += pdo_escape_sql_val(params.entries[q_idx++].second);
            continue;
        }
        if (!in_sq && c == '$' && i + 1 < sql.size() && std::isdigit(static_cast<unsigned char>(sql[i + 1]))) {
            size_t j = i + 1;
            while (j < sql.size() && std::isdigit(static_cast<unsigned char>(sql[j]))) j++;
            size_t pnum = static_cast<size_t>(to_int(sql.substr(i + 1, j - i - 1)));
            if (pnum >= 1 && pnum <= params.entries.size()) {
                out += pdo_escape_sql_val(params.entries[pnum - 1].second);
                i = j - 1;
                continue;
            }
        }
        out.push_back(c);
    }
    return out;
}

inline std::string pdo_unquote_lit(std::string s) {
    s = trim(s);
    if (s.size() >= 2 && ((s.front() == '\'' && s.back() == '\'') || (s.front() == '"' && s.back() == '"'))) {
        std::string inner = s.substr(1, s.size() - 2);
        return str_replace("''", "'", inner);
    }
    return s;
}

inline std::vector<std::string> pdo_split_csv_sql(const std::string& s) {
    std::vector<std::string> out;
    std::string cur;
    bool in_sq = false;
    int depth = 0;
    for (size_t i = 0; i < s.size(); ++i) {
        char c = s[i];
        if (c == '\'') {
            if (in_sq && i + 1 < s.size() && s[i + 1] == '\'') {
                cur += "''";
                i++;
                continue;
            }
            in_sq = !in_sq;
            cur.push_back(c);
        } else if (!in_sq && c == '(') {
            depth++;
            cur.push_back(c);
        } else if (!in_sq && c == ')') {
            if (depth > 0) depth--;
            cur.push_back(c);
        } else if (!in_sq && depth == 0 && c == ',') {
            out.push_back(trim(cur));
            cur.clear();
        } else {
            cur.push_back(c);
        }
    }
    if (!trim(cur).empty()) out.push_back(trim(cur));
    return out;
}

inline bool pdo_row_matches_where(const std::unordered_map<std::string, std::string>& row, const std::string& where_clause) {
    std::string w = trim(where_clause);
    if (w.empty()) return true;
    // Split by case-insensitive " AND "
    std::vector<std::string> conds;
    std::string low = strtolower(w);
    size_t pos = 0;
    while (pos < w.size()) {
        auto p = low.find(" and ", pos);
        if (p == std::string::npos) {
            conds.push_back(trim(w.substr(pos)));
            break;
        }
        conds.push_back(trim(w.substr(pos, p - pos)));
        pos = p + 5;
    }
    for (const auto& cond : conds) {
        if (cond.empty()) continue;
        std::string op;
        size_t op_pos = std::string::npos;
        for (const char* cand : {"!=", "<>", ">=", "<=", "=", ">", "<"}) {
            auto p = cond.find(cand);
            if (p != std::string::npos) {
                op = cand;
                op_pos = p;
                break;
            }
        }
        if (op_pos == std::string::npos) continue;
        std::string col = trim(cond.substr(0, op_pos));
        std::string rhs = pdo_unquote_lit(cond.substr(op_pos + op.size()));
        auto it = row.find(col);
        std::string lhs = (it == row.end()) ? "" : it->second;
        if (op == "=" && lhs != rhs) return false;
        if ((op == "!=" || op == "<>") && lhs == rhs) return false;
        if (op == ">" && !(to_int(lhs) > to_int(rhs))) return false;
        if (op == "<" && !(to_int(lhs) < to_int(rhs))) return false;
        if (op == ">=" && !(to_int(lhs) >= to_int(rhs))) return false;
        if (op == "<=" && !(to_int(lhs) <= to_int(rhs))) return false;
    }
    return true;
}

inline int64_t pdo_local_exec(LocalSqlDb& db, const std::string& bound_sql) {
    std::string s = trim(bound_sql);
    while (!s.empty() && s.back() == ';') s.pop_back();
    std::string low = strtolower(s);

    // CREATE TABLE [IF NOT EXISTS] name (col1 TYPE, col2 TYPE, ...)
    if (str_starts_with(low, "create table")) {
        size_t lp = s.find('(');
        size_t rp = s.rfind(')');
        if (lp == std::string::npos || rp == std::string::npos || rp <= lp) return 0;
        std::string head = trim(s.substr(12, lp - 12));
        std::string hlow = strtolower(head);
        if (str_starts_with(hlow, "if not exists")) head = trim(head.substr(13));
        std::string tname = trim(head);
        if (tname.empty()) return 0;
        if (db.tables.find(tname) == db.tables.end()) {
            LocalSqlTable tbl;
            for (const auto& def : pdo_split_csv_sql(s.substr(lp + 1, rp - lp - 1))) {
                auto sp = def.find_first_of(" \t");
                std::string col = trim(sp == std::string::npos ? def : def.substr(0, sp));
                std::string clow = strtolower(col);
                if (!col.empty() && clow != "primary" && clow != "unique" && clow != "foreign") {
                    tbl.columns.push_back(col);
                }
            }
            db.tables[tname] = std::move(tbl);
            db.save_disk();
        }
        return 1;
    }

    // INSERT INTO name (c1, c2) VALUES (v1, v2)
    if (str_starts_with(low, "insert into")) {
        auto vpos = low.find("values");
        if (vpos == std::string::npos) return 0;
        std::string head = trim(s.substr(11, vpos - 11));
        size_t lp = head.find('(');
        size_t rp = head.rfind(')');
        std::string tname = trim(lp == std::string::npos ? head : head.substr(0, lp));
        auto& tbl = db.tables[tname];
        std::vector<std::string> cols = (lp != std::string::npos && rp > lp)
            ? pdo_split_csv_sql(head.substr(lp + 1, rp - lp - 1))
            : tbl.columns;
        size_t vlp = s.find('(', vpos);
        size_t vrp = s.rfind(')');
        if (vlp == std::string::npos || vrp == std::string::npos || vrp <= vlp) return 0;
        auto vals = pdo_split_csv_sql(s.substr(vlp + 1, vrp - vlp - 1));
        std::unordered_map<std::string, std::string> row;
        for (size_t i = 0; i < cols.size() && i < vals.size(); ++i) {
            row[cols[i]] = pdo_unquote_lit(vals[i]);
            if (std::find(tbl.columns.begin(), tbl.columns.end(), cols[i]) == tbl.columns.end()) {
                tbl.columns.push_back(cols[i]);
            }
        }
        tbl.rows.push_back(std::move(row));
        db.save_disk();
        return 1;
    }

    // UPDATE name SET c1=v1, c2=v2 [WHERE ...]
    if (str_starts_with(low, "update ")) {
        auto set_pos = low.find(" set ");
        if (set_pos == std::string::npos) return 0;
        std::string tname = trim(s.substr(7, set_pos - 7));
        auto it = db.tables.find(tname);
        if (it == db.tables.end()) return 0;
        auto where_pos = low.find(" where ", set_pos);
        std::string set_part = trim(where_pos == std::string::npos ? s.substr(set_pos + 5) : s.substr(set_pos + 5, where_pos - (set_pos + 5)));
        std::string where_part = (where_pos == std::string::npos) ? "" : trim(s.substr(where_pos + 7));
        auto assigns = pdo_split_csv_sql(set_part);
        int64_t affected = 0;
        for (auto& row : it->second.rows) {
            if (!pdo_row_matches_where(row, where_part)) continue;
            for (const auto& a : assigns) {
                auto eq = a.find('=');
                if (eq == std::string::npos) continue;
                row[trim(a.substr(0, eq))] = pdo_unquote_lit(a.substr(eq + 1));
            }
            affected++;
        }
        if (affected > 0) db.save_disk();
        return affected;
    }

    // DELETE FROM name [WHERE ...]
    if (str_starts_with(low, "delete from ")) {
        auto where_pos = low.find(" where ", 12);
        std::string tname = trim(where_pos == std::string::npos ? s.substr(12) : s.substr(12, where_pos - 12));
        std::string where_part = (where_pos == std::string::npos) ? "" : trim(s.substr(where_pos + 7));
        auto it = db.tables.find(tname);
        if (it == db.tables.end()) return 0;
        auto& rows = it->second.rows;
        size_t before = rows.size();
        rows.erase(std::remove_if(rows.begin(), rows.end(), [&](const auto& r) {
            return pdo_row_matches_where(r, where_part);
        }), rows.end());
        int64_t removed = static_cast<int64_t>(before - rows.size());
        if (removed > 0) db.save_disk();
        return removed;
    }

    return 0;
}

inline std::string pdo_local_query(LocalSqlDb& db, const std::string& bound_sql) {
    std::string s = trim(bound_sql);
    while (!s.empty() && s.back() == ';') s.pop_back();
    std::string low = strtolower(s);
    if (!str_starts_with(low, "select ")) return "[]";
    auto from_pos = low.find(" from ");
    if (from_pos == std::string::npos) return "[]";
    std::string sel_cols_raw = trim(s.substr(7, from_pos - 7));
    std::string rest = s.substr(from_pos + 6);
    std::string rlow = strtolower(rest);

    size_t where_pos = rlow.find(" where ");
    size_t order_pos = rlow.find(" order by ");
    size_t limit_pos = rlow.find(" limit ");

    size_t t_end = rest.size();
    if (where_pos != std::string::npos && where_pos < t_end) t_end = where_pos;
    if (order_pos != std::string::npos && order_pos < t_end) t_end = order_pos;
    if (limit_pos != std::string::npos && limit_pos < t_end) t_end = limit_pos;
    std::string tname = trim(rest.substr(0, t_end));

    std::string where_part;
    if (where_pos != std::string::npos) {
        size_t w_end = rest.size();
        if (order_pos != std::string::npos && order_pos > where_pos && order_pos < w_end) w_end = order_pos;
        if (limit_pos != std::string::npos && limit_pos > where_pos && limit_pos < w_end) w_end = limit_pos;
        where_part = trim(rest.substr(where_pos + 7, w_end - (where_pos + 7)));
    }

    std::string order_col;
    bool order_desc = false;
    if (order_pos != std::string::npos) {
        size_t o_end = (limit_pos != std::string::npos && limit_pos > order_pos) ? limit_pos : rest.size();
        std::string opart = trim(rest.substr(order_pos + 10, o_end - (order_pos + 10)));
        auto sp = opart.find(' ');
        if (sp != std::string::npos) {
            order_col = trim(opart.substr(0, sp));
            order_desc = strtolower(trim(opart.substr(sp + 1))) == "desc";
        } else {
            order_col = opart;
        }
    }

    int64_t limit_val = -1;
    if (limit_pos != std::string::npos) {
        limit_val = to_int(trim(rest.substr(limit_pos + 7)));
    }

    auto it = db.tables.find(tname);
    if (it == db.tables.end()) return "[]";

    std::vector<std::unordered_map<std::string, std::string>> matched;
    for (const auto& r : it->second.rows) {
        if (pdo_row_matches_where(r, where_part)) matched.push_back(r);
    }

    if (!order_col.empty()) {
        std::sort(matched.begin(), matched.end(), [&](const auto& a, const auto& b) {
            auto ia = a.find(order_col);
            auto ib = b.find(order_col);
            std::string sa = ia == a.end() ? "" : ia->second;
            std::string sb = ib == b.end() ? "" : ib->second;
            bool a_num = !sa.empty() && std::all_of(sa.begin(), sa.end(), [](unsigned char c) { return std::isdigit(c) || c == '-'; });
            bool b_num = !sb.empty() && std::all_of(sb.begin(), sb.end(), [](unsigned char c) { return std::isdigit(c) || c == '-'; });
            if (a_num && b_num) return order_desc ? (to_int(sa) > to_int(sb)) : (to_int(sa) < to_int(sb));
            return order_desc ? (sa > sb) : (sa < sb);
        });
    }

    if (limit_val >= 0 && static_cast<size_t>(limit_val) < matched.size()) {
        matched.resize(static_cast<size_t>(limit_val));
    }

    bool all_cols = (sel_cols_raw == "*");
    std::vector<std::string> proj_cols = all_cols ? it->second.columns : pdo_split_csv_sql(sel_cols_raw);

    std::string out = "[";
    for (size_t i = 0; i < matched.size(); ++i) {
        if (i > 0) out += ",";
        Array row_arr;
        row_arr.is_list = false;
        if (all_cols) {
            for (const auto& c : it->second.columns) {
                auto f = matched[i].find(c);
                row_arr.set(c, f == matched[i].end() ? "" : f->second);
            }
            for (const auto& [k, v] : matched[i]) {
                if (std::find(it->second.columns.begin(), it->second.columns.end(), k) == it->second.columns.end()) {
                    row_arr.set(k, v);
                }
            }
        } else {
            for (const auto& c : proj_cols) {
                auto f = matched[i].find(c);
                row_arr.set(c, f == matched[i].end() ? "" : f->second);
            }
        }
        out += json_encode(row_arr);
    }
    out += "]";
    return out;
}

inline std::string pdo_connect(const std::string& dsn, const std::string& user = "", const std::string& pass = "") {
    std::lock_guard<std::mutex> lk(pdo_mutex());
    std::string id = "pdo_" + std::to_string(pdo_seq().fetch_add(1));
    LocalSqlDb db;
    std::string low = strtolower(trim(dsn));
    if (str_starts_with(low, "sqlite:")) {
        db.driver = "sqlite";
        std::string target = trim(dsn.substr(7));
        if (target != ":memory:" && !target.empty()) {
            db.filepath = target;
            db.load_disk();
        }
    } else if (str_starts_with(low, "local:")) {
        db.driver = "sqlite";
        std::string target = trim(dsn.substr(6));
        if (target != ":memory:" && !target.empty()) {
            db.filepath = target;
            db.load_disk();
        }
    } else if (str_starts_with(low, "pgsql:")) {
        db.driver = "pgsql";
        std::string rest = dsn.substr(6);
        std::string pg_host = "127.0.0.1";
        int64_t pg_port = 5432;
        std::string pg_db = "postgres";
        std::string pg_user = user;
        std::string pg_pass = pass;
        size_t pos = 0;
        while (pos < rest.size()) {
            auto semi = rest.find(';', pos);
            std::string part = (semi == std::string::npos) ? rest.substr(pos) : rest.substr(pos, semi - pos);
            auto eq = part.find('=');
            if (eq != std::string::npos) {
                std::string k = strtolower(trim(part.substr(0, eq)));
                std::string v = trim(part.substr(eq + 1));
                if (k == "host") pg_host = v;
                else if (k == "port") pg_port = to_int(v);
                else if (k == "dbname" || k == "database") pg_db = v;
                else if (k == "user" || k == "username") pg_user = v;
                else if (k == "password") pg_pass = v;
            }
            if (semi == std::string::npos) break;
            pos = semi + 1;
        }
        pg_connect(pg_host, pg_port, pg_user, pg_pass, pg_db);
    } else {
        db.driver = "sqlite";
        if (!dsn.empty() && dsn != ":memory:") {
            db.filepath = dsn;
            db.load_disk();
        }
    }
    pdo_conns()[id] = std::move(db);
    return id;
}

inline std::string pdo_convert_qmarks_to_pg(const std::string& sql) {
    std::string out;
    out.reserve(sql.size() + 16);
    int idx = 1;
    bool in_sq = false;
    for (size_t i = 0; i < sql.size(); ++i) {
        char c = sql[i];
        if (c == '\'' && (i == 0 || sql[i - 1] != '\\')) {
            in_sq = !in_sq;
            out.push_back(c);
            continue;
        }
        if (!in_sq && c == '?') {
            out += "$" + std::to_string(idx++);
            continue;
        }
        out.push_back(c);
    }
    return out;
}

inline int64_t pdo_exec(const std::string& conn_id, const std::string& sql, const Array& params = Array{}) {
    std::lock_guard<std::mutex> lk(pdo_mutex());
    auto it = pdo_conns().find(conn_id);
    if (it == pdo_conns().end()) return 0;
    if (it->second.driver == "pgsql") {
        if (params.entries.empty()) {
            pg_query_json(sql);
        } else {
            std::vector<std::string> pvec;
            pvec.reserve(params.entries.size());
            for (const auto& [_, v] : params.entries) pvec.push_back(v);
            pg_query_params(pdo_convert_qmarks_to_pg(sql), pvec);
        }
        return 1;
    }
    std::string bound = pdo_bind_params(sql, params);
    return pdo_local_exec(it->second, bound);
}

inline std::string pdo_query(const std::string& conn_id, const std::string& sql, const Array& params = Array{}) {
    std::lock_guard<std::mutex> lk(pdo_mutex());
    auto it = pdo_conns().find(conn_id);
    if (it == pdo_conns().end()) return "[]";
    if (it->second.driver == "pgsql") {
        if (params.entries.empty()) return pg_query_json(sql);
        std::vector<std::string> pvec;
        pvec.reserve(params.entries.size());
        for (const auto& [_, v] : params.entries) pvec.push_back(v);
        return pg_query_params(pdo_convert_qmarks_to_pg(sql), pvec);
    }
    std::string bound = pdo_bind_params(sql, params);
    return pdo_local_query(it->second, bound);
}

inline Array pdo_query_one(const std::string& conn_id, const std::string& sql, const Array& params = Array{}) {
    std::string rows_json = pdo_query(conn_id, sql, params);
    auto open = rows_json.find('{');
    if (open == std::string::npos) return Array{};
    int depth = 0;
    bool in_str = false;
    for (size_t i = open; i < rows_json.size(); ++i) {
        char c = rows_json[i];
        if (c == '"' && (i == 0 || rows_json[i - 1] != '\\')) in_str = !in_str;
        else if (!in_str) {
            if (c == '{') depth++;
            else if (c == '}' && --depth == 0) {
                return json_decode(rows_json.substr(open, i - open + 1));
            }
        }
    }
    return Array{};
}

inline void pdo_close(const std::string& conn_id) {
    std::lock_guard<std::mutex> lk(pdo_mutex());
    auto it = pdo_conns().find(conn_id);
    if (it != pdo_conns().end()) {
        it->second.save_disk();
        pdo_conns().erase(it);
    }
}

#ifdef VPHP_USE_SQLITE
// Native SQLite3 backend (full ACID, WAL, JOIN, indexes) — enabled with `vphpc build --sqlite`
inline bool sqlite_native_exec(const std::string& db_path, const std::string& sql) {
    sqlite3* db = nullptr;
    if (sqlite3_open_v2(db_path.c_str(), &db, SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE, nullptr) != SQLITE_OK) {
        if (db) sqlite3_close(db);
        return false;
    }
    sqlite3_exec(db, "PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL;", nullptr, nullptr, nullptr);
    char* errmsg = nullptr;
    int rc = sqlite3_exec(db, sql.c_str(), nullptr, nullptr, &errmsg);
    if (errmsg) sqlite3_free(errmsg);
    sqlite3_close(db);
    return rc == SQLITE_OK;
}

inline std::string sqlite_native_query_json(const std::string& db_path, const std::string& sql) {
    sqlite3* db = nullptr;
    if (sqlite3_open_v2(db_path.c_str(), &db, SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE, nullptr) != SQLITE_OK) {
        if (db) sqlite3_close(db);
        return "[]";
    }
    sqlite3_exec(db, "PRAGMA journal_mode=WAL;", nullptr, nullptr, nullptr);
    sqlite3_stmt* stmt = nullptr;
    if (sqlite3_prepare_v2(db, sql.c_str(), -1, &stmt, nullptr) != SQLITE_OK) {
        sqlite3_close(db);
        return "[]";
    }
    std::string out = "[";
    int cols = sqlite3_column_count(stmt);
    bool first = true;
    while (sqlite3_step(stmt) == SQLITE_ROW) {
        if (!first) out += ",";
        first = false;
        Array row;
        row.is_list = false;
        for (int i = 0; i < cols; ++i) {
            const char* cname = sqlite3_column_name(stmt, i);
            const unsigned char* cval = sqlite3_column_text(stmt, i);
            row.set(cname ? cname : "", cval ? reinterpret_cast<const char*>(cval) : "");
        }
        out += json_encode(row);
    }
    out += "]";
    sqlite3_finalize(stmt);
    sqlite3_close(db);
    return out;
}
#endif

}  // namespace vphp
