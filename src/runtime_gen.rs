use std::collections::HashSet;

use crate::ast::*;

const RT_CORE: &str = include_str!("rt/vphp_core.hpp");
const RT_CRYPTO_PG: &str = include_str!("rt/vphp_crypto_cache_pg.hpp");
const RT_LOG: &str = include_str!("rt/vphp_log.hpp");
const RT_STORE_NET: &str = include_str!("rt/vphp_store_net.hpp");
const RT_WS: &str = include_str!("rt/vphp_ws.hpp");
const RT_HTTP: &str = include_str!("rt/vphp_http.hpp");
const RT_REDIS: &str = include_str!("rt/vphp_redis.hpp");
const RT_DB: &str = include_str!("rt/vphp_db.hpp");

#[derive(Default, Debug)]
pub struct RuntimeFeatures {
    pub crypto_pg: bool,
    pub log: bool,
    pub store_net: bool,
    pub ws: bool,
    pub http: bool,
    pub redis: bool,
    pub db: bool,
}

fn collect_expr_calls(expr: &Expr, calls: &mut HashSet<String>) {
    match expr {
        Expr::IntLit(_)
        | Expr::FloatLit(_)
        | Expr::StringLit(_)
        | Expr::BoolLit(_)
        | Expr::NullLit
        | Expr::Var(_)
        | Expr::StaticConst { .. } => {}
        Expr::Unary { operand, .. } => collect_expr_calls(operand, calls),
        Expr::Binary { left, right, .. } => {
            collect_expr_calls(left, calls);
            collect_expr_calls(right, calls);
        }
        Expr::Ternary {
            cond,
            then_expr,
            else_expr,
        } => {
            collect_expr_calls(cond, calls);
            collect_expr_calls(then_expr, calls);
            collect_expr_calls(else_expr, calls);
        }
        Expr::NullCoalesce { left, right } => {
            collect_expr_calls(left, calls);
            collect_expr_calls(right, calls);
        }
        Expr::Call { name, args } => {
            calls.insert(name.clone());
            for a in args {
                collect_expr_calls(a, calls);
            }
        }
        Expr::StaticCall { args, .. } | Expr::NewObj { args, .. } => {
            for a in args {
                collect_expr_calls(a, calls);
            }
        }
        Expr::MethodCall { target, args, .. } | Expr::NullSafeCall { target, args, .. } => {
            collect_expr_calls(target, calls);
            for a in args {
                collect_expr_calls(a, calls);
            }
        }
        Expr::PropAccess { target, .. } | Expr::NullSafeProp { target, .. } => collect_expr_calls(target, calls),
        Expr::ArrayLit { entries } => {
            for (k, v) in entries {
                if let Some(ke) = k {
                    collect_expr_calls(ke, calls);
                }
                collect_expr_calls(v, calls);
            }
        }
        Expr::Index { target, index } => {
            collect_expr_calls(target, calls);
            collect_expr_calls(index, calls);
        }
        Expr::ArrowFn { body, .. } => {
            collect_expr_calls(body, calls);
        }
        Expr::Closure { body, .. } => {
            for s in body {
                collect_stmt_calls(s, calls);
            }
        }
        Expr::MatchExpr { subject, arms, default_arm } => {
            collect_expr_calls(subject, calls);
            for (conds, res) in arms {
                for c in conds {
                    collect_expr_calls(c, calls);
                }
                collect_expr_calls(res, calls);
            }
            if let Some(d) = default_arm {
                collect_expr_calls(d, calls);
            }
        }
        Expr::ClosureCall { callee, args } => {
            collect_expr_calls(callee, calls);
            for a in args {
                collect_expr_calls(a, calls);
            }
        }
    }
}

