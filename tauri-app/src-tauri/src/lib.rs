use serde::Serialize;
use std::fs::File;
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::thread;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, RunEvent, State, WindowEvent};
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x08000000;

#[derive(Clone, Serialize)]
pub struct EngineInfo {
    pub host: String,
    pub port: u16,
    pub hotkey: String,
    pub error: Option<String>,
}

struct EngineProcess(Mutex<Option<Child>>);
struct QuittingFlag(AtomicBool);

#[tauri::command]
fn get_engine_info(state: State<'_, EngineInfo>) -> EngineInfo {
    state.inner().clone()
}

#[tauri::command]
fn open_dir(path: String) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        Command::new("explorer")
            .arg(&path)
            .spawn()
            .map_err(|e| format!("无法打开目录: {e}"))?;
    }
    Ok(())
}

#[tauri::command]
fn pick_save_file(
    app: AppHandle,
    default_name: String,
    filter_name: String,
    ext: String,
) -> Option<String> {
    app.dialog()
        .file()
        .set_file_name(&default_name)
        .add_filter(&filter_name, &[ext.as_str()])
        .blocking_save_file()
        .map(|p| p.to_string())
}

#[tauri::command]
fn pick_open_excel(app: AppHandle) -> Option<String> {
    app.dialog()
        .file()
        .set_title("选择底稿文件")
        .add_filter("Excel / WPS 表格", &["xlsx", "xlsm", "xls", "xlsb", "et"])
        .blocking_pick_file()
        .map(|p| p.to_string())
}

#[tauri::command]
fn pick_folder(app: AppHandle) -> Option<String> {
    app.dialog()
        .file()
        .set_title("选择新的数据目录")
        .blocking_pick_folder()
        .map(|p| p.to_string())
}

#[tauri::command]
fn quit_app(app: AppHandle) {
    if let Some(flag) = app.try_state::<QuittingFlag>() {
        flag.0.store(true, Ordering::SeqCst);
    }
    app.exit(0);
}

fn strip_unc(path: &Path) -> PathBuf {
    let s = path.to_string_lossy();
    if let Some(stripped) = s.strip_prefix(r"\\?\") {
        PathBuf::from(stripped)
    } else {
        path.to_path_buf()
    }
}

fn find_dev_root() -> Option<PathBuf> {
    let mut cur = std::env::current_dir().ok()?;
    for _ in 0..5 {
        if cur.join("workpaper_todo").join("sidecar_api.py").exists() {
            return Some(cur);
        }
        if !cur.pop() {
            break;
        }
    }
    None
}

fn resolve_python() -> String {
    if let Ok(env_py) = std::env::var("WPT_PYTHON_EXE") {
        if !env_py.trim().is_empty() && Path::new(&env_py).exists() {
            return env_py;
        }
    }
    let anaconda = r"C:\ProgramData\anaconda3\python.exe";
    if Path::new(anaconda).exists() {
        return anaconda.to_string();
    }
    "python".to_string()
}

fn kill_child_tree(child: &mut Child) {
    #[cfg(target_os = "windows")]
    {
        let pid = child.id().to_string();
        let mut tk = Command::new("taskkill");
        tk.args(["/F", "/T", "/PID", &pid])
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .creation_flags(CREATE_NO_WINDOW);
        let _ = tk.status();
    }
    let _ = child.kill();
    let _ = child.wait();
}

fn show_main_window(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.unminimize();
        let _ = win.show();
        let _ = win.set_focus();
    }
}

