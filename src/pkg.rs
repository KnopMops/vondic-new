use std::collections::BTreeMap;
use std::env;
use std::fs;
use std::io::{self, IsTerminal, Write};
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::{SystemTime, UNIX_EPOCH};

const VERSION_JSON_URL: &str =
    "https://raw.githubusercontent.com/KnopMops/vphp-compilator/main/version.json";
const REGISTRY_JSON_URL: &str =
    "https://raw.githubusercontent.com/KnopMops/vphp-compilator/main/registry.json";
const EMBEDDED_REGISTRY: &str = include_str!("../registry.json");

// =============================================================================
// Minimal Zero-Dependency SHA-256 (for binary & package integrity verification)
// =============================================================================

pub fn sha256_hex(data: &[u8]) -> String {
    const K: [u32; 64] = [
        0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
        0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
        0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
        0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
        0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
        0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
        0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
        0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
    ];
    let mut h: [u32; 8] = [
        0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
        0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
    ];
    let mut msg = data.to_vec();
    let bit_len = (data.len() as u64) * 8;
    msg.push(0x80);
    while (msg.len() % 64) != 56 {
        msg.push(0);
    }
    msg.extend_from_slice(&bit_len.to_be_bytes());

    for chunk in msg.chunks_exact(64) {
        let mut w = [0u32; 64];
        for i in 0..16 {
            w[i] = u32::from_be_bytes([chunk[i * 4], chunk[i * 4 + 1], chunk[i * 4 + 2], chunk[i * 4 + 3]]);
        }
        for i in 16..64 {
            let s0 = w[i - 15].rotate_right(7) ^ w[i - 15].rotate_right(18) ^ (w[i - 15] >> 3);
            let s1 = w[i - 2].rotate_right(17) ^ w[i - 2].rotate_right(19) ^ (w[i - 2] >> 10);
            w[i] = w[i - 16].wrapping_add(s0).wrapping_add(w[i - 7]).wrapping_add(s1);
        }
        let [mut a, mut b, mut c, mut d, mut e, mut f, mut g, mut hh] = h;
        for i in 0..64 {
            let s1 = e.rotate_right(6) ^ e.rotate_right(11) ^ e.rotate_right(25);
            let ch = (e & f) ^ ((!e) & g);
            let t1 = hh.wrapping_add(s1).wrapping_add(ch).wrapping_add(K[i]).wrapping_add(w[i]);
            let s0 = a.rotate_right(2) ^ a.rotate_right(13) ^ a.rotate_right(22);
            let maj = (a & b) ^ (a & c) ^ (b & c);
            let t2 = s0.wrapping_add(maj);
            hh = g;
            g = f;
            f = e;
            e = d.wrapping_add(t1);
            d = c;
            c = b;
            b = a;
            a = t1.wrapping_add(t2);
        }
        h[0] = h[0].wrapping_add(a);
        h[1] = h[1].wrapping_add(b);
        h[2] = h[2].wrapping_add(c);
        h[3] = h[3].wrapping_add(d);
        h[4] = h[4].wrapping_add(e);
        h[5] = h[5].wrapping_add(f);
        h[6] = h[6].wrapping_add(g);
        h[7] = h[7].wrapping_add(hh);
    }
    let mut out = String::with_capacity(64);
    for v in h {
        out.push_str(&format!("{:08x}", v));
    }
    out
}

fn vphp_home_dir() -> PathBuf {
    let home = env::var("USERPROFILE")
        .or_else(|_| env::var("HOME"))
        .unwrap_or_else(|_| ".".into());
    PathBuf::from(home).join(".vphp")
}

fn now_unix_sec() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

fn curl_fetch_string(url: &str, timeout_sec: u32) -> Result<String, String> {
    let out = Command::new("curl")
        .arg("-fsSL")
        .arg("--max-time")
        .arg(timeout_sec.to_string())
        .arg(url)
        .output()
        .map_err(|e| format!("Failed to run curl: {}", e))?;
    if !out.status.success() {
        return Err(format!("HTTP fetch failed for {}", url));
    }
    Ok(String::from_utf8_lossy(&out.stdout).to_string())
}

fn curl_download_file(url: &str, dest: &Path, timeout_sec: u32) -> Result<(), String> {
    if let Some(parent) = dest.parent() {
        let _ = fs::create_dir_all(parent);
    }
    let out = Command::new("curl")
        .arg("-fsSL")
        .arg("--max-time")
        .arg(timeout_sec.to_string())
        .arg("-o")
        .arg(dest)
        .arg(url)
        .output()
        .map_err(|e| format!("Failed to run curl: {}", e))?;
    if !out.status.success() {
        let err = String::from_utf8_lossy(&out.stderr);
        return Err(format!("Download failed ({}): {}", url, err.trim()));
    }
    Ok(())
}

