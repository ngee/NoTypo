pub mod claude;

use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, WindowEvent,
};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

// The API key lives in the OS keychain (macOS Keychain / Windows Credential Manager).
const SERVICE: &str = "NoTypo";
const ACCOUNT: &str = "notypo";

fn entry() -> Result<keyring::Entry, String> {
    keyring::Entry::new(SERVICE, ACCOUNT).map_err(|e| e.to_string())
}

/// Looks for the key in the ANTHROPIC_API_KEY environment variable first, then in the OS keychain.
/// The key stays in Rust: the web view only ever learns whether one exists.
fn load_key() -> Result<Option<String>, String> {
    if let Ok(k) = std::env::var("ANTHROPIC_API_KEY") {
        if !k.trim().is_empty() {
            return Ok(Some(k.trim().to_string()));
        }
    }
    match entry()?.get_password() {
        Ok(k) if !k.trim().is_empty() => Ok(Some(k.trim().to_string())),
        Ok(_) | Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

fn key() -> Result<String, String> {
    load_key()?.ok_or_else(|| "No API key found.".to_string())
}

#[tauri::command]
fn has_api_key() -> Result<bool, String> {
    Ok(load_key()?.is_some())
}

#[tauri::command]
async fn check(model: String, text: String, lang: String) -> Result<claude::CheckResult, String> {
    claude::check(&key()?, &model, &text, &lang, None).await
}

#[tauri::command]
async fn translate(model: String, text: String, target: String, formal: bool, lang: String) -> Result<claude::TranslateResult, String> {
    claude::translate(&key()?, &model, &text, &target, formal, &lang).await
}

#[tauri::command]
async fn improve(model: String, text: String, lang: String) -> Result<claude::ImproveResult, String> {
    claude::improve(&key()?, &model, &text, &lang).await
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
        .invoke_handler(tauri::generate_handler![has_api_key, check, translate, improve])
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
