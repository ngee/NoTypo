pub mod claude;

use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, WindowEvent,
};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

// API keys live in the OS keychain (macOS Keychain / Windows Credential Manager), one entry per service.
const ACCOUNT: &str = "notypo";
const CLAUDE: &str = "NoTypo";
const GROQ: &str = "NoTypo-Groq";
/// Holds address, model and key together, so a stored key can only go to the address it was entered for.
const CUSTOM: &str = "NoTypo-Custom";

#[derive(serde::Serialize, serde::Deserialize)]
struct Custom {
    url: String,
    model: String,
    key: String,
}

fn entry(service: &str) -> Result<keyring::Entry, String> {
    keyring::Entry::new(service, ACCOUNT).map_err(|e| e.to_string())
}

fn stored(service: &str) -> Result<Option<String>, String> {
    match entry(service)?.get_password() {
        Ok(k) if !k.trim().is_empty() => Ok(Some(k.trim().to_string())),
        Ok(_) | Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

/// Looks in the environment variable first, then in the OS keychain.
fn load_key(env: &str, service: &str) -> Result<Option<String>, String> {
    match std::env::var(env) {
        Ok(k) if !k.trim().is_empty() => Ok(Some(k.trim().to_string())),
        _ => stored(service),
    }
}

fn load_custom() -> Result<Option<Custom>, String> {
    Ok(stored(CUSTOM)?.and_then(|s| serde_json::from_str(&s).ok()))
}

fn backend(provider: &str, model: String) -> Result<claude::Backend, String> {
    let missing = || "No API key found. Open Settings to add one.".to_string();
    match provider {
        "claude" => Ok(claude::Backend::Claude { key: load_key("ANTHROPIC_API_KEY", CLAUDE)?.ok_or_else(missing)?, model }),
        "groq" => Ok(claude::Backend::OpenAi {
            key: load_key("GROQ_API_KEY", GROQ)?.ok_or_else(missing)?,
            url: claude::GROQ_URL.into(),
            model: claude::GROQ_MODEL.into(),
            groq: true,
        }),
        "custom" => {
            let c = load_custom()?.ok_or_else(missing)?;
            Ok(claude::Backend::OpenAi { key: c.key, url: c.url, model: c.model, groq: false })
        }
        _ => Err("Unknown AI service.".into()),
    }
}

#[derive(serde::Serialize)]
struct Services {
    claude: bool,
    groq: bool,
    /// Address and model only: the key itself is never returned to the web view.
    custom: Option<(String, String)>,
    /// Services whose keychain entry could not be read, for example because access was denied.
    blocked: Vec<&'static str>,
}

/// One unreadable entry must not hide the services that do work.
fn probe<T>(name: &'static str, read: Result<Option<T>, String>, blocked: &mut Vec<&'static str>) -> Option<T> {
    read.unwrap_or_else(|_| {
        blocked.push(name);
        None
    })
}

#[tauri::command]
fn services() -> Services {
    let mut blocked = Vec::new();
    let claude = probe("claude", load_key("ANTHROPIC_API_KEY", CLAUDE), &mut blocked).is_some();
    let groq = probe("groq", load_key("GROQ_API_KEY", GROQ), &mut blocked).is_some();
    let custom = probe("custom", load_custom(), &mut blocked).map(|c| (c.url, c.model));
    Services { claude, groq, custom, blocked }
}

/// Encrypted addresses only, except for a server on this computer.
fn safe_url(url: &str) -> bool {
    reqwest::Url::parse(url).is_ok_and(|u| match u.scheme() {
        "https" => u.host_str().is_some(),
        "http" => matches!(u.host_str(), Some("localhost" | "127.0.0.1" | "[::1]")),
        _ => false,
    })
}

#[tauri::command]
fn save_key(provider: String, key: String, url: String, model: String) -> Result<(), String> {
    let key = key.trim();
    let (service, secret) = match provider.as_str() {
        "claude" if key.starts_with("sk-ant-") => (CLAUDE, key.to_string()),
        "claude" => return Err("That is not a Claude key: it should start with sk-ant-".into()),
        "groq" if key.starts_with("gsk_") => (GROQ, key.to_string()),
        "groq" => return Err("That is not a Groq key: it should start with gsk_".into()),
        "custom" => {
            let (url, model) = (url.trim(), model.trim());
            if !safe_url(url) {
                return Err("The address must start with https:// (http:// only for localhost).".into());
            }
            if model.is_empty() {
                return Err("Enter a model name.".into());
            }
            let c = Custom { url: url.into(), model: model.into(), key: key.into() };
            (CUSTOM, serde_json::to_string(&c).map_err(|e| e.to_string())?)
        }
        _ => return Err("Unknown AI service.".into()),
    };
    entry(service)?.set_password(&secret).map_err(|e| e.to_string())
}

#[tauri::command]
async fn check(provider: String, model: String, text: String, lang: String) -> Result<claude::CheckResult, String> {
    claude::check(&backend(&provider, model)?, &text, &lang, None).await
}

#[tauri::command]
async fn translate(provider: String, model: String, text: String, target: String, formal: bool, lang: String) -> Result<claude::TranslateResult, String> {
    claude::translate(&backend(&provider, model)?, &text, &target, formal, &lang).await
}

#[tauri::command]
async fn improve(provider: String, model: String, text: String, lang: String) -> Result<claude::ImproveResult, String> {
    claude::improve(&backend(&provider, model)?, &text, &lang).await
}

#[cfg(test)]
mod tests {
    use super::{probe, safe_url};

    #[test]
    fn a_denied_entry_is_reported_and_the_others_still_load() {
        let mut blocked = Vec::new();
        assert_eq!(probe::<u8>("claude", Err("denied".into()), &mut blocked), None);
        assert_eq!(probe("groq", Ok(Some(1)), &mut blocked), Some(1));
        assert_eq!(probe::<u8>("custom", Ok(None), &mut blocked), None);
        assert_eq!(blocked, ["claude"]);
    }

    #[test]
    fn only_encrypted_or_local_addresses() {
        assert!(safe_url("https://api.example.com/v1"));
        assert!(safe_url("http://localhost:11434/v1"));
        assert!(!safe_url("http://api.example.com/v1"));
        assert!(!safe_url("http://localhost.example.com/v1"));
        assert!(!safe_url("api.example.com"));
    }
}

fn show_main(app: &AppHandle, from_hotkey: bool) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
        if from_hotkey {
            // The UI reads the clipboard and pre-fills the text box.
            let _ = app.emit("hotkey", ());
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Cmd+Shift+T on macOS, Ctrl+Shift+T on Windows.
    let modifier = if cfg!(target_os = "macos") { Modifiers::SUPER } else { Modifiers::CONTROL };
    let hotkey = Shortcut::new(Some(modifier | Modifiers::SHIFT), Code::KeyT);

    let builder = tauri::Builder::default();
    // Starting NoTypo again while it sits in the tray shows the running window instead of
    // opening a second copy. Must be the first plugin.
    #[cfg(windows)]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| show_main(app, false)));

    builder
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, _shortcut, event| {
                    if event.state() == ShortcutState::Pressed {
                        show_main(app, true);
                    }
                })
                .build(),
        )
        .invoke_handler(tauri::generate_handler![services, save_key, check, translate, improve])
        .on_window_event(|window, event| {
            // Closing the window keeps the app running in the menu bar / tray.
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
            }
        })
        .setup(move |app| {
            // If another app already owns the shortcut, carry on without it.
            if let Err(e) = app.global_shortcut().register(hotkey) {
                eprintln!("Could not register global shortcut: {e}");
            }

            let show = MenuItem::with_id(app, "show", "Show NoTypo", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit NoTypo", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show, &quit])?;
            let tray = TrayIconBuilder::new();
            // macOS: monochrome, adapts to a light or dark menu bar.
            #[cfg(target_os = "macos")]
            let tray = tray.icon_templated(tauri::include_image!("icons/tray.png"));
            // Windows does not recolor icons, and a black one vanishes on a dark taskbar.
            #[cfg(not(target_os = "macos"))]
            let tray = tray.icon(tauri::include_image!("icons/32x32.png"));
            tray
                .tooltip("NoTypo")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => show_main(app, false),
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        show_main(tray.app_handle(), false);
                    }
                })
                .build(app)?;
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building NoTypo")
        .run(|app, event| {
            // Clicking the Dock / Applications icon while the window is hidden brings it back.
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Reopen { .. } = event {
                show_main(app, false);
            }
            #[cfg(not(target_os = "macos"))]
            let _ = (app, event);
        });
}
