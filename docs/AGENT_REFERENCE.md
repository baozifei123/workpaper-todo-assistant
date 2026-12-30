# 底稿未完成助手架构与模块参考（按需查阅）

本文件收纳从根 `AGENTS.md` 下沉的启动链路、登记/定位流程、存储细节与测试分层，仅在改动对应模块时读取。

## 启动与模块分布

- `tauri-app/src-tauri/src/lib.rs` 启动引擎。开发时可由 `WPT_PYTHON_EXE` 指定 Python 运行 `workpaper_todo.sidecar_api`，发布版随附 `sidecar/wpt-sidecar.exe`。数据默认在 `%LOCALAPPDATA%\WorkpaperTodo`，可用 `WORKPAPER_TODO_DATA_DIR` 覆盖，`location.txt` 记录迁移位置。
- Rust 管托盘和热键，React 管桌面交互。Python 的 `win32util.py` 提供 Windows 辅助函数，`secure.py` 使用 Windows DPAPI 加密备份。

## 登记与定位流程

- **连接（`nativeom.py`）**：通过 `oleacc.AccessibleObjectFromWindow(EXCEL7, OBJID_NATIVEOM)` 获取前台工作表 `Window` → `Parent`（工作簿）→ `Application`，避免依赖 `Excel.Application`/`Ket.Application` 注册表而连错 WPS 实例。
- **登记（`capture.py`）**：校验前台是工作表窗口并采集 `SelectionInfo`（路径、volume/index 指纹、表名、地址、合并区域、内容快照、来源软件）；多选、空单元格、未保存工作簿、云文档链接一律拒绝登记。
- **定位（`jump.py`）**：查已开工作簿或启动软件打开 → 核对路径 key → 激活并校验 `ActiveWorkbook` → 查表并比对内容快照（不一致要求人工确认）→ 选中单元格置前；改名/移动重关联复用同一安全校验。

## 存储与测试分层

- **存储（`store.py`）**：单文件 `data.db`（`PRAGMA user_version` 管版本，升级前自动留 `.vN.bak`），表含 `items`、`item_events`、`project_meta`；搜索优先 FTS5（trigram），无结果回退 `LIKE`。
- **测试分层** `test_core.py` 测纯逻辑，`test_desktop.py` 覆盖桌面端，`test_real_apps.py` 在 `WPT_RUN_INTEGRATION=1` 时联动真实 Excel/WPS，仅关闭自建临时簿。前端保存行为见 `tauri-app/tests/saves.test.mjs`。
- **发布** 根目录打包脚本依次在 `tauri-app/` 运行 `python -X utf8 scripts/build_sidecar.py`、`pnpm run tauri:build` 和 `python -X utf8 scripts/release.py`，生成 NSIS 安装包、便携 ZIP 和校验清单。便携版必须保留同级 `sidecar/`。
