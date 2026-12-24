# 底稿未完成助手 0.4.1

审计底稿“未完成事项”的本地登记与定位工具（Tauri v2 + React 前端 + Python STA COM Sidecar）。用户在 Excel / WPS 表格中选中审计程序单元格，
按一次热键登记；以后在清单里点击“定位底稿”，自动回到对应文件、工作表和单元格。

- 纯本地、单机单人使用
- 只读取工作簿，不写入、不保存、不关闭底稿
- 同时支持 Microsoft Excel 和 WPS 表格
- 关闭主窗口后默认留在系统托盘，热键继续有效

## 安装与使用

- Windows 10 / 11 x64，需 WebView2 运行时。双击 `release\底稿未完成助手_0.4.1_x64-setup.exe` 按当前用户安装，无需管理员权限。缺少 WebView2 时安装程序可能需要联网。
- 便携版请完整解压 ZIP，保留与主程序同级的 sidecar 文件夹。两个版本均内置 Python，无需另装解释器。便携版与安装版默认共用同一份本机数据。
- 在「工具与数据」生成练习底稿，打开生成的工作簿，选中 B5，按 Ctrl+Alt+D 登记。若组合键不可用，可在「工具与数据 → 全局登记热键」更换。登记后 5 秒内可撤销。
- 清单支持项目、状态、等待资料和负责人筛选，支持批量更改状态、导出 CSV、Excel 和 HTML。点击事项可以定位回原底稿，文件移动后请先核对新旧路径及文件指纹，再确认关联。
- 编辑详情后，停止输入 0.7 秒或移开焦点即可保存。看到「保存失败」时可重试，切换事项后草稿仍在当前窗口中。彻底退出前请确认已保存。
- 首次关闭窗口会解释托盘操作。左键点击托盘图标可重新打开，右键选择「彻底退出」停止引擎并释放热键。
- 引擎启动异常时按提示排查后点击「重新启动引擎」。技术详情可能含本机路径，转发前请检查。

数据默认保存在 %LOCALAPPDATA%\WorkpaperTodo，独立于安装目录。数据库为本地明文 SQLite。「工具与数据」提供普通备份、Windows DPAPI 加密备份和目录迁移。加密备份限同一 Windows 用户在同一台电脑恢复。迁移后请立即彻底退出并重启。

## 源码开发与打包

准备 Windows x64、Python 3.13、Node.js 24、pnpm 10、Rust MSVC、Visual Studio C++ 生成工具和 Windows SDK。在项目根目录执行以下命令。

```bat
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
```

- 双击「启动桌面端_Tauri.bat」进入开发模式，双击「打包桌面端_Tauri.bat」构建安装包、便携 ZIP 和 SHA256SUMS.txt，输出到 release 目录。
- 脚本优先使用 WPT_PYTHON_EXE 指定的解释器，其次是项目 .venv，最后使用 PATH 上的 python。默认使用项目内的 Cargo 构建目录，也可通过 CARGO_TARGET_DIR 指定。

## 测试

```bat
.venv\Scripts\python.exe -m pytest tests -q
node --test tauri-app/tests/saves.test.mjs
cd tauri-app
pnpm build
cargo check --locked --manifest-path src-tauri/Cargo.toml
cargo test --release --lib --manifest-path src-tauri/Cargo.toml
```

在根目录设置 WPT_RUN_INTEGRATION=1 后运行 Python 测试，可额外测试真实 Excel/WPS。用例会激活临时工作簿窗口。设置 WPT_TEST_SIDECAR 为已解压的 wpt-sidecar.exe 绝对路径，可直接验证发布引擎。详见 [发版验收](docs/桌面版验收.md)。

## 目录结构

```text
tauri-app/          Tauri v2 + React/Tailwind 桌面前端、全局热键与系统托盘
workpaper_todo/
  sidecar_api.py    本地 FastAPI Sidecar 与独立 STA COM 工作线程
  capture.py        从当前表格窗口读取选区，生成待登记信息
  jump.py           从清单定位回底稿（打开/切换/核对/选中）
  nativeom.py       通过 EXCEL7 窗口的 NativeOM 访问 Excel/WPS 对象模型
  store.py          SQLite 存储、迁移、FTS5、历史、归档、导出、备份
  secure.py         Windows DPAPI 加密备份
  practice.py       合成练习底稿生成器
  config.py         本地配置、数据目录指针
  models.py         状态常量与数据类
  win32util.py      窗口、进程、文件指纹、全局热键（纯 ctypes）
tests/
  test_core.py      核心纯逻辑单元测试
  test_real_apps.py 真实 Excel/WPS 联动测试（默认跳过）
tools/              COM 探测与签名辅助脚本（不属于运行时）
docs/               使用说明、发布说明与兼容性记录
```

## 实现要点

- **如何连接到正在编辑的窗口**：Excel 和 WPS 的工作表视图窗口类名都是 `EXCEL7`。
  通过 `oleacc.AccessibleObjectFromWindow(EXCEL7, OBJID_NATIVEOM)` 取得该窗口的
  `Window` 对象，再取 `Window.Parent`（工作簿）和 `Workbook.Application`。
  这样不依赖 `Excel.Application` / `Ket.Application` 的 COM 注册，也不会因为
  WPS 的 COM 单实例/多标签问题而连到错误的实例。
- **多窗口/多标签**：登记时使用前台窗口自己的 `Window.Selection` 和
  `Window.Parent.ActiveSheet`；定位时先激活目标工作簿，再从工作簿取工作表和选区，
  避免 WPS 多标签下“工作表对象属于另一个标签”的问题。
- **不写底稿**：所有操作只调用 `Activate` / `Select` / 读取属性，从不调用
  `Save` / `Close` / `Quit`，也不写单元格、批注或标记。
- **线程与 COM**：UI 主线程不碰 COM；所有 NativeOM 调用在单独的工作线程中执行，
  该线程启动时显式 `CoInitialize()`。
- **失败不猜**：多选、空单元格、未保存工作簿、加载项、云文档链接都会拒绝登记并提示；
  内容变化、文件缺失、工作表缺失都会要求人工确认。
- **本地优先**：数据库、日志、备份和加密密钥都在本机；程序没有上传路径，也不依赖云服务。

## 已知限制

详见 `docs/使用说明.md` 第 8 节和 `docs/兼容性验证记录.md`。主要包括：仅验证 64 位 Windows 11、
仅单单元格/合并单元格、不支持云文档链接、不自动跟随被移动到其他单元格的程序、单机单人、
代码签名未完成、Windows 10/32 位、真实混合 DPI 缩放仍需按事务所环境补测；当前主显示器
150% 缩放和多显示器窗口/对话框已用本机 3 屏环境验证。
