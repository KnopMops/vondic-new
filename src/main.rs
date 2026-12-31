mod ast;
mod codegen;
mod lexer;
mod parser;
mod runtime_gen;
mod typecheck;

const VPHP_VERSION: &str = "1.2.0";
const VPHP_IDE_STUBS: &str = include_str!("rt/vphp_stubs.php");

fn ensure_ide_stubs(target_dir: &Path) {
    let stubs_path = target_dir.join(".vphp_stubs.php");
    if let Ok(existing) = fs::read_to_string(&stubs_path) {
        if existing == VPHP_IDE_STUBS {
            return;
        }
    }
    let _ = fs::write(&stubs_path, VPHP_IDE_STUBS);
}

use std::collections::{HashMap, HashSet};
use std::env;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::{Command, ExitCode};
use std::thread;
use std::time::{Duration, Instant, SystemTime};

#[derive(Default)]
struct VphpConfig {
    entry: Option<String>,
    out_dir: Option<String>,
    name: Option<String>,
    env_file: Option<String>,
    keep_cpp: bool,
    opt: Option<String>,
    app_settings: Vec<(String, String)>,
}

fn load_env_file(path: &Path) -> Vec<(String, String)> {
    let mut out = Vec::new();
    let Ok(raw) = fs::read_to_string(path) else {
        return out;
    };
    let raw = raw.trim_start_matches('\u{FEFF}');
    for line in raw.lines() {
        let t = line.trim();
        if t.is_empty() || t.starts_with('#') {
            continue;
        }
        if let Some((k, v)) = t.split_once('=') {
            let key = k.trim().to_string();
            let mut val = v.trim().to_string();
            if val.len() >= 2
                && ((val.starts_with('"') && val.ends_with('"'))
                    || (val.starts_with('\'') && val.ends_with('\'')))
            {
                val = val[1..val.len() - 1].to_string();
            }
            if !key.is_empty() {
                out.push((key, val));
            }
        }
    }
    out
}

fn parse_cfg(path: &Path) -> Result<VphpConfig, String> {
    let raw = fs::read_to_string(path)
        .map_err(|e| format!("Failed to read config {}: {}", path.display(), e))?;
    let raw = raw.trim_start_matches('\u{FEFF}');
    let mut cfg = VphpConfig::default();
    let mut section = String::from("app");

    for line in raw.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed.starts_with('#') || trimmed.starts_with(';') {
            continue;
        }
        if trimmed.starts_with('[') && trimmed.ends_with(']') {
            section = trimmed[1..trimmed.len() - 1].trim().to_lowercase();
            continue;
        }
        if let Some((k, v)) = trimmed.split_once('=') {
            let key = k.trim().to_string();
            let val = v.trim().trim_matches('"').trim_matches('\'').to_string();
            if section == "compiler" {
                match key.as_str() {
                    "entry" => cfg.entry = Some(val),
                    "out_dir" => cfg.out_dir = Some(val),
                    "name" => cfg.name = Some(val),
                    "env_file" | "env" => cfg.env_file = Some(val),
                    "keep_cpp" => cfg.keep_cpp = val == "true" || val == "1",
                    "opt" => cfg.opt = Some(val),
                    _ => {}
                }
            } else {
                cfg.app_settings.push((key, val));
            }
        }
    }
    Ok(cfg)
}

fn load_php_with_requires(
    php_path: &Path,
    visited: &mut HashSet<PathBuf>,
    line_map: &mut Vec<(String, usize)>,
) -> Result<String, String> {
    let canon = fs::canonicalize(php_path)
        .map_err(|e| format!("Failed to resolve {}: {}", php_path.display(), e))?;
    if !visited.insert(canon.clone()) {
        return Ok(String::new());
    }
    let raw = fs::read_to_string(&canon)
        .map_err(|e| format!("Failed to read {}: {}", canon.display(), e))?;
    let raw = raw.trim_start_matches('\u{FEFF}');
    let base_dir = canon.parent().unwrap_or_else(|| Path::new("."));
    let display_name = php_path.display().to_string();

    let mut out = String::new();
    for (idx, line) in raw.lines().enumerate() {
        let src_line = idx + 1;
        let trimmed = line.trim();
        if trimmed.starts_with("require_once") && trimmed.ends_with(';') {
            let rest = trimmed["require_once".len()..trimmed.len() - 1].trim();
            let unquoted = rest.trim_matches(|c| c == '"' || c == '\'' || c == '(' || c == ')');
            let inc_path = base_dir.join(unquoted);
            let inc_code = load_php_with_requires(&inc_path, visited, line_map)?;
            out.push_str(&inc_code);
            out.push('\n');
            line_map.push((display_name.clone(), src_line));
        } else if trimmed == "<?php" || trimmed == "?>" {
            continue;
        } else {
            out.push_str(line);
            out.push('\n');
            line_map.push((display_name.clone(), src_line));
        }
    }
    Ok(out)
}