fn json_extract_str(json: &str, key: &str) -> Option<String> {
    let needle = format!("\"{}\"", key);
    let pos = json.find(&needle)?;
    let after = &json[pos + needle.len()..];
    let colon = after.find(':')?;
    let rest = after[colon + 1..].trim_start();
    if !rest.starts_with('"') {
        return None;
    }
    let mut out = String::new();
    let mut chars = rest[1..].chars();
    while let Some(c) = chars.next() {
        if c == '\\' {
            if let Some(esc) = chars.next() {
                match esc {
                    'n' => out.push('\n'),
                    'r' => out.push('\r'),
                    't' => out.push('\t'),
                    other => out.push(other),
                }
            }
        } else if c == '"' {
            return Some(out);
        } else {
            out.push(c);
        }
    }
    None
}

fn version_tuple(v: &str) -> (u32, u32, u32) {
    let clean = v.trim().trim_start_matches('v');
    let mut parts = clean.split('.');
    let a = parts.next().and_then(|s| s.parse().ok()).unwrap_or(0);
    let b = parts.next().and_then(|s| s.parse().ok()).unwrap_or(0);
    let c = parts.next().and_then(|s| s.parse().ok()).unwrap_or(0);
    (a, b, c)
}

// =============================================================================
// Part 1: Self-Update Check & `vphpc update`
// =============================================================================

pub fn cleanup_old_binary() {
    if let Ok(exe) = env::current_exe() {
        let old = exe.with_extension(if cfg!(windows) { "exe.old" } else { "old" });
        if old.exists() {
            let _ = fs::remove_file(old);
        }
    }
}

pub fn check_for_updates_if_due(current_version: &str) {
    if env::var("CI").is_ok() || env::var("VPHP_NO_UPDATE_CHECK").is_ok() {
        return;
    }
    let home = vphp_home_dir();
    let cache_file = home.join("update_check.txt");
    let now = now_unix_sec();

    let mut remote_ver = String::new();
    let mut need_fetch = true;

    if let Ok(raw) = fs::read_to_string(&cache_file) {
        let mut lines = raw.lines();
        let ts = lines.next().and_then(|s| s.parse::<u64>().ok()).unwrap_or(0);
        let ver = lines.next().unwrap_or("").trim().to_string();
        if now.saturating_sub(ts) < 86400 && !ver.is_empty() {
            remote_ver = ver;
            need_fetch = false;
        }
    }

    if need_fetch {
        if let Ok(body) = curl_fetch_string(VERSION_JSON_URL, 2) {
            if let Some(v) = json_extract_str(&body, "version") {
                remote_ver = v;
                let _ = fs::create_dir_all(&home);
                let _ = fs::write(&cache_file, format!("{}\n{}\n", now, remote_ver));
            }
        }
    }

    if remote_ver.is_empty() || version_tuple(&remote_ver) <= version_tuple(current_version) {
        return;
    }

    eprintln!(
        "[vphpc] Доступна новая версия v{} (у вас v{}).",
        remote_ver, current_version
    );
    if !io::stdin().is_terminal() {
        eprintln!("[vphpc] Для обновления выполните: vphpc update");
        return;
    }

    eprint!("[vphpc] Обновить vphpc сейчас? [y/N]: ");
    let _ = io::stderr().flush();
    let mut answer = String::new();
    if io::stdin().read_line(&mut answer).is_ok() {
        let a = answer.trim().to_lowercase();
        if a == "y" || a == "yes" || a == "д" || a == "да" {
            match run_update(current_version, false) {
                Ok(msg) => println!("[vphpc update] {}", msg),
                Err(e) => eprintln!("[vphpc update] {}", e),
            }
        }
    }
}

pub fn run_update(current_version: &str, force: bool) -> Result<String, String> {
    println!("[vphpc update] Проверка последней версии на GitHub...");
    let body = curl_fetch_string(VERSION_JSON_URL, 10)?;
    let latest = json_extract_str(&body, "version").ok_or("Invalid version.json: missing 'version'")?;
    let notes = json_extract_str(&body, "notes").unwrap_or_default();

    if !force && version_tuple(&latest) <= version_tuple(current_version) {
        return Ok(format!("У вас уже установлена последняя версия v{}.", current_version));
    }

    let url_key = if cfg!(windows) { "windows_url" } else { "linux_url" };
    let sha_key = if cfg!(windows) { "windows_sha256" } else { "linux_sha256" };
    let dl_url = json_extract_str(&body, url_key)
        .ok_or_else(|| format!("No download URL ('{}') in version.json", url_key))?;
    let expected_sha = json_extract_str(&body, sha_key).unwrap_or_default();

    let cur_exe = env::current_exe().map_err(|e| format!("Cannot resolve current exe: {}", e))?;
    let tmp_exe = cur_exe.with_extension(if cfg!(windows) { "exe.new" } else { "new" });
    let old_exe = cur_exe.with_extension(if cfg!(windows) { "exe.old" } else { "old" });

    println!("[vphpc update] Скачивание v{} ({})...", latest, dl_url);
    curl_download_file(&dl_url, &tmp_exe, 60)?;

    if expected_sha.is_empty() || expected_sha.eq_ignore_ascii_case("none") {
        let _ = fs::remove_file(&tmp_exe);
        return Err(format!(
            "Refusing to install unverified binary: '{}' is missing or 'none' in version.json",
            sha_key
        ));
    }
    let bytes = fs::read(&tmp_exe).map_err(|e| e.to_string())?;
    let actual = sha256_hex(&bytes);
    if actual.to_lowercase() != expected_sha.to_lowercase() {
        let _ = fs::remove_file(&tmp_exe);
        return Err(format!(
            "SHA-256 mismatch! Expected {}, got {}",
            expected_sha, actual
        ));
    }

    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(&tmp_exe, fs::Permissions::from_mode(0o755));
    }

    let _ = fs::remove_file(&old_exe);
    fs::rename(&cur_exe, &old_exe)
        .map_err(|e| format!("Failed to move current binary aside: {}", e))?;
    if let Err(e) = fs::rename(&tmp_exe, &cur_exe) {
        let _ = fs::rename(&old_exe, &cur_exe);
        return Err(format!("Failed to install new binary: {}", e));
    }

    let home = vphp_home_dir();
    let _ = fs::create_dir_all(&home);
    let _ = fs::write(home.join("update_check.txt"), format!("{}\n{}\n", now_unix_sec(), latest));

    let mut msg = format!("Успешно обновлено: v{} -> v{}!", current_version, latest);
    if !notes.is_empty() {
        msg.push_str(&format!("\n  Изменения: {}", notes));
    }
    Ok(msg)
}