fn collect_stmt_calls(stmt: &Stmt, calls: &mut HashSet<String>) {
    match stmt {
        Stmt::VarAssign { value, .. } | Stmt::Throw(value) | Stmt::ExprStmt(value) => {
            collect_expr_calls(value, calls);
        }
        Stmt::PropAssign { target, value, .. } => {
            collect_expr_calls(target, calls);
            collect_expr_calls(value, calls);
        }
        Stmt::IndexAssign {
            target,
            index,
            value,
        } => {
            collect_expr_calls(target, calls);
            if let Some(idx) = index {
                collect_expr_calls(idx, calls);
            }
            collect_expr_calls(value, calls);
        }
        Stmt::Echo(exprs) => {
            for e in exprs {
                collect_expr_calls(e, calls);
            }
        }
        Stmt::Return(opt) => {
            if let Some(e) = opt {
                collect_expr_calls(e, calls);
            }
        }
        Stmt::Break | Stmt::Continue => {}
        Stmt::If {
            branches,
            else_body,
        } => {
            for (cond, body) in branches {
                collect_expr_calls(cond, calls);
                for s in body {
                    collect_stmt_calls(s, calls);
                }
            }
            for s in else_body {
                collect_stmt_calls(s, calls);
            }
        }
        Stmt::Switch { expr, cases } => {
            collect_expr_calls(expr, calls);
            for (pat, body) in cases {
                if let Some(pe) = pat {
                    collect_expr_calls(pe, calls);
                }
                for s in body {
                    collect_stmt_calls(s, calls);
                }
            }
        }
        Stmt::TryCatch {
            try_body,
            catch_body,
            finally_body,
            ..
        } => {
            for s in try_body {
                collect_stmt_calls(s, calls);
            }
            for s in catch_body {
                collect_stmt_calls(s, calls);
            }
            for s in finally_body {
                collect_stmt_calls(s, calls);
            }
        }
        Stmt::While { cond, body } => {
            collect_expr_calls(cond, calls);
            for s in body {
                collect_stmt_calls(s, calls);
            }
        }
        Stmt::For {
            init,
            cond,
            step,
            body,
        } => {
            if let Some(i) = init {
                collect_stmt_calls(i, calls);
            }
            if let Some(c) = cond {
                collect_expr_calls(c, calls);
            }
            if let Some(st) = step {
                collect_stmt_calls(st, calls);
            }
            for s in body {
                collect_stmt_calls(s, calls);
            }
        }
        Stmt::Foreach { iterable, body, .. } => {
            collect_expr_calls(iterable, calls);
            for s in body {
                collect_stmt_calls(s, calls);
            }
        }
    }
}

fn collect_func_calls(func: &FuncDecl, calls: &mut HashSet<String>) {
    for p in &func.params {
        if let Some(def) = &p.default {
            collect_expr_calls(def, calls);
        }
    }
    for s in &func.body {
        collect_stmt_calls(s, calls);
    }
}

