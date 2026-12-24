use serde::Serialize;
use std::{fs, path::PathBuf, sync::Mutex};
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

const DEFAULT: &str = "Ctrl+Alt+D";

#[derive(Clone, Serialize)]
pub struct Hotkey {
    keys: String,
    registered: bool,
    error: Option<String>,
}

fn parse(keys: &str) -> Result<Shortcut, String> {
    let Some((modifiers, key)) = keys.rsplit_once('+') else {
        return Err("请同时选择组合键和字母或数字。".into());
    };
    if !matches!(
        modifiers,
        "Ctrl+Alt" | "Ctrl+Shift" | "Alt+Shift" | "Ctrl+Alt+Shift"
    ) || key.len() != 1
        || !key.as_bytes()[0].is_ascii_alphanumeric()
    {
        return Err("请使用两种以上修饰键，搭配一个英文字母或数字。".into());
    }
    keys.parse().map_err(|_| "系统无法识别这个组合键。".into())
}

fn path(app: &AppHandle) -> Result<PathBuf, String> {
    if let Some(dir) = std::env::var_os("WORKPAPER_TODO_DATA_DIR").filter(|v| !v.is_empty()) {
        return Ok(PathBuf::from(dir).join("capture.key"));
    }
    app.path()
        .app_config_dir()
        .map(|p| p.join("capture.key"))
        .map_err(|e| e.to_string())
}

fn register(app: &AppHandle, keys: &str) -> Result<Shortcut, String> {
    let shortcut = parse(keys)?;
    app.global_shortcut()
        .on_shortcut(shortcut, |handle, _, event| {
            if event.state() == ShortcutState::Pressed {
                let _ = handle.emit("wpt://hotkey-capture", ());
            }
        })
        .map_err(|_| {
            format!("{keys} 可能被其他程序占用或被系统保留。请关闭冲突程序后重试，或换一个组合键。")
        })?;
    Ok(shortcut)
}

pub fn init(app: &AppHandle) {
    let keys = path(app)
        .ok()
        .and_then(|p| fs::read_to_string(p).ok())
        .filter(|s| parse(s).is_ok())
        .unwrap_or_else(|| DEFAULT.into());
    let error = register(app, &keys).err();
    app.manage(Mutex::new(Hotkey {
        keys,
        registered: error.is_none(),
        error,
    }));
}

#[tauri::command]
pub fn get_hotkey(state: State<'_, Mutex<Hotkey>>) -> Result<Hotkey, String> {
    Ok(state.lock().map_err(|e| e.to_string())?.clone())
}

#[tauri::command]
pub fn set_hotkey(
    app: AppHandle,
    state: State<'_, Mutex<Hotkey>>,
    keys: String,
) -> Result<Hotkey, String> {
    let mut old = state.lock().map_err(|e| e.to_string())?;
    let keys = keys.trim().to_owned();
    let new = parse(&keys)?;
    let previous = old.registered.then(|| parse(&old.keys)).transpose()?;
    if previous == Some(new) {
        return Ok(old.clone());
    }
    let dest = path(&app)?;
    let temp = dest.with_extension(format!("{}.tmp", std::process::id()));
    // Reserve the candidate before touching the working binding.
    register(&app, &keys)?;
    let mut change = || -> Result<(), String> {
        fs::create_dir_all(dest.parent().unwrap())
            .and_then(|_| fs::write(&temp, &keys))
            .map_err(|e| format!("无法保存热键，请检查设置目录权限。{e}"))?;
        if let Some(sc) = previous {
            app.global_shortcut()
                .unregister(sc)
                .map_err(|e| format!("无法释放原热键。{e}"))?;
        }
        if let Err(e) = fs::rename(&temp, &dest) {
            if previous.is_some() {
                old.error = register(&app, &old.keys).err();
                old.registered = old.error.is_none();
            }
            return Err(format!("热键设置写入失败。{e}"));
        }
        Ok(())
    };
    if let Err(err) = change() {
        let _ = fs::remove_file(temp);
        app.global_shortcut()
            .unregister(new)
            .map_err(|e| format!("{err} 释放新热键失败，请重启。{e}"))?;
        return Err(err);
    }
    *old = Hotkey {
        keys,
        registered: true,
        error: None,
    };
    Ok(old.clone())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn supported_chords() {
        for keys in [DEFAULT, "Ctrl+Shift+Z", "Alt+Shift+1", "Ctrl+Alt+Shift+0"] {
            assert!(parse(keys).is_ok(), "{keys}");
        }
    }
    #[test]
    fn rejects_unsafe_or_ambiguous_chords() {
        for keys in [
            "",
            "A",
            "Ctrl+F",
            "Alt+F4",
            "Ctrl+Ctrl+D",
            "Ctrl+Alt+",
            "Ctrl+Alt+AB",
            "Ctrl+Alt+中",
        ] {
            assert!(parse(keys).is_err(), "{keys}");
        }
    }
}