// =============================================================================
// Part 2: Built-in Zero-Dependency Package Manager (`vphpc add/remove/install/search/pkg`)
// =============================================================================

#[derive(Clone, Debug)]
pub struct RegistryPkg {
    pub name: String,
    pub version: String,
    pub description: String,
    pub url: String,
    pub entry: String,
}

fn parse_registry_entries(raw: &str) -> Vec<RegistryPkg> {
    let mut out = Vec::new();
    let mut pos = 0;
    while let Some(open) = raw[pos..].find('{') {
        let start = pos + open;
        let mut depth = 0usize;
        let mut end = None;
        for (idx, ch) in raw[start..].char_indices() {
            if ch == '{' {
                depth += 1;
            } else if ch == '}' {
                depth -= 1;
                if depth == 0 {
                    end = Some(start + idx + 1);
                    break;
                }
            }
        }
        let Some(e) = end else { break };
        let obj = &raw[start..e];
        if let (Some(name), Some(version), Some(url)) = (
            json_extract_str(obj, "name"),
            json_extract_str(obj, "version"),
            json_extract_str(obj, "url"),
        ) {
            out.push(RegistryPkg {
                name,
                version,
                description: json_extract_str(obj, "description").unwrap_or_default(),
                url,
                entry: json_extract_str(obj, "entry").unwrap_or_else(|| "vphp.php".into()),
            });
        }
        pos = e;
    }
    out
}

fn load_registry() -> Vec<RegistryPkg> {
    if let Ok(remote) = curl_fetch_string(REGISTRY_JSON_URL, 4) {
        let parsed = parse_registry_entries(&remote);
        if !parsed.is_empty() {
            return parsed;
        }
    }
    parse_registry_entries(EMBEDDED_REGISTRY)
}

fn read_cfg_dependencies(cfg_path: &Path) -> BTreeMap<String, String> {
    let mut deps = BTreeMap::new();
    let Ok(raw) = fs::read_to_string(cfg_path) else {
        return deps;
    };
    let mut in_deps = false;
    for line in raw.trim_start_matches('\u{FEFF}').lines() {
        let t = line.trim();
        if t.is_empty() || t.starts_with('#') || t.starts_with(';') {
            continue;
        }
        if t.starts_with('[') && t.ends_with(']') {
            in_deps = t[1..t.len() - 1].trim().eq_ignore_ascii_case("dependencies");
            continue;
        }
        if in_deps {
            if let Some((k, v)) = t.split_once('=') {
                deps.insert(k.trim().to_string(), v.trim().trim_matches('"').to_string());
            }
        }
    }
    deps
}

fn write_cfg_dependency(cfg_path: &Path, pkg: &str, ver: &str, remove: bool) -> Result<(), String> {
    let existing = fs::read_to_string(cfg_path).unwrap_or_else(|_| {
        "[compiler]\nentry = index.php\nout_dir = build\nname = app-server\n".into()
    });
    let mut out_lines: Vec<String> = Vec::new();
    let mut in_deps = false;
    let mut saw_deps_section = false;
    let mut updated = false;

    for line in existing.lines() {
        let t = line.trim();
        if t.starts_with('[') && t.ends_with(']') {
            if in_deps && !remove && !updated {
                out_lines.push(format!("{} = \"{}\"", pkg, ver));
                updated = true;
            }
            in_deps = t[1..t.len() - 1].trim().eq_ignore_ascii_case("dependencies");
            if in_deps {
                saw_deps_section = true;
            }
            out_lines.push(line.to_string());
            continue;
        }
        if in_deps {
            if let Some((k, _)) = t.split_once('=') {
                if k.trim() == pkg {
                    if !remove {
                        out_lines.push(format!("{} = \"{}\"", pkg, ver));
                        updated = true;
                    }
                    continue;
                }
            }
        }
        out_lines.push(line.to_string());
    }

    if !remove && !updated {
        if !saw_deps_section {
            if !out_lines.last().map(|l| l.is_empty()).unwrap_or(true) {
                out_lines.push(String::new());
            }
            out_lines.push("[dependencies]".into());
        }
        out_lines.push(format!("{} = \"{}\"", pkg, ver));
    }

    fs::write(cfg_path, out_lines.join("\n") + "\n").map_err(|e| e.to_string())
}