fn format_source_loc(line_map: &[(String, usize)], merged_line: usize, col: usize, msg: &str) -> String {
    // merged_line is 1-based, line 1 is synthetic "<?php"
    if merged_line >= 2 {
        if let Some((file, src_line)) = line_map.get(merged_line - 2) {
            return format!("{}:{}:{}: {}", file, src_line, col, msg);
        }
    }
    format!("line {}:{}: {}", merged_line, col, msg)
}

fn sanitize_module_name(path: &Path) -> String {
    let stem = path
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "main".into());
    let mut out = String::new();
    for ch in stem.chars() {
        if ch.is_ascii_alphanumeric() {
            out.push(ch.to_ascii_lowercase());
        } else {
            out.push('_');
        }
    }
    if out.is_empty() { "main".into() } else { out }
}

fn fnv1a_hex(data: &str) -> String {
    let mut hash: u64 = 0xcbf29ce484222325;
    for b in data.as_bytes() {
        hash ^= *b as u64;
        hash = hash.wrapping_mul(0x100000001b3);
    }
    format!("{:016x}", hash)
}

fn parse_program_from_entry(php_path: &Path) -> Result<ast::Program, String> {
    let mut visited = HashSet::new();
    let mut line_map = Vec::new();
    let body = load_php_with_requires(php_path, &mut visited, &mut line_map)?;
    let line_modules: Vec<String> = line_map
        .iter()
        .map(|(file, _)| sanitize_module_name(Path::new(file)))
        .collect();
    let merged = format!("<?php\n{}", body);
    let tokens = lexer::tokenize(&merged)
        .map_err(|e| format_source_loc(&line_map, e.line, e.col, &format!("Lexer error: {}", e.message)))?;
    let program = parser::Parser::with_line_modules(tokens, line_modules)
        .parse()
        .map_err(|e| format_source_loc(&line_map, e.line, e.col, &format!("Parse error: {}", e.message)))?;
    typecheck::check_program(&program)?;
    Ok(program)
}

fn compile_to_cpp(
    php_path: &Path,
    embedded_cfg: &[(String, String)],
    mounted_env: &[(String, String)],
) -> Result<(String, Vec<&'static str>), String> {
    let program = parse_program_from_entry(php_path)?;
    Ok(codegen::generate_cpp(&program, embedded_cfg, mounted_env))
}