fn spawn_sidecar(resource_dir: Option<&Path>) -> Result<(Child, EngineInfo), String> {
    let log_dir = std::env::var("LOCALAPPDATA")
        .map(|d| PathBuf::from(d).join("WorkpaperTodo"))
        .unwrap_or_else(|_| PathBuf::from(".workpaper-todo"));
    let _ = std::fs::create_dir_all(&log_dir);
    let log_path = log_dir.join("tauri-sidecar.log");

    let res_exe = resource_dir
        .map(strip_unc)
        .map(|r| r.join("sidecar").join("wpt-sidecar.exe"))
        .filter(|p| p.exists());
    let exe_sibling = std::env::current_exe()
        .ok()
        .and_then(|p| p.parent().map(strip_unc))
        .map(|d| d.join("sidecar").join("wpt-sidecar.exe"))
        .filter(|p| p.exists());
    let bundled_exe = res_exe.or(exe_sibling);

    let prefer_dev = cfg!(debug_assertions);
    let dev_root = if prefer_dev { find_dev_root() } else { None };

    let mut cmd = if let Some(root) = dev_root {
        let mut c = Command::new(resolve_python());
        c.current_dir(&root)
            .args(["-X", "utf8", "-m", "workpaper_todo.sidecar_api", "--host", "127.0.0.1", "--port", "0"]);
        c
    } else if let Some(exe) = bundled_exe {
        let mut c = Command::new(&exe);
        if let Some(parent) = exe.parent() {
            c.current_dir(parent);
        }
        c.args(["--host", "127.0.0.1", "--port", "0"]);
        c
    } else if let Some(root) = find_dev_root() {
        let mut c = Command::new(resolve_python());
        c.current_dir(&root)
            .args(["-X", "utf8", "-m", "workpaper_todo.sidecar_api", "--host", "127.0.0.1", "--port", "0"]);
        c
    } else {
        return Err("未找到内置 COM 引擎 sidecar/wpt-sidecar.exe".into());
    };

    let stderr_stdio = File::create(&log_path)
        .map(Stdio::from)
        .unwrap_or_else(|_| Stdio::null());
    cmd.stdout(Stdio::piped()).stderr(stderr_stdio);
    #[cfg(target_os = "windows")]
    {
        cmd.creation_flags(CREATE_NO_WINDOW);
    }

    let mut child = cmd.spawn().map_err(|e| format!("启动 COM 引擎失败: {e}"))?;
    let stdout = child
        .stdout
        .take()
        .ok_or_else(|| "无法读取引擎输出流".to_string())?;
    let mut reader = BufReader::new(stdout);
    let mut line = String::new();
    let mut info: Option<EngineInfo> = None;

    for _ in 0..80 {
        line.clear();
        let n = reader.read_line(&mut line).map_err(|e| e.to_string())?;
        if n == 0 {
            break;
        }
        if let Some(rest) = line.trim().strip_prefix("WPT_SIDECAR_READY ") {
            let mut host = "127.0.0.1".to_string();
            let mut port: u16 = 0;
            for part in rest.split_whitespace() {
                if let Some(v) = part.strip_prefix("host=") {
                    host = v.to_string();
                } else if let Some(v) = part.strip_prefix("port=") {
                    port = v.parse().unwrap_or(0);
                }
            }
            info = Some(EngineInfo {
                host,
                port,
                hotkey: "Ctrl+Alt+D".to_string(),
                error: None,
            });
            break;
        }
    }

    let resolved = match info {
        Some(v) => v,
        None => {
            kill_child_tree(&mut child);
            let tail = std::fs::read_to_string(&log_path).unwrap_or_default();
            return Err(format!("引擎启动异常（日志见 {}）：\n{}", log_path.display(), tail));
        }
    };

    thread::spawn(move || {
        let mut sink = String::new();
        while reader.read_line(&mut sink).unwrap_or(0) > 0 {
            sink.clear();
        }
    });

    Ok((child, resolved))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .setup(|app| {
            let resource_dir = app.path().resource_dir().ok();
            let (child_opt, info) = match spawn_sidecar(resource_dir.as_deref()) {
                Ok((c, i)) => (Some(c), i),
                Err(err) => (
                    None,
                    EngineInfo {
                        host: "127.0.0.1".into(),
                        port: 0,
                        hotkey: "Ctrl+Alt+D".into(),
                        error: Some(err),
                    },
                ),
            };

            app.manage(EngineProcess(Mutex::new(child_opt)));
            app.manage(QuittingFlag(AtomicBool::new(false)));
            app.manage(info);

            // Global shortcut: Ctrl+Alt+D -> capture active Excel/WPS cell
            let sc = Shortcut::new(Some(Modifiers::CONTROL | Modifiers::ALT), Code::KeyD);
            let _ = app.global_shortcut().on_shortcut(sc, |handle, _, event| {
                if event.state() == ShortcutState::Pressed {
                    let _ = handle.emit("wpt://hotkey-capture", ());
                }
            });

            // System tray
            let open_item = MenuItem::with_id(app, "open", "打开底稿未完成助手", true, None::<&str>)?;
            let cap_item = MenuItem::with_id(app, "capture", "登记当前单元格 (Ctrl+Alt+D)", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "彻底退出", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open_item, &cap_item, &quit_item])?;

            if let Some(icon) = app.default_window_icon().cloned() {
                let _ = TrayIconBuilder::new()
                    .icon(icon)
                    .tooltip("底稿未完成助手（热键 Ctrl+Alt+D 监听中）")
                    .menu(&menu)
                    .on_menu_event(|handle, event| match event.id.as_ref() {
                        "open" => show_main_window(handle),
                        "capture" => {
                            let _ = handle.emit("wpt://hotkey-capture", ());
                        }
                        "quit" => quit_app(handle.clone()),
                        _ => {}
                    })
                    .on_tray_icon_event(|tray, event| {
                        if let TrayIconEvent::Click {
                            button: MouseButton::Left,
                            button_state: MouseButtonState::Up,
                            ..
                        } = event
                        {
                            show_main_window(tray.app_handle());
                        }
                    })
                    .build(app);
            }

            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                let quitting = window
                    .app_handle()
                    .try_state::<QuittingFlag>()
                    .map(|f| f.0.load(Ordering::SeqCst))
                    .unwrap_or(false);
                if !quitting {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            get_engine_info,
            open_dir,
            pick_save_file,
            pick_open_excel,
            pick_folder,
            quit_app
        ])
        .build(tauri::generate_context!())
        .expect("error while building WorkpaperTodo");

    app.run(|app_handle, event| {
        if matches!(event, RunEvent::Exit) {
            if let Some(proc_state) = app_handle.try_state::<EngineProcess>() {
                if let Ok(mut guard) = proc_state.0.lock() {
                    if let Some(mut child) = guard.take() {
                        kill_child_tree(&mut child);
                    }
                }
            }
        }
    });
}
