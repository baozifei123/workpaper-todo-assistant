mod hotkey;
use serde::Serialize;
use std::fs::File;
use std::io::{BufRead, BufReader, Read};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::thread;
use std::time::Duration;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, RunEvent, State, WindowEvent};
use tauri_plugin_dialog::DialogExt;

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x08000000;

#[derive(Clone, Serialize)]
pub struct EngineInfo {
    pub host: String,
    pub port: u16,
}

struct EngineProcess(Mutex<Option<(EngineChild, EngineInfo)>>);

struct EngineChild {
    process: Child,
    #[cfg(windows)]
    _job: std::os::windows::io::OwnedHandle,
}

impl Drop for EngineChild {
    fn drop(&mut self) {
        let _ = self.process.kill();
        let _ = self.process.wait();
        // Closing the last job handle also stops any engine descendants.
    }
}

#[cfg(windows)]
fn attach_job(child: &Child) -> std::io::Result<std::os::windows::io::OwnedHandle> {
    use std::os::windows::io::{AsRawHandle, FromRawHandle, OwnedHandle};
    use windows_sys::Win32::System::JobObjects::*;
    let mut limits = JOBOBJECT_EXTENDED_LIMIT_INFORMATION::default();
    limits.BasicLimitInformation.LimitFlags =
        JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE | JOB_OBJECT_LIMIT_BREAKAWAY_OK;
    // SAFETY: the unnamed job is owned here, the child handle stays live, and
    // the buffer length matches the limit structure for this information class.
    unsafe {
        let raw = CreateJobObjectW(std::ptr::null(), std::ptr::null());
        if raw.is_null() {
            return Err(std::io::Error::last_os_error());
        }
        let job = OwnedHandle::from_raw_handle(raw);
        if SetInformationJobObject(
            raw,
            JobObjectExtendedLimitInformation,
            (&limits as *const JOBOBJECT_EXTENDED_LIMIT_INFORMATION).cast(),
            std::mem::size_of_val(&limits) as u32,
        ) == 0
            || AssignProcessToJobObject(raw, child.as_raw_handle()) == 0
        {
            return Err(std::io::Error::last_os_error());
        }
        Ok(job)
    }
}
struct QuittingFlag(AtomicBool);
struct UiReady(AtomicBool);

#[tauri::command]
async fn get_engine_info(app: AppHandle, restart: bool) -> Result<EngineInfo, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<EngineProcess>();
        let mut engine = state.0.lock().map_err(|e| e.to_string())?;
        if app.state::<QuittingFlag>().0.load(Ordering::SeqCst) {
            return Err("应用正在退出".into());
        }
        if let Some((child, info)) = engine.as_mut() {
            if !restart && matches!(child.process.try_wait(), Ok(None)) {
                return Ok(info.clone());
            }
            *engine = None;
        }
        let (child, info) = spawn_sidecar(app.path().resource_dir().ok().as_deref())?;
        *engine = Some((child, info.clone()));
        Ok(info)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
fn ui_ready(ready: State<'_, UiReady>) {
    ready.0.store(true, Ordering::SeqCst);
}

#[tauri::command]
fn hide_to_tray(window: tauri::Window) -> Result<(), String> {
    window.hide().map_err(|e| e.to_string())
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
    std::env::var("WPT_PYTHON_EXE")
        .ok()
        .filter(|v| !v.trim().is_empty())
        .unwrap_or_else(|| "python".into())
}

#[tauri::command]
fn show_window(app: AppHandle) {
    show_main_window(&app);
}

fn show_main_window(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.unminimize();
        let _ = win.show();
        let _ = win.set_focus();
    }
}