fn build_binary(
    php_path: &Path,
    out_path: &Path,
    keep_cpp: bool,
    opt_flag: &str,
    prod_mode: bool,
    target_os: &str,
    embedded_cfg: &[(String, String)],
    mounted_env: &[(String, String)],
    no_cache: bool,
) -> Result<(Vec<&'static str>, usize, usize), String> {
    if let Some(dir) = php_path.parent() {
        let target_dir = if dir.as_os_str().is_empty() { Path::new(".") } else { dir };
        ensure_ide_stubs(target_dir);
    }
    let program = parse_program_from_entry(php_path)?;
    let split = codegen::generate_split_cpp(&program, embedded_cfg, mounted_env);
    if let Some(parent) = out_path.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }

    let default_cxx = if target_os == "linux" && cfg!(windows) {
        "x86_64-linux-gnu-g++".to_string()
    } else {
        "g++".to_string()
    };
    let cxx = env::var("VPHP_CXX").unwrap_or(default_cxx);
    let eff_opt = if prod_mode { "-O3" } else { opt_flag };

    // KPHP-style Multi-TU Incremental Build Cache
    let bin_stem = out_path
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "app".into());
    let cache_dir = out_path
        .parent()
        .unwrap_or_else(|| Path::new("build"))
        .join(".vphp_cache")
        .join(format!("{}_{}_{}", bin_stem, target_os, if prod_mode { "prod" } else { "dev" }));
    fs::create_dir_all(&cache_dir).map_err(|e| e.to_string())?;

    let common_hash = fnv1a_hex(&split.common_hpp);
    let common_path = cache_dir.join("vphp_common.hpp");
    let common_hash_path = cache_dir.join("vphp_common.hash");
    let common_unchanged = !no_cache
        && common_path.exists()
        && fs::read_to_string(&common_hash_path).ok().as_deref() == Some(common_hash.as_str());
    if !common_unchanged {
        fs::write(&common_path, &split.common_hpp).map_err(|e| e.to_string())?;
        fs::write(&common_hash_path, &common_hash).map_err(|e| e.to_string())?;
    }

    let mut obj_paths: Vec<PathBuf> = Vec::with_capacity(split.units.len());
    let mut dirty_jobs: Vec<(PathBuf, PathBuf, PathBuf, String)> = Vec::new();
    let total_units = split.units.len();

    for (unit_name, unit_cpp) in &split.units {
        let cpp_file = cache_dir.join(format!("{}.cpp", unit_name));
        let obj_file = cache_dir.join(format!("{}.o", unit_name));
        let hash_file = cache_dir.join(format!("{}.hash", unit_name));
        let unit_hash = fnv1a_hex(&format!("{}|{}|{}|{}", common_hash, eff_opt, prod_mode, unit_cpp));
        obj_paths.push(obj_file.clone());

        let up_to_date = !no_cache
            && obj_file.exists()
            && fs::read_to_string(&hash_file).ok().as_deref() == Some(unit_hash.as_str());
        if !up_to_date {
            fs::write(&cpp_file, unit_cpp).map_err(|e| e.to_string())?;
            dirty_jobs.push((cpp_file, obj_file, hash_file, unit_hash));
        }
    }

    let compiled_count = dirty_jobs.len();

    // Compile dirty translation units IN PARALLEL across CPU cores!
    if !dirty_jobs.is_empty() {
        let max_threads = thread::available_parallelism()
            .map(|n| n.get())
            .unwrap_or(4)
            .min(dirty_jobs.len());
        let job_idx = std::sync::atomic::AtomicUsize::new(0);
        let first_err: std::sync::Mutex<Option<String>> = std::sync::Mutex::new(None);

        thread::scope(|s| {
            for _ in 0..max_threads {
                s.spawn(|| {
                    loop {
                        if first_err.lock().unwrap().is_some() {
                            return;
                        }
                        let idx = job_idx.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
                        if idx >= dirty_jobs.len() {
                            return;
                        }
                        let (ref cpp_f, ref obj_f, ref hash_f, ref hash_val) = dirty_jobs[idx];
                        let mut c = Command::new(&cxx);
                        c.arg(eff_opt)
                            .arg("-std=c++20")
                            .arg("-I")
                            .arg(&cache_dir)
                            .arg("-c")
                            .arg(cpp_f)
                            .arg("-o")
                            .arg(obj_f);
                        if prod_mode {
                            c.arg("-DNDEBUG");
                        }
                        match c.output() {
                            Ok(out) if out.status.success() => {
                                let _ = fs::write(hash_f, hash_val);
                            }
                            Ok(out) => {
                                let stderr = String::from_utf8_lossy(&out.stderr).to_string();
                                let mut g = first_err.lock().unwrap();
                                if g.is_none() {
                                    *g = Some(format!("C++ compilation failed in {}:\n{}", cpp_f.display(), stderr));
                                }
                            }
                            Err(e) => {
                                let mut g = first_err.lock().unwrap();
                                if g.is_none() {
                                    *g = Some(format!("Failed to invoke {}: {}", cxx, e));
                                }
                            }
                        }
                    }
                });
            }
        });

        if let Some(err) = first_err.into_inner().unwrap() {
            return Err(err);
        }
    }

    // Link all object files into final standalone native binary
    let mut link_cmd = Command::new(&cxx);
    link_cmd.arg(eff_opt);
    for obj in &obj_paths {
        link_cmd.arg(obj);
    }
    link_cmd.arg("-o").arg(out_path);
    if prod_mode {
        link_cmd.arg("-s");
    }
    if target_os == "windows" {
        link_cmd.arg("-static").arg("-lws2_32");
        if split.rt_modules.contains(&"store_net") {
            link_cmd.arg("-lsecur32");
        }
    } else {
        link_cmd.arg("-pthread");
        if split.rt_modules.contains(&"store_net") {
            link_cmd.arg("-lssl").arg("-lcrypto");
        }
    }

    let link_out = link_cmd.output().map_err(|e| format!("Failed to invoke linker {}: {}", cxx, e))?;
    if !link_out.status.success() {
        let stderr = String::from_utf8_lossy(&link_out.stderr);
        return Err(format!("C++ linking failed:\n{}", stderr));
    }

    if keep_cpp {
        let (mono_cpp, _) = codegen::generate_cpp(&program, embedded_cfg, mounted_env);
        let _ = fs::write(out_path.with_extension("cpp"), mono_cpp);
    }

    Ok((split.rt_modules, compiled_count, total_units))
}

