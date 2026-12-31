use serde::Serialize;
use std::net::{TcpStream, ToSocketAddrs};
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;
use tauri::{
    menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Manager, Url, UserAttentionType, WebviewWindow, WindowEvent,
};
use tauri_plugin_autostart::{MacosLauncher, ManagerExt as AutostartExt};
use tauri_plugin_deep_link::DeepLinkExt;
use tauri_plugin_notification::NotificationExt;
use tauri_plugin_opener::OpenerExt;

const EMBEDDED_SERVER_URL: &str = env!("EMBEDDED_VONDIC_DESKTOP_URL");
static SHOULD_QUIT: AtomicBool = AtomicBool::new(false);

fn extract_vondic_deep_link(raw: &str) -> Option<String> {
    let trimmed = raw.trim().trim_matches('"');
    if trimmed.to_ascii_lowercase().starts_with("vondic://") {
        return Some(trimmed.to_string());
    }
    None
}

fn build_deep_link_navigation_url(deep_link: &str) -> Option<Url> {
    let base = target_server_url();
    let mut url = Url::parse(&base).ok()?;
    let route = deep_link
        .strip_prefix("vondic://")
        .or_else(|| deep_link.strip_prefix("VONDIC://"))
        .unwrap_or(deep_link)
        .trim_start_matches('/');
    url.query_pairs_mut().append_pair("deeplink", route);
    Some(url)
}

fn handle_deep_link(app: &AppHandle, raw_url: &str) {
    if let Some(dl) = extract_vondic_deep_link(raw_url) {
        if let Some(target) = build_deep_link_navigation_url(&dl) {
            if let Some(win) = app.get_webview_window("main") {
                let _ = win.navigate(target);
            }
        }
        show_and_focus_main(app);
    }
}

fn read_external_dotenv_next_to_exe(key: &str) -> Option<String> {
    let exe = std::env::current_exe().ok()?;
    let path = exe.parent()?.join(".env");
    let content = std::fs::read_to_string(&path).ok()?;
    let clean = content.strip_prefix('\u{feff}').unwrap_or(&content);
    for raw_line in clean.lines() {
        let line = raw_line.trim();
        if line.is_empty() || line.starts_with('#') {
            continue;
        }
        if let Some((k, v)) = line.split_once('=') {
            if k.trim() == key {
                let val = v.trim().trim_matches('"').trim_matches('\'').trim();
                if !val.is_empty() {
                    return Some(val.to_string());
                }
            }
        }
    }
    None
}

fn target_server_url() -> String {
    if std::env::args().any(|a| a == "--local") {
        return "http://127.0.0.1:8080/web".to_string();
    }
    if let Ok(custom) = std::env::var("VONDIC_DESKTOP_URL") {
        let trimmed = custom.trim().to_string();
        if !trimmed.is_empty() {
            return trimmed;
        }
    }
    if let Some(override_url) = read_external_dotenv_next_to_exe("VONDIC_DESKTOP_URL") {
        return override_url;
    }
    EMBEDDED_SERVER_URL.to_string()
}

fn is_allowed_internal_host(host: &str) -> bool {
    let h = host.to_ascii_lowercase();
    if let Ok(target) = Url::parse(&target_server_url()) {
        if let Some(th) = target.host_str() {
            if h == th.to_ascii_lowercase() {
                return true;
            }
        }
    }
    h == "vondic.ru"
        || h == "www.vondic.ru"
        || h == "lk.vondic.ru"
        || h == "tauri.localhost"
        || h == "localhost"
        || h == "127.0.0.1"
        || h.ends_with(".vondic.ru")
}

fn show_and_focus_main(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.unminimize();
        let _ = win.show();
        let _ = win.set_focus();
    }
}

#[derive(Serialize)]
struct ConnectResult {
    ok: bool,
    url: String,
    error: Option<String>,
}

#[tauri::command]
async fn connect_to_server(window: WebviewWindow) -> ConnectResult {
    let raw_url = target_server_url();
    let parsed = match Url::parse(&raw_url) {
        Ok(u) => u,
        Err(e) => {
            return ConnectResult {
                ok: false,
                url: raw_url,
                error: Some(format!("Некорректный адрес сервера: {e}")),
            };
        }
    };

    let host = parsed.host_str().unwrap_or("vondic.ru").to_string();
    let port = parsed.port_or_known_default().unwrap_or(443);
    let addr_str = format!("{host}:{port}");

    let reachable = tauri::async_runtime::spawn_blocking(move || {
        let Ok(addrs) = addr_str.to_socket_addrs() else {
            return false;
        };
        for addr in addrs {
            if TcpStream::connect_timeout(&addr, Duration::from_secs(4)).is_ok() {
                return true;
            }
        }
        false
    })
    .await
    .unwrap_or(false);

    if !reachable {
        return ConnectResult {
            ok: false,
            url: raw_url,
            error: Some("Сервер недоступен. Повторная попытка через 5 сек…".to_string()),
        };
    }

    if let Err(e) = window.navigate(parsed) {
        return ConnectResult {
            ok: false,
            url: raw_url,
            error: Some(format!("Ошибка перехода: {e}")),
        };
    }

    ConnectResult {
        ok: true,
        url: raw_url,
        error: None,
    }
}

