# AGENTS.md

> 演进优先，仅【硬红线】不可擅自突破。

## 项目定位

**底稿未完成助手**在 Windows 本机登记审计待办，定位到原 Excel/WPS 工作表和单元格。
`tauri-app/` 是桌面端（React + TypeScript，Tauri v2/Rust 管托盘和热键）。`workpaper_todo/sidecar_api.py` 提供本机 FastAPI 服务，负责 SQLite 和 Office 自动化。

## 验证与构建

- 根目录准备 Python 3.13 虚拟环境后运行 `.venv\Scripts\python.exe -m pip install -r requirements.txt`。
- 根目录测试用 `.venv\Scripts\python.exe -m pytest tests -q` 和 `node --test tauri-app/tests/saves.test.mjs`。可设 `WORKPAPER_TODO_DATA_DIR` 隔离数据。
- 在 `tauri-app/` 运行 `pnpm install --frozen-lockfile`、`pnpm build`、`cargo check --locked --manifest-path src-tauri/Cargo.toml`。
- 根目录运行 `.\启动桌面端_Tauri.bat` 开发，运行 `.\打包桌面端_Tauri.bat` 依次构建 Python 引擎、执行 `pnpm run tauri:build`、收集安装包与便携版。

## 【硬红线】与反直觉陷阱

- **对底稿绝对只读**：操作 Excel/WPS 仅允许 `Activate`、`Select` 和读取属性，严禁调用 `Save`/`Close`/`Quit` 或向底稿写入任何单元格、批注或标记。
- **失败绝不猜测**：遇到内容变化、文件缺失、工作表缺失或路径不一致，必须停下并要求人工确认，绝不自动放行。
- **线程和宿主** Excel/WPS COM 操作只在 `ComStaWorker` 专用 STA 线程执行。用 `EXCEL7` 窗口的 `AccessibleObjectFromWindow` 和 `OBJID_NATIVEOM` 连接，避免按注册表选错实例。
- **数据迁移与备份**：修改 schema 必须递增 `SCHEMA_VERSION` 并补迁移与升级前 `.vN.bak` 备份逻辑，绝不直接破坏性改动用户现有 `data.db`。
- **打包** 新增依赖时检查 `requirements.txt` 和 `tauri-app/scripts/build_sidecar.py`，界面和文档用中文。

## 按需参考

[登记、定位与存储](docs/AGENT_REFERENCE.md) · [桌面版验收](docs/桌面版验收.md)