fn spawn_sidecar(resource_dir: Option<&Path>) -> Result<(EngineChild, EngineInfo), String> {
    let log_dir = std::env::var_os("WORKPAPER_TODO_DATA_DIR")
        .filter(|v| !v.is_empty())
        .map(PathBuf::from)
        .or_else(|| {
            std::env::var_os("LOCALAPPDATA").map(|d| PathBuf::from(d).join("WorkpaperTodo"))
        })
        .unwrap_or_else(|| PathBuf::from(".workpaper-todo"));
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
        c.current_dir(&root).args([
            "-X",
            "utf8",
            "-m",
            "workpaper_todo.sidecar_api",
            "--host",
            "127.0.0.1",
            "--port",
            "0",
        ]);
        c
    } else if let Some(exe) = bundled_exe {
        let mut c = Command::new(&exe);
        if let Some(parent) = exe.parent() {
            c.current_dir(parent);
        }
        c.args(["--host", "127.0.0.1", "--port", "0"]);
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
        cmd.creation_flags(CREATE_NO_WINDOW)
            .env("WPT_ENGINE_JOB", "1");
    }

    let mut child = cmd.spawn().map_err(|e| format!("启动 COM 引擎失败: {e}"))?;
    #[cfg(windows)]
    let job = attach_job(&child).map_err(|e| {
        let _ = child.kill();
        let _ = child.wait();
        format!("无法管理引擎进程：{e}")
    })?;
    let mut child = EngineChild {
        process: child,
        #[cfg(windows)]
        _job: job,
    };
    let stdout = child.process.stdout.take().ok_or("无法读取引擎输出流")?;
    let (tx, rx) = std::sync::mpsc::channel();
    thread::spawn(move || {
        let mut reader = BufReader::new(stdout);
        for line in reader.by_ref().lines().take(80).map_while(Result::ok) {
            if let Some(port) = line
                .strip_prefix("WPT_SIDECAR_READY host=127.0.0.1 port=")
                .and_then(|p| p.parse::<u16>().ok())
                .filter(|p| *p != 0)
            {
                let _ = tx.send(EngineInfo {
                    host: "127.0.0.1".into(),
                    port,
                });
                let _ = std::io::copy(&mut reader, &mut std::io::sink());
                return;
            }
        }
    });
    let resolved = rx.recv_timeout(Duration::from_secs(25)).map_err(|err| {
        let tail = std::fs::read_to_string(&log_path).unwrap_or_default();
        format!(
            "引擎启动异常 ({err})，日志见 {}\n{}",
            log_path.display(),
            tail
        )
    })?;
    Ok((child, resolved))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .setup(|app| {
            app.manage(EngineProcess(Mutex::new(None)));
            app.manage(QuittingFlag(AtomicBool::new(false)));
            app.manage(UiReady(AtomicBool::new(false)));
            hotkey::init(app.handle());

            // System tray
            let open_item =
                MenuItem::with_id(app, "open", "打开底稿未完成助手", true, None::<&str>)?;
            let cap_item = MenuItem::with_id(app, "capture", "登记当前单元格", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "彻底退出", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open_item, &cap_item, &quit_item])?;

            if let Some(icon) = app.default_window_icon().cloned() {
                TrayIconBuilder::new()
                    .icon(icon)
                    .tooltip("底稿未完成助手 · 点击打开清单")
                    .menu(&menu)
                    .on_menu_event(|handle, event| match event.id.as_ref() {
                        "open" => show_main_window(handle),
                        "capture" => {
                            let _ = handle.emit("wpt://hotkey-capture", ());
                        }
                        "quit" if handle.state::<UiReady>().0.load(Ordering::SeqCst) => {
                            let _ = handle.emit("wpt://quit", ());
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
                    .build(app)?;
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
                    if window.state::<UiReady>().0.load(Ordering::SeqCst) {
                        let _ = window.emit("wpt://close", ());
                    } else {
                        show_main_window(window.app_handle());
                    }
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            get_engine_info,
            hotkey::get_hotkey,
            hotkey::set_hotkey,
            ui_ready,
            hide_to_tray,
            show_window,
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
                    *guard = None;
                }
            }
        }
    });
}