#[tauri::command]
fn desktop_notify(app: AppHandle, title: String, body: String, urgent: bool) {
    let _ = app
        .notification()
        .builder()
        .title(&title)
        .body(&body)
        .show();

    if urgent {
        if let Some(win) = app.get_webview_window("main") {
            let _ = win.request_user_attention(Some(UserAttentionType::Critical));
        }
    }
}

#[tauri::command]
fn desktop_clear_attention(app: AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.request_user_attention(None);
    }
}

#[tauri::command]
fn desktop_focus_window(app: AppHandle) {
    show_and_focus_main(&app);
}

#[tauri::command]
fn desktop_set_badge_title(app: AppHandle, unread: u32) {
    if let Some(win) = app.get_webview_window("main") {
        let title = if unread > 0 {
            format!("({unread}) Vondic")
        } else {
            "Vondic".to_string()
        };
        let _ = win.set_title(&title);
    }
}

fn setup_tray(app: &AppHandle) -> tauri::Result<()> {
    let autostart_enabled = app.autolaunch().is_enabled().unwrap_or(false);

    let open_item = MenuItem::with_id(app, "open", "Открыть Vondic", true, None::<&str>)?;
    let reload_item = MenuItem::with_id(app, "reload", "Перезагрузить", true, None::<&str>)?;
    let autostart_item = CheckMenuItem::with_id(
        app,
        "autostart",
        "Автозапуск с системой",
        true,
        autostart_enabled,
        None::<&str>,
    )?;
    let sep = PredefinedMenuItem::separator(app)?;
    let quit_item = MenuItem::with_id(app, "quit", "Выйти из Vondic", true, None::<&str>)?;

    let menu = Menu::with_items(
        app,
        &[&open_item, &reload_item, &autostart_item, &sep, &quit_item],
    )?;

    let autostart_clone = autostart_item.clone();
    let mut builder = TrayIconBuilder::with_id("vondic-tray")
        .tooltip("Vondic")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_and_focus_main(tray.app_handle());
            }
        })
        .on_menu_event(move |app, event| match event.id().as_ref() {
            "open" => show_and_focus_main(app),
            "reload" => {
                if let Some(win) = app.get_webview_window("main") {
                    if let Ok(url) = Url::parse(&target_server_url()) {
                        let _ = win.navigate(url);
                    }
                }
            }
            "autostart" => {
                let manager = app.autolaunch();
                let currently = manager.is_enabled().unwrap_or(false);
                let result = if currently {
                    manager.disable()
                } else {
                    manager.enable()
                };
                if result.is_ok() {
                    let _ = autostart_clone.set_checked(!currently);
                }
            }
            "quit" => {
                SHOULD_QUIT.store(true, Ordering::SeqCst);
                app.exit(0);
            }
            _ => {}
        });

    if let Some(icon) = app.default_window_icon().cloned() {
        builder = builder.icon(icon);
    }

    builder.build(app)?;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
            // On Windows/Linux, clicking a vondic:// deep link launches a second instance with the URL in args
            for arg in args {
                if extract_vondic_deep_link(&arg).is_some() {
                    handle_deep_link(app, &arg);
                    return;
                }
            }
            show_and_focus_main(app);
        }))
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            Some(vec![]),
        ))
        .invoke_handler(tauri::generate_handler![
            connect_to_server,
            desktop_notify,
            desktop_clear_attention,
            desktop_focus_window,
            desktop_set_badge_title
        ])
        .setup(|app| {
            setup_tray(app.handle())?;

            // Register deep-link listener for runtime & macOS open-url events
            let dl_handle = app.handle().clone();
            app.deep_link().on_open_url(move |event| {
                for url in event.urls() {
                    handle_deep_link(&dl_handle, url.as_str());
                }
            });

            // Handle cold-start deep link passed via CLI args
            for arg in std::env::args().skip(1) {
                if extract_vondic_deep_link(&arg).is_some() {
                    handle_deep_link(app.handle(), &arg);
                    break;
                }
            }

            // Keep external links opening in the user's real browser instead of hijacking the Vondic window
            let app_handle = app.handle().clone();
            if let Some(main_win) = app.get_webview_window("main") {
                let _ = main_win.on_window_event(move |event| {
                    if let WindowEvent::CloseRequested { api, .. } = event {
                        if !SHOULD_QUIT.load(Ordering::SeqCst) {
                            api.prevent_close();
                            if let Some(w) = app_handle.get_webview_window("main") {
                                let _ = w.hide();
                            }
                        }
                    }
                });
            }
            Ok(())
        })
        .on_page_load(|window, payload| {
            if let Some(host) = payload.url().host_str() {
                if !is_allowed_internal_host(host) {
                    let ext = payload.url().to_string();
                    let _ = window.app_handle().opener().open_url(ext, None::<&str>);
                    if let Ok(home) = Url::parse(&target_server_url()) {
                        let _ = window.navigate(home);
                    }
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("Ошибка запуска Vondic Desktop");
}