fn init_project(dir: &Path) -> Result<(), String> {
    fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    let cfg_path = dir.join("vphp.cfg");
    let env_path = dir.join(".env.example");
    let idx_path = dir.join("index.php");

    if !cfg_path.exists() {
        fs::write(
            &cfg_path,
            "[compiler]\nentry = index.php\nout_dir = build\nname = app-server\nenv_file = .env\nkeep_cpp = false\nopt = -O3\n\n[app]\ntitle = My VPHP v1.0 App\n",
        )
        .map_err(|e| e.to_string())?;
    }
    if !env_path.exists() {
        fs::write(
            &env_path,
            "APP_PORT=8080\nLOG_LEVEL=info\nLOG_HTTP=true\nLOG_COLOR=true\nSTRICT_SITE_API=false\nJWT_SECRET=change_me\n",
        )
        .map_err(|e| e.to_string())?;
    }
    if !idx_path.exists() {
        fs::write(
            &idx_path,
            "<?php\n\nfunction handle(string $method, string $path, string $body): string {\n    $clean = path_clean($path);\n    if ($method === \"GET\" && $clean === \"/health\") {\n        return json_encode([\"status\" => \"ok\", \"app\" => cfg(\"title\")]);\n    }\n    return json_encode([\"message\" => \"Hello from VPHP v1.0.0!\", \"path\" => $clean]);\n}\n\nenv_load(\".env\");\n$port = env_int(\"APP_PORT\");\nif ($port === 0) {\n    $port = 8080;\n}\nlog_info(\"Server listening on http://127.0.0.1:{$port}\");\nvphp_http_serve($port, \"handle\");\n",
        )
        .map_err(|e| e.to_string())?;
    }
    ensure_ide_stubs(dir);
    Ok(())
}

fn collect_watch_files(php_path: &Path, visited: &mut HashSet<PathBuf>) {
    let Ok(canon) = fs::canonicalize(php_path) else { return; };
    if !visited.insert(canon.clone()) { return; }
    let Ok(raw) = fs::read_to_string(&canon) else { return; };
    let base_dir = canon.parent().unwrap_or_else(|| Path::new("."));
    for line in raw.lines() {
        let trimmed = line.trim();
        if trimmed.starts_with("require_once") && trimmed.ends_with(';') {
            let rest = trimmed["require_once".len()..trimmed.len() - 1].trim();
            let unquoted = rest.trim_matches(|c| c == '"' || c == '\'' || c == '(' || c == ')');
            collect_watch_files(&base_dir.join(unquoted), visited);
        }
    }
}

fn snapshot_mtimes(php_path: &Path, extra_files: &[&Path]) -> HashMap<PathBuf, SystemTime> {
    let mut files = HashSet::new();
    collect_watch_files(php_path, &mut files);
    for &p in extra_files {
        if let Ok(c) = fs::canonicalize(p) {
            files.insert(c);
        }
    }
    let mut map = HashMap::new();
    for f in files {
        if let Ok(meta) = fs::metadata(&f) {
            if let Ok(mt) = meta.modified() {
                map.insert(f, mt);
            }
        }
    }
    map
}

fn print_usage() {
    eprintln!("VPHP Compiler v{} (Self-Contained Rust -> C++20 Native PHP 8 + Watch + Native TLS/SMTP)", VPHP_VERSION);
    eprintln!("Usage:");
    eprintln!("  vphpc init  [dir]                                                      Create a starter VPHP project");
    eprintln!("  vphpc build [file.php] [-o <out>] [--config <file.cfg>] [--prod] [--target linux|windows] [--keep-cpp]");
    eprintln!("  vphpc watch [file.php] [-o <out>] [--config <file.cfg>] [--prod]       Auto-rebuild on .php file changes");
    eprintln!("  vphpc run   [file.php] [--config <file.cfg>]");
    eprintln!("  vphpc emit  [file.php] [-o <out.cpp>] [--config <file.cfg>]");
    eprintln!("  vphpc --version");
}