fn extract_zip(zip_path: &Path, dest_dir: &Path) -> Result<(), String> {
    fs::create_dir_all(dest_dir).map_err(|e| e.to_string())?;
    let status = if cfg!(windows) {
        Command::new("tar")
            .arg("-xf")
            .arg(zip_path)
            .arg("-C")
            .arg(dest_dir)
            .status()
            .map_err(|e| format!("Failed to run tar: {}", e))?
    } else {
        Command::new("unzip")
            .arg("-oq")
            .arg(zip_path)
            .arg("-d")
            .arg(dest_dir)
            .status()
            .or_else(|_| {
                Command::new("tar")
                    .arg("-xf")
                    .arg(zip_path)
                    .arg("-C")
                    .arg(dest_dir)
                    .status()
            })
            .map_err(|e| format!("Failed to extract zip: {}", e))?
    };
    if !status.success() {
        return Err(format!("Failed to extract archive {}", zip_path.display()));
    }
    Ok(())
}

fn copy_dir_recursive(src: &Path, dst: &Path) -> Result<(), String> {
    fs::create_dir_all(dst).map_err(|e| e.to_string())?;
    for entry in fs::read_dir(src).map_err(|e| e.to_string())?.flatten() {
        let p = entry.path();
        let target = dst.join(entry.file_name());
        if p.is_dir() {
            copy_dir_recursive(&p, &target)?;
        } else {
            fs::copy(&p, &target).map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

fn install_single_package(pkg_spec: &str, ver_hint: &str, registry: &[RegistryPkg]) -> Result<(String, String, String), String> {
    let packages_root = PathBuf::from("vphp_packages");
    fs::create_dir_all(&packages_root).map_err(|e| e.to_string())?;
    let cache_dir = vphp_home_dir().join("cache");
    fs::create_dir_all(&cache_dir).map_err(|e| e.to_string())?;

    // Case A: composer:vendor/package (Packagist API -> zipball -> AOT compatibility check)
    if let Some(comp_rest) = pkg_spec.strip_prefix("composer:") {
        let (pkg_name, _req_ver) = match comp_rest.split_once('@') {
            Some((n, v)) => (n.trim(), v.trim()),
            None => (comp_rest.trim(), ""),
        };
        let parts: Vec<&str> = pkg_name.split('/').collect();
        if parts.len() != 2 {
            return Err(format!("Invalid Composer package '{}'. Expected composer:vendor/package", pkg_spec));
        }
        let api_url = format!("https://repo.packagist.org/p2/{}/{}.json", parts[0], parts[1]);
        let meta = curl_fetch_string(&api_url, 15)?;
        let dist_pos = meta
            .find("\"dist\"")
            .ok_or_else(|| format!("Packagist metadata for '{}' has no dist archive", pkg_name))?;
        let dist_slice = &meta[dist_pos..];
        let zip_url = json_extract_str(dist_slice, "url")
            .ok_or_else(|| format!("No dist.url found in Packagist for '{}'", pkg_name))?;
        let version = json_extract_str(&meta[..dist_pos], "version")
            .unwrap_or_else(|| "latest".into());

        let target_dir = packages_root.join(parts[0]).join(parts[1]);
        let safe_ver = version.replace('/', "_");
        let cache_zip = cache_dir.join(format!("composer_{}_{}_{}.zip", parts[0], parts[1], safe_ver));
        if !cache_zip.exists() {
            curl_download_file(&zip_url, &cache_zip, 45)?;
        }
        let sha = sha256_hex(&fs::read(&cache_zip).map_err(|e| e.to_string())?);
        let tmp_extract = cache_dir.join(format!("_tmp_comp_{}_{}", parts[0], parts[1]));
        let _ = fs::remove_dir_all(&tmp_extract);
        extract_zip(&cache_zip, &tmp_extract)?;
        let _ = fs::remove_dir_all(&target_dir);
        let mut inner = tmp_extract.clone();
        if let Ok(mut rd) = fs::read_dir(&tmp_extract) {
            if let Some(Ok(first)) = rd.next() {
                if first.path().is_dir() {
                    inner = first.path();
                }
            }
        }
        copy_dir_recursive(&inner, &target_dir)?;
        let _ = fs::remove_dir_all(&tmp_extract);
        audit_aot_compatibility(&target_dir, pkg_name);
        return Ok((pkg_name.to_string(), version, sha));
    }

    // Case B: github:owner/repo[@ref]
    if let Some(gh_rest) = pkg_spec.strip_prefix("github:") {
        let (repo_part, git_ref) = match gh_rest.split_once('@') {
            Some((r, rf)) => (r, rf),
            None => (gh_rest, if ver_hint.is_empty() { "main" } else { ver_hint }),
        };
        let parts: Vec<&str> = repo_part.split('/').collect();
        if parts.len() != 2 {
            return Err(format!("Invalid GitHub package '{}'. Expected github:owner/repo", pkg_spec));
        }
        let pkg_name = format!("{}/{}", parts[0], parts[1]);
        let target_dir = packages_root.join(parts[0]).join(parts[1]);
        let zip_url = format!(
            "https://github.com/{}/{}/archive/refs/heads/{}.zip",
            parts[0], parts[1], git_ref
        );
        let cache_zip = cache_dir.join(format!("{}_{}_{}.zip", parts[0], parts[1], git_ref));
        if !cache_zip.exists() {
            curl_download_file(&zip_url, &cache_zip, 45)?;
        }
        let sha = sha256_hex(&fs::read(&cache_zip).map_err(|e| e.to_string())?);
        let tmp_extract = cache_dir.join(format!("_tmp_{}_{}", parts[0], parts[1]));
        let _ = fs::remove_dir_all(&tmp_extract);
        extract_zip(&cache_zip, &tmp_extract)?;
        let _ = fs::remove_dir_all(&target_dir);
        // GitHub zipball has a single top-level folder <repo>-<ref>
        let mut inner = tmp_extract.clone();
        if let Ok(mut rd) = fs::read_dir(&tmp_extract) {
            if let Some(Ok(first)) = rd.next() {
                if first.path().is_dir() {
                    inner = first.path();
                }
            }
        }
        copy_dir_recursive(&inner, &target_dir)?;
        let _ = fs::remove_dir_all(&tmp_extract);
        return Ok((pkg_name, git_ref.to_string(), sha));
    }

    // Case B: Official registry package (e.g. vphp/framework)
    let entry = registry
        .iter()
        .find(|p| p.name == pkg_spec)
        .ok_or_else(|| format!("Пакет '{}' не найден в реестре. Используйте 'vphpc search' или 'github:owner/repo'.", pkg_spec))?;

    let parts: Vec<&str> = entry.name.split('/').collect();
    if parts.len() != 2 {
        return Err(format!("Invalid package name '{}'", entry.name));
    }
    let target_dir = packages_root.join(parts[0]).join(parts[1]);
    let _ = fs::remove_dir_all(&target_dir);
    fs::create_dir_all(&target_dir).map_err(|e| e.to_string())?;

    if entry.url.ends_with(".zip") {
        let cache_zip = cache_dir.join(format!("{}_{}_{}.zip", parts[0], parts[1], entry.version));
        if !cache_zip.exists() {
            curl_download_file(&entry.url, &cache_zip, 45)?;
        }
        let sha = sha256_hex(&fs::read(&cache_zip).map_err(|e| e.to_string())?);
        extract_zip(&cache_zip, &target_dir)?;
        return Ok((entry.name.clone(), entry.version.clone(), sha));
    }

    // Single-file PHP package URL
    let dest_file = target_dir.join(&entry.entry);
    curl_download_file(&entry.url, &dest_file, 30)?;
    let sha = sha256_hex(&fs::read(&dest_file).map_err(|e| e.to_string())?);
    Ok((entry.name.clone(), entry.version.clone(), sha))
}

fn write_lockfile(entries: &[(String, String, String)]) -> Result<(), String> {
    let mut out = String::from("# Auto-generated by vphpc — do not edit manually\n");
    for (name, ver, sha) in entries {
        out.push_str(&format!("{} = {} | sha256:{}\n", name, ver, sha));
    }
    fs::write("vphp.lock", out).map_err(|e| e.to_string())
}

pub fn cmd_search(query: &str) {
    let reg = load_registry();
    let q = query.trim().to_lowercase();
    let mut found = 0usize;
    println!("Официальный реестр пакетов VPHP:");
    for p in &reg {
        if q.is_empty()
            || p.name.to_lowercase().contains(&q)
            || p.description.to_lowercase().contains(&q)
        {
            println!("  {:<20} v{:<8} — {}", p.name, p.version, p.description);
            found += 1;
        }
    }
    if found == 0 {
        println!("  Ничего не найдено по запросу '{}'. Можно установить любой пакет с GitHub: vphpc add github:user/repo", query);
    }
}

pub fn cmd_add(pkg_spec: &str) -> Result<(), String> {
    let reg = load_registry();
    println!("[vphpc pkg] Установка {}...", pkg_spec);
    let (name, ver, sha) = install_single_package(pkg_spec, "", &reg)?;
    let cfg_path = Path::new("vphp.cfg");
    write_cfg_dependency(cfg_path, pkg_spec, &ver, false)?;
    let mut lock_entries = vec![(name.clone(), ver.clone(), sha)];
    if let Ok(existing) = fs::read_to_string("vphp.lock") {
        for line in existing.lines() {
            if line.starts_with('#') || line.trim().is_empty() {
                continue;
            }
            if let Some((k, rest)) = line.split_once('=') {
                let k = k.trim().to_string();
                if k != name {
                    let parts: Vec<&str> = rest.split('|').collect();
                    let lv = parts.first().map(|s| s.trim()).unwrap_or("").to_string();
                    let ls = parts
                        .get(1)
                        .map(|s| s.trim().trim_start_matches("sha256:"))
                        .unwrap_or("")
                        .to_string();
                    lock_entries.push((k, lv, ls));
                }
            }
        }
    }
    lock_entries.sort_by(|a, b| a.0.cmp(&b.0));
    write_lockfile(&lock_entries)?;
    println!(
        "[vphpc pkg] Установлен {} v{} -> vphp_packages/{}",
        name, ver, name
    );
    println!("  Подключение в PHP: require_once \"@{}\";", name);
    Ok(())
}

pub fn cmd_remove(pkg_spec: &str) -> Result<(), String> {
    let cfg_path = Path::new("vphp.cfg");
    write_cfg_dependency(cfg_path, pkg_spec, "", true)?;
    let clean = pkg_spec.strip_prefix("github:").unwrap_or(pkg_spec);
    let clean = clean.split('@').next().unwrap_or(clean);
    let parts: Vec<&str> = clean.split('/').collect();
    if parts.len() == 2 {
        let dir = PathBuf::from("vphp_packages").join(parts[0]).join(parts[1]);
        if dir.exists() {
            let _ = fs::remove_dir_all(&dir);
        }
    }
    println!("[vphpc pkg] Пакет {} удалён из vphp.cfg и vphp_packages/", pkg_spec);
    Ok(())
}

pub fn cmd_install() -> Result<(), String> {
    let cfg_path = Path::new("vphp.cfg");
    let deps = read_cfg_dependencies(cfg_path);
    if deps.is_empty() {
        println!("[vphpc pkg] Зависимости в [dependencies] vphp.cfg не указаны.");
        return Ok(());
    }
    let reg = load_registry();
    let mut lock_entries = Vec::new();
    for (spec, ver) in &deps {
        println!("[vphpc pkg] Установка {} ({})...", spec, ver);
        let (name, installed_ver, sha) = install_single_package(spec, ver, &reg)?;
        lock_entries.push((name, installed_ver, sha));
    }
    write_lockfile(&lock_entries)?;
    println!("[vphpc pkg] Установлено пакетов: {}", lock_entries.len());
    Ok(())
}

pub fn cmd_list() {
    let deps = read_cfg_dependencies(Path::new("vphp.cfg"));
    if deps.is_empty() {
        println!("[vphpc pkg] Установленных пакетов в vphp.cfg нет.");
        return;
    }
    println!("Зависимости проекта (vphp.cfg):");
    for (k, v) in deps {
        let clean = k.strip_prefix("github:").unwrap_or(&k);
        let clean = clean.split('@').next().unwrap_or(clean);
        let installed = PathBuf::from("vphp_packages").join(clean).exists();
        println!(
            "  {:<24} {:<10} [{}]",
            k,
            v,
            if installed { "installed" } else { "missing — run vphpc install" }
        );
    }
}

/// Resolves `require_once "@vendor/pkg";` or `require_once "@vendor/pkg/File.php";`
pub fn resolve_package_require(spec: &str) -> Option<PathBuf> {
    let rest = spec.strip_prefix('@')?;
    let segs: Vec<&str> = rest.split('/').collect();
    if segs.len() < 2 {
        return None;
    }
    let pkg_dir = PathBuf::from("vphp_packages").join(segs[0]).join(segs[1]);
    if segs.len() > 2 {
        let sub = pkg_dir.join(segs[2..].join("/"));
        if sub.exists() {
            return Some(sub);
        }
    }
    for cand in ["vphp.php", "index.php", "src/index.php", "vphp_mailer.php", "vondic_bot.php"] {
        let p = pkg_dir.join(cand);
        if p.exists() {
            return Some(p);
        }
    }
    // Fallback: inspect composer.json autoload.files
    if let Ok(raw) = fs::read_to_string(pkg_dir.join("composer.json")) {
        if let Some(fpos) = raw.find("\"files\"") {
            if let Some(lb) = raw[fpos..].find('[') {
                if let Some(rb) = raw[fpos + lb..].find(']') {
                    let inner = &raw[fpos + lb + 1..fpos + lb + rb];
                    for tok in inner.split(',') {
                        let rel = tok.trim().trim_matches('"').replace("\\/", "/");
                        if !rel.is_empty() {
                            let cand = pkg_dir.join(rel);
                            if cand.exists() {
                                return Some(cand);
                            }
                        }
                    }
                }
            }
        }
    }
    None
}

/// Scans installed `vphp_packages/*/*/composer.json` for PSR-4 namespace roots
pub fn collect_installed_psr4() -> Vec<(String, PathBuf)> {
    let mut out = Vec::new();
    let root = PathBuf::from("vphp_packages");
    let Ok(vendors) = fs::read_dir(&root) else { return out; };
    for v_ent in vendors.flatten() {
        if !v_ent.path().is_dir() { continue; }
        let Ok(pkgs) = fs::read_dir(v_ent.path()) else { continue; };
        for p_ent in pkgs.flatten() {
            let pdir = p_ent.path();
            if !pdir.is_dir() { continue; }
            let Ok(raw) = fs::read_to_string(pdir.join("composer.json")) else { continue; };
            if let Some(p4) = raw.find("\"psr-4\"") {
                if let Some(lb) = raw[p4..].find('{') {
                    if let Some(rb) = raw[p4 + lb..].find('}') {
                        let block = &raw[p4 + lb + 1..p4 + lb + rb];
                        for entry in block.split(',') {
                            if let Some((k, v)) = entry.split_once(':') {
                                let ns = k.trim().trim_matches('"').replace("\\\\", "\\");
                                let rel = v.trim().trim_matches('"').replace("\\/", "/");
                                if !ns.is_empty() && !rel.is_empty() {
                                    out.push((ns, pdir.join(rel)));
                                }
                            }
                        }
                    }
                }
            }
        }
    }
    out
}

fn scan_php_files(dir: &Path, out: &mut Vec<PathBuf>) {
    let Ok(rd) = fs::read_dir(dir) else { return; };
    for ent in rd.flatten() {
        let p = ent.path();
        if p.is_dir() {
            let name = p.file_name().map(|s| s.to_string_lossy().to_string()).unwrap_or_default();
            if name != "tests" && name != "test" && !name.starts_with('.') {
                scan_php_files(&p, out);
            }
        } else if p.extension().and_then(|s| s.to_str()) == Some("php") {
            out.push(p);
        }
    }
}

fn audit_aot_compatibility(pkg_dir: &Path, pkg_name: &str) {
    let mut files = Vec::new();
    scan_php_files(pkg_dir, &mut files);
    let mut warnings = Vec::new();
    let patterns = [
        ("ReflectionClass", "Reflection API"),
        ("ReflectionMethod", "Reflection API"),
        ("ReflectionFunction", "Reflection API"),
        ("eval(", "eval()"),
        ("function __call(", "magic __call()"),
        ("function __get(", "magic __get()"),
        ("function __set(", "magic __set()"),
    ];
    for f in &files {
        if let Ok(src) = fs::read_to_string(f) {
            for (pat, label) in patterns {
                if src.contains(pat) {
                    let fname = f.file_name().map(|s| s.to_string_lossy().to_string()).unwrap_or_default();
                    warnings.push(format!("{} ({})", fname, label));
                    break;
                }
            }
        }
    }
    if warnings.is_empty() {
        println!(
            "[vphpc aot] OK — пакет '{}' ({} PHP-файл(ов)) совместим с AOT-компиляцией!",
            pkg_name,
            files.len()
        );
    } else {
        let preview: Vec<String> = warnings.iter().take(4).cloned().collect();
        println!(
            "[vphpc aot] ВНИМАНИЕ — пакет '{}' использует динамические фичи PHP ({} файл(ов): {}). Части пакета могут не скомпилироваться в AOT.",
            pkg_name,
            warnings.len(),
            preview.join(", ")
        );
    }
}

const BASE_PACKAGES_JSON_URL: &str =
    "https://raw.githubusercontent.com/KnopMops/vphp-base-packages/main/packages.json";

#[derive(Clone)]
struct BasePkgItem {
    name: String,
    version: String,
    description: String,
    path: String,
    selected: bool,
}

fn parse_base_packages_json(raw: &str) -> Vec<BasePkgItem> {
    let mut items = Vec::new();
    let mut pos = 0;
    while let Some(rel) = raw[pos..].find("\"name\"") {
        let start = pos + rel;
        let obj_end = raw[start..].find('}').map(|i| start + i).unwrap_or(raw.len());
        let slice = &raw[start..obj_end];
        let name = json_extract_str(slice, "name").unwrap_or_default();
        let version = json_extract_str(slice, "version").unwrap_or_else(|| "2.0.0".into());
        let description = json_extract_str(slice, "description").unwrap_or_default();
        let path = json_extract_str(slice, "path").unwrap_or_default();
        let selected = slice.contains("\"default\": true") || slice.contains("\"default\":true");
        if !name.is_empty() && !path.is_empty() {
            items.push(BasePkgItem { name, version, description, path, selected });
        }
        pos = obj_end.saturating_add(1);
        if pos >= raw.len() { break; }
    }
    items
}

#[cfg(windows)]
extern "C" {
    fn _getch() -> i32;
}

fn read_tui_key() -> char {
    #[cfg(windows)]
    unsafe {
        let ch = _getch();
        if ch == 0 || ch == 224 {
            let ext = _getch();
            return match ext {
                72 => 'U', // Arrow Up
                80 => 'D', // Arrow Down
                _ => '\0',
            };
        }
        return match ch {
            13 | 10 => '\n',
            32 => ' ',
            27 | 113 | 81 => 'q',
            119 | 87 | 107 => 'U', // w / k
            115 | 83 | 106 => 'D', // s / j
            _ => '\0',
        };
    }
    #[cfg(not(windows))]
    {
        use std::io::Read;
        let _ = Command::new("sh").args(["-c", "stty raw -echo < /dev/tty"]).status();
        let mut b = [0u8; 1];
        let mut stdin = io::stdin();
        let key = if stdin.read_exact(&mut b).is_ok() {
            match b[0] {
                3 => 'q', // Ctrl+C -> restore stty sane and exit cleanly
                b'\r' | b'\n' => '\n',
                b' ' => ' ',
                b'q' | b'Q' => 'q',
                b'w' | b'W' | b'k' => 'U',
                b's' | b'S' | b'j' => 'D',
                27 => {
                    let mut seq = [0u8; 2];
                    if stdin.read_exact(&mut seq).is_ok() && seq[0] == b'[' {
                        match seq[1] {
                            b'A' => 'U',
                            b'B' => 'D',
                            _ => 'q',
                        }
                    } else {
                        'q'
                    }
                }
                _ => '\0',
            }
        } else {
            'q'
        };
        let _ = Command::new("sh").args(["-c", "stty sane < /dev/tty"]).status();
        key
    }
}

pub fn cmd_select_base_packages() -> Result<(), String> {
    let raw = curl_fetch_string(BASE_PACKAGES_JSON_URL, 6).unwrap_or_else(|_| {
        r#"{"packages":[
          {"name":"vphp/framework","version":"2.0.0","description":"Полный Laravel-style фреймворк","path":"packages/framework","default":true},
          {"name":"vphp/http-router","version":"2.0.0","description":"HTTP-роутер, Request, Response, Validator","path":"packages/http-router","default":false},
          {"name":"vphp/orm","version":"2.0.0","description":"PostgreSQL ORM ($1..$n), Pg, Paginator","path":"packages/orm","default":false},
          {"name":"vphp/auth","version":"2.0.0","description":"Auth (scrypt/Argon2id + JWT exp/sessions)","path":"packages/auth","default":false}
        ]}"#.to_string()
    });
    let mut items = parse_base_packages_json(&raw);
    if items.is_empty() {
        return Err("Не удалось загрузить список пакетов из packages.json".into());
    }

    let mut cursor: usize = 0;
    loop {
        print!("\x1b[2J\x1b[H");
        println!("VPHP Base Packages — выбор модулей (KnopMops/vphp-base-packages)");
        println!("Управление: [↑/↓] или [W/S] — выбор, [Space] — отметить, [Enter] — установить, [Q] — выход\n");
        for (i, item) in items.iter().enumerate() {
            let arrow = if i == cursor { ">" } else { " " };
            let mark = if item.selected { "x" } else { " " };
            println!(" {} [{}] {} (v{}) — {}", arrow, mark, item.name, item.version, item.description);
        }
        let _ = io::stdout().flush();

        match read_tui_key() {
            'U' => {
                if cursor == 0 { cursor = items.len() - 1; } else { cursor -= 1; }
            }
            'D' => {
                cursor = (cursor + 1) % items.len();
            }
            ' ' => {
                items[cursor].selected = !items[cursor].selected;
            }
            '\n' => break,
            'q' => {
                println!("\n[vphpc select] Отменено.");
                return Ok(());
            }
            _ => {}
        }
    }

    let chosen: Vec<&BasePkgItem> = items.iter().filter(|it| it.selected).collect();
    if chosen.is_empty() {
        println!("\n[vphpc select] Ни один пакет не выбран.");
        return Ok(());
    }

    println!("\n[vphpc select] Установка {} пакет(ов) из KnopMops/vphp-base-packages...", chosen.len());
    let tmp_dir = env::temp_dir().join("vphp_base_pkgs_tmp");
    let _ = fs::remove_dir_all(&tmp_dir);
    let clone_status = Command::new("git")
        .args(["clone", "--depth", "1", "https://github.com/KnopMops/vphp-base-packages.git"])
        .arg(&tmp_dir)
        .status()
        .map_err(|e| format!("Failed to run git clone: {}", e))?;
    if !clone_status.success() {
        return Err("Не удалось склонировать KnopMops/vphp-base-packages".into());
    }

    fn copy_dir_recursive(src: &Path, dst: &Path) {
        let _ = fs::create_dir_all(dst);
        if let Ok(entries) = fs::read_dir(src) {
            for ent in entries.flatten() {
                let p = ent.path();
                let target = dst.join(ent.file_name());
                if p.is_dir() {
                    copy_dir_recursive(&p, &target);
                } else if p.is_file() {
                    let _ = fs::copy(&p, &target);
                }
            }
        }
    }

    let dest_root = Path::new("vphp_packages");
    let _ = fs::create_dir_all(dest_root);
    for pkg in chosen {
        if pkg.path.contains("..") || pkg.path.starts_with('/') || pkg.path.starts_with('\\') || pkg.path.contains(':') {
            eprintln!("  ✗ Пропущен небезопасный путь пакета '{}': {}", pkg.name, pkg.path);
            continue;
        }
        let src = tmp_dir.join(&pkg.path);
        let dst = dest_root.join(pkg.name.replace('/', "_"));
        copy_dir_recursive(&src, &dst);
        println!("  ✓ Установлен {} -> {}", pkg.name, dst.display());
    }
    let _ = fs::remove_dir_all(&tmp_dir);
    println!("\n[vphpc select] Готово!");
    Ok(())
}
