use std::path::Path;

fn read_desktop_url_from_dotenv(path: &Path) -> Option<String> {
    let content = std::fs::read_to_string(path).ok()?;
    let clean = content.strip_prefix('\u{feff}').unwrap_or(&content);
    for raw_line in clean.lines() {
        let line = raw_line.trim();
        if line.is_empty() || line.starts_with('#') {
            continue;
        }
        if let Some((k, v)) = line.split_once('=') {
            if k.trim() == "VONDIC_DESKTOP_URL" {
                let val = v.trim().trim_matches('"').trim_matches('\'').trim();
                if !val.is_empty() {
                    return Some(val.to_string());
                }
            }
        }
    }
    None
}

fn main() {
    let env_path = Path::new("../.env");
    println!("cargo:rerun-if-changed=../.env");

    let embedded_url = read_desktop_url_from_dotenv(env_path)
        .unwrap_or_else(|| "https://vondic.ru/web".to_string());
    println!("cargo:rustc-env=EMBEDDED_VONDIC_DESKTOP_URL={embedded_url}");

    tauri_build::build()
}