fn main() -> ExitCode {
    let args: Vec<String> = env::args().collect();
    if args.len() < 2 {
        print_usage();
        return ExitCode::from(1);
    }

    let cmd = args[1].as_str();
    if cmd == "--version" || cmd == "-V" || cmd == "version" {
        println!("vphpc {} (Rust -> C++20 Native PHP, Auto-Generated Zero-Dependency Runtime)", VPHP_VERSION);
        return ExitCode::SUCCESS;
    }
    if cmd == "--help" || cmd == "-h" || cmd == "help" {
        print_usage();
        return ExitCode::SUCCESS;
    }
    if cmd == "init" {
        let dir = args.get(2).map(PathBuf::from).unwrap_or_else(|| PathBuf::from("."));
        match init_project(&dir) {
            Ok(()) => {
                println!("[vphpc v{}] Initialized starter VPHP project in {}", VPHP_VERSION, dir.display());
                println!("Next: vphpc build && ./build/app-server");
                return ExitCode::SUCCESS;
            }
            Err(e) => {
                eprintln!("[vphpc] Init failed: {}", e);
                return ExitCode::from(1);
            }
        }
    }
    let mut php_arg: Option<PathBuf> = None;
    let mut out_arg: Option<PathBuf> = None;
    let mut cfg_arg: Option<PathBuf> = None;
    let mut keep_cpp_flag = false;
    let mut prod_flag = false;
    let mut no_cache_flag = false;
    let mut target_arg: Option<String> = None;

    let mut i = 2;
    while i < args.len() {
        match args[i].as_str() {
            "-o" | "--output" if i + 1 < args.len() => {
                out_arg = Some(PathBuf::from(&args[i + 1]));
                i += 2;
            }
            "-c" | "--config" if i + 1 < args.len() => {
                cfg_arg = Some(PathBuf::from(&args[i + 1]));
                i += 2;
            }
            "--target" if i + 1 < args.len() => {
                target_arg = Some(args[i + 1].to_lowercase());
                i += 2;
            }
            "--prod" | "--release" => {
                prod_flag = true;
                i += 1;
            }
            "--keep-cpp" => {
                keep_cpp_flag = true;
                i += 1;
            }
            "--no-cache" => {
                no_cache_flag = true;
                i += 1;
            }
            val if !val.starts_with('-') && php_arg.is_none() => {
                php_arg = Some(PathBuf::from(val));
                i += 1;
            }
            _ => i += 1,
        }
    }

    // Load vphp.cfg automatically if present, or explicit --config
    let cfg = if let Some(cp) = cfg_arg {
        match parse_cfg(&cp) {
            Ok(c) => c,
            Err(e) => {
                eprintln!("[vphpc] {}", e);
                return ExitCode::from(1);
            }
        }
    } else if Path::new("vphp.cfg").exists() {
        match parse_cfg(Path::new("vphp.cfg")) {
            Ok(c) => c,
            Err(e) => {
                eprintln!("[vphpc] {}", e);
                return ExitCode::from(1);
            }
        }
    } else {
        VphpConfig::default()
    };

    let php_path = match php_arg.or_else(|| cfg.entry.clone().map(PathBuf::from)) {
        Some(p) => p,
        None => {
            eprintln!("[vphpc] No PHP file specified (pass <file.php> or set 'entry' in vphp.cfg)");
            return ExitCode::from(1);
        }
    };

    let target_os = target_arg.unwrap_or_else(|| {
        if cfg!(windows) {
            "windows".into()
        } else {
            "linux".into()
        }
    });
    let ext = if target_os == "windows" { ".exe" } else { "" };
    let out_dir = cfg.out_dir.unwrap_or_else(|| "build".into());
    let bin_name = cfg
        .name
        .unwrap_or_else(|| php_path.file_stem().unwrap().to_string_lossy().to_string());
    let final_out = out_arg.clone().unwrap_or_else(|| PathBuf::from(&out_dir).join(format!("{}{}", bin_name, ext)));
    let keep_cpp = keep_cpp_flag || cfg.keep_cpp;
    let opt_flag = cfg.opt.unwrap_or_else(|| "-O3".into());

    let mounted_env = if let Some(ref ef) = cfg.env_file {
        let p = Path::new(ef);
        if p.exists() {
            load_env_file(p)
        } else {
            Vec::new()
        }
    } else {
        Vec::new()
    };

    match cmd {
        "emit" => {
            if let Some(dir) = php_path.parent() {
                let target_dir = if dir.as_os_str().is_empty() { Path::new(".") } else { dir };
                ensure_ide_stubs(target_dir);
            }
            match compile_to_cpp(&php_path, &cfg.app_settings, &mounted_env) {
            Ok((cpp, rt_modules)) => {
                if let Some(op) = out_arg {
                    if let Some(parent) = op.parent() {
                        let _ = fs::create_dir_all(parent);
                    }
                    if let Err(e) = fs::write(&op, cpp) {
                        eprintln!("[vphpc] Failed to write {}: {}", op.display(), e);
                        return ExitCode::from(1);
                    }
                    println!(
                        "[vphpc v{}] Emitted standalone C++20 source: {} (runtime: {})",
                        VPHP_VERSION,
                        op.display(),
                        rt_modules.join(", ")
                    );
                } else {
                    print!("{}", cpp);
                }
                ExitCode::SUCCESS
            }
            Err(e) => {
                eprintln!("[vphpc] {}", e);
                ExitCode::from(1)
            }
        }
        }
        "build" => {
            let t0 = Instant::now();
            match build_binary(&php_path, &final_out, keep_cpp, &opt_flag, prod_flag, &target_os, &cfg.app_settings, &mounted_env, no_cache_flag) {
                Ok((rt_modules, compiled_cnt, total_cnt)) => {
                    if !mounted_env.is_empty() {
                        println!(
                            "[vphpc v{}] Mounted {} keys from {} into binary",
                            VPHP_VERSION,
                            mounted_env.len(),
                            cfg.env_file.as_deref().unwrap_or(".env")
                        );
                    }
                    println!(
                        "[vphpc v{}] Incremental Multi-TU: {}/{} modules compiled ({} cached) in {:.2}s",
                        VPHP_VERSION,
                        compiled_cnt,
                        total_cnt,
                        total_cnt.saturating_sub(compiled_cnt),
                        t0.elapsed().as_secs_f64()
                    );
                    println!(
                        "[vphpc v{}] Auto-generated runtime: {}",
                        VPHP_VERSION,
                        rt_modules.join(", ")
                    );
                    println!(
                        "[vphpc v{}] Built native {} binary{}: {}",
                        VPHP_VERSION,
                        target_os,
                        if prod_flag { " (production)" } else { "" },
                        final_out.display()
                    );
                    ExitCode::SUCCESS
                }
                Err(e) => {
                    eprintln!("[vphpc] {}", e);
                    ExitCode::from(1)
                }
            }
        }
        "watch" => {
            println!("[vphpc v{}] Watching {} for changes (Ctrl+C to stop)...", VPHP_VERSION, php_path.display());
            let mut extra: Vec<PathBuf> = Vec::new();
            if Path::new("vphp.cfg").exists() { extra.push(PathBuf::from("vphp.cfg")); }
            if let Some(ref ef) = cfg.env_file { extra.push(PathBuf::from(ef)); }
            let extra_refs: Vec<&Path> = extra.iter().map(|p| p.as_path()).collect();
            let mut prev_snap = HashMap::new();
            loop {
                let cur_snap = snapshot_mtimes(&php_path, &extra_refs);
                if cur_snap != prev_snap {
                    let t0 = Instant::now();
                    let fresh_env = cfg.env_file.as_ref().map(|ef| load_env_file(Path::new(ef))).unwrap_or_default();
                    match build_binary(&php_path, &final_out, keep_cpp, &opt_flag, prod_flag, &target_os, &cfg.app_settings, &fresh_env, false) {
                        Ok((rt_mods, comp, tot)) => println!(
                            "[vphpc v{}] Rebuilt {} in {:.2}s ({}/{} modules compiled, watching {} files, runtime: {})",
                            VPHP_VERSION,
                            final_out.display(),
                            t0.elapsed().as_secs_f64(),
                            comp,
                            tot,
                            cur_snap.len(),
                            rt_mods.join(", ")
                        ),
                        Err(e) => eprintln!("[vphpc v{}] Build error:\n{}", VPHP_VERSION, e),
                    }
                    prev_snap = cur_snap;
                }
                thread::sleep(Duration::from_millis(450));
            }
        }
        "run" => {
            if let Err(e) = build_binary(&php_path, &final_out, keep_cpp, &opt_flag, prod_flag, &target_os, &cfg.app_settings, &mounted_env, no_cache_flag) {
                eprintln!("[vphpc] {}", e);
                return ExitCode::from(1);
            }
            match Command::new(&final_out).status() {
                Ok(status) => ExitCode::from(status.code().unwrap_or(0) as u8),
                Err(e) => {
                    eprintln!("[vphpc] Failed to run binary: {}", e);
                    ExitCode::from(1)
                }
            }
        }
        _ => {
            print_usage();
            ExitCode::from(1)
        }
    }
}