pub fn analyze_features(program: &Program) -> RuntimeFeatures {
    let mut calls = HashSet::new();
    for tr in &program.traits {
        for p in &tr.properties {
            if let Some(def) = &p.default {
                collect_expr_calls(def, &mut calls);
            }
        }
        for m in &tr.methods {
            collect_func_calls(m, &mut calls);
        }
    }
    for cls in &program.classes {
        for (_, e) in &cls.consts {
            collect_expr_calls(e, &mut calls);
        }
        for p in &cls.properties {
            if let Some(def) = &p.default {
                collect_expr_calls(def, &mut calls);
            }
        }
        for m in &cls.methods {
            collect_func_calls(m, &mut calls);
        }
    }
    for f in &program.functions {
        collect_func_calls(f, &mut calls);
    }
    for s in &program.statements {
        collect_stmt_calls(s, &mut calls);
    }

    let mut feat = RuntimeFeatures::default();

    for name in &calls {
        let n = name.as_str();
        if n == "vphp_http_serve"
            || n == "http_serve"
            || n == "http_set_gzip"
            || n == "http_enable_metrics"
            || n.starts_with("site_gate_")
            || n == "rate_limit_allow"
        {
            feat.http = true;
        }
        if n == "ws_start" || n == "ws_broadcast" || n == "ws_online_users" {
            feat.ws = true;
        }
        if n.starts_with("log_") {
            feat.log = true;
        }
        if n.starts_with("redis_") {
            feat.redis = true;
        }
        if n.starts_with("pdo_") {
            feat.db = true;
        }
        if n == "pg_exec_params"
            || n == "gen_code_6"
            || n == "hash_str"
            || n == "mail_send"
            || n.starts_with("kafka_")
            || n == "http_get"
            || n == "http_post_json"
            || n == "http_get_async"
            || n == "http_post_json_async"
            || n == "http_request"
            || n == "http_request_async"
            || n == "link_preview_fetch"
            || n.starts_with("kv_")
            || n.starts_with("req_")
            || n == "is_private_ip"
            || n == "geoip_lookup"
        {
            feat.store_net = true;
        }
        if n == "sha256_hex"
            || n.starts_with("jwt_")
            || n.starts_with("argon2_")
            || n.starts_with("vproto_")
            || n.starts_with("cache_")
            || n.starts_with("pg_")
            || n == "steady_ms"
        {
            feat.crypto_pg = true;
        }
    }

    // Resolve transitive module dependencies automatically
    if feat.db {
        feat.crypto_pg = true;
    }
    if feat.http {
        feat.store_net = true;
        feat.log = true;
        feat.crypto_pg = true;
    }
    if feat.store_net {
        feat.log = true;
        feat.crypto_pg = true;
    }
    if feat.ws {
        feat.crypto_pg = true;
    }

    feat
}

fn strip_local_headers(src: &str) -> String {
    let mut out = String::with_capacity(src.len());
    for line in src.lines() {
        let t = line.trim();
        if t == "#pragma once" || (t.starts_with("#include \"vphp_") && t.ends_with('"')) {
            continue;
        }
        out.push_str(line);
        out.push('\n');
    }
    out
}

pub fn emit_runtime(program: &Program) -> (String, Vec<&'static str>) {
    let feat = analyze_features(program);
    let mut modules = vec!["core"];
    let mut out = String::with_capacity(64 * 1024);

    out.push_str("// --- [VPHP v1.0.0 Auto-Generated Module: core] ---\n");
    out.push_str(&strip_local_headers(RT_CORE));
    out.push('\n');

    if feat.crypto_pg {
        modules.push("crypto_cache_pg");
        out.push_str("// --- [VPHP v1.0.0 Auto-Generated Module: crypto_cache_pg] ---\n");
        out.push_str(&strip_local_headers(RT_CRYPTO_PG));
        out.push('\n');
    }
    if feat.log {
        modules.push("log");
        out.push_str("// --- [VPHP v1.0.0 Auto-Generated Module: log] ---\n");
        out.push_str(&strip_local_headers(RT_LOG));
        out.push('\n');
    }
    if feat.store_net {
        modules.push("store_net");
        out.push_str("// --- [VPHP v1.0.0 Auto-Generated Module: store_net] ---\n");
        out.push_str(&strip_local_headers(RT_STORE_NET));
        out.push('\n');
    }
    if feat.ws {
        modules.push("ws");
        out.push_str("// --- [VPHP v1.0.0 Auto-Generated Module: ws] ---\n");
        out.push_str(&strip_local_headers(RT_WS));
        out.push('\n');
    }
    if feat.redis {
        modules.push("redis");
        out.push_str("// --- [VPHP v1.4.0 Auto-Generated Module: redis] ---\n");
        out.push_str(&strip_local_headers(RT_REDIS));
        out.push('\n');
    }
    if feat.db {
        modules.push("db");
        out.push_str("// --- [VPHP v1.4.0 Auto-Generated Module: db] ---\n");
        out.push_str(&strip_local_headers(RT_DB));
        out.push('\n');
    }
    if feat.http {
        modules.push("http");
        out.push_str("// --- [VPHP v1.0.0 Auto-Generated Module: http] ---\n");
        out.push_str(&strip_local_headers(RT_HTTP));
        out.push('\n');
    }

    (out, modules)
}
