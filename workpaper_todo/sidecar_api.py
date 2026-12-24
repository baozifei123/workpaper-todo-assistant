"""Local FastAPI sidecar for WorkpaperTodo (底稿未完成助手) Tauri v2 frontend.

All Excel/WPS COM calls run strictly on a dedicated STA COM worker thread,
matching the threading invariants of the native application.
"""
from __future__ import annotations

import argparse
import concurrent.futures
import ctypes
import dataclasses
import os
import queue
import shutil
import socket
import sys
import threading
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional

import uvicorn
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from workpaper_todo import __version__, capture, config as cfg_mod, jump, models, practice, secure, store as store_mod, win32util


class ComStaWorker:
    """Dedicated single-threaded STA COM worker for safe Excel/WPS automation."""

    def __init__(self) -> None:
        self._q: "queue.Queue[Optional[tuple[Callable[[], Any], concurrent.futures.Future]]]" = queue.Queue()
        self._thread = threading.Thread(target=self._loop, name="wpt-com-sta", daemon=True)
        self._thread.start()

    def _loop(self) -> None:
        co_inited = False
        if os.name == "nt":
            try:
                ctypes.windll.ole32.CoInitializeEx(None, 0x2)  # COINIT_APARTMENTTHREADED
                co_inited = True
            except Exception:
                pass
            try:
                import comtypes

                comtypes.CoInitialize()
            except Exception:
                pass
        try:
            while True:
                task = self._q.get()
                if task is None:
                    break
                fn, fut = task
                if fut.set_running_or_notify_cancel():
                    try:
                        fut.set_result(fn())
                    except BaseException as exc:
                        fut.set_exception(exc)
        finally:
            if co_inited and os.name == "nt":
                try:
                    ctypes.windll.ole32.CoUninitialize()
                except Exception:
                    pass

    def run(self, fn: Callable[[], Any], timeout: float = 45.0) -> Any:
        fut: concurrent.futures.Future = concurrent.futures.Future()
        self._q.put((fn, fut))
        return fut.result(timeout=timeout)

    def stop(self) -> None:
        self._q.put(None)


def _serialize_item(item: models.Item) -> Dict[str, Any]:
    d = dataclasses.asdict(item)
    d["location_text"] = item.location_text
    d["source_name"] = item.source_name
    d["waiting_days"] = item.waiting_days
    return d


def _serialize_event(ev: models.ItemEvent) -> Dict[str, Any]:
    d = dataclasses.asdict(ev)
    d["label"] = ev.label
    return d


class CaptureRequest(BaseModel):
    project: str = ""
    force_new: bool = False


class UpdateItemRequest(BaseModel):
    project: Optional[str] = None
    program_text: Optional[str] = None
    status: Optional[str] = None
    missing_info: Optional[str] = None
    missing_owner: Optional[str] = None
    missing_requested_at: Optional[str] = None
    missing_received_at: Optional[str] = None
    note: Optional[str] = None


class BatchRequest(BaseModel):
    ids: List[int]
    action: str  # "status" | "project" | "delete"
    value: str = ""


class JumpRequest(BaseModel):
    allow_mismatch: bool = False


class ExportRequest(BaseModel):
    format: str  # "csv" | "xlsx" | "html"
    dest_path: str


class BackupRequest(BaseModel):
    dest_path: str
    encrypt_dpapi: bool = False


class ArchiveProjectRequest(BaseModel):
    archived: bool


class RelinkRequest(BaseModel):
    file_path: str
    confirmed: bool = False


class DataDirRequest(BaseModel):
    new_dir: str


def create_app(data_dir: Optional[str] = None) -> FastAPI:
    resolved_dir = data_dir or cfg_mod.default_data_dir()
    Path(resolved_dir).mkdir(parents=True, exist_ok=True)
    db_path = str(Path(resolved_dir) / "data.db")
    cfg = cfg_mod.Config(resolved_dir)
    store_lock = threading.Lock()
    com_worker = ComStaWorker()

    def _open_store() -> store_mod.Store:
        return store_mod.Store(db_path)

    app = FastAPI(title="底稿未完成助手 Sidecar API", version=__version__)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["http://tauri.localhost", "https://tauri.localhost", "http://127.0.0.1:1422"],
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.on_event("shutdown")
    def _shutdown() -> None:
        com_worker.stop()

    @app.get("/api/health")
    def api_health() -> Dict[str, Any]:
        return {"status": "ok", "app": "workpaper-todo", "data_dir": resolved_dir}

    @app.get("/api/summary")
    def api_summary(include_archived: bool = False) -> Dict[str, Any]:
        with store_lock:
            st = _open_store()
            try:
                counts = st.counts(include_archived=include_archived)
                projects = [dataclasses.asdict(p) for p in st.project_infos()]
                db_size = os.path.getsize(db_path) if os.path.exists(db_path) else 0
                return {
                    "data_dir": resolved_dir,
                    "default_data_dir": cfg_mod.default_root(),
                    "db_path": db_path,
                    "db_size_bytes": db_size,
                    "counts": counts,
                    "projects": projects,
                    "last_project": cfg.get("last_project", ""),
                }
            finally:
                st.close()

    @app.get("/api/items")
    def api_list_items(
        status: Optional[str] = Query(default=None),
        project: Optional[str] = Query(default=None),
        keyword: Optional[str] = Query(default=None),
        aging_days: Optional[int] = Query(default=None),
        include_archived: bool = False,
        unassigned_only: bool = False,
    ) -> Dict[str, Any]:
        with store_lock:
            st = _open_store()
            try:
                items = st.list_items(
                    status_filter=models.STATUS_TODO_FILTER if status == "未完成合计" else status,
                    project=project,
                    keyword=keyword,
                    aging_days=aging_days,
                    include_archived=include_archived,
                    unassigned_only=unassigned_only,
                )
                return {
                    "items": [_serialize_item(i) for i in items],
                    "counts": st.counts(include_archived=include_archived),
                    "projects": [dataclasses.asdict(p) for p in st.project_infos()],
                }
            finally:
                st.close()

    @app.post("/api/capture")
    def api_capture(payload: CaptureRequest) -> Dict[str, Any]:
        try:
            info = com_worker.run(lambda: capture.read_selection())
        except capture.CaptureError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        except Exception as exc:
            raise HTTPException(status_code=500, detail=f"读取当前表格选区失败：{exc}") from exc

        project_name = (payload.project or "").strip()
        if not project_name:
            project_name = str(cfg.get("last_project", "") or Path(info.file_path).parent.name or "默认项目")

        with store_lock:
            st = _open_store()
            try:
                if not payload.force_new:
                    dup = st.find_active_duplicate(info.file_key, info.sheet_name, info.cell_address)
                    if dup is not None:
                        return {
                            "duplicate": True,
                            "existing": _serialize_item(dup),
                            "selection": dataclasses.asdict(info),
                        }
                item_id = st.add_item(info, project_name)
                cfg.set("last_project", project_name)
                created = st.get_item(item_id)
                return {
                    "duplicate": False,
                    "item": _serialize_item(created) if created else None,
                }
            finally:
                st.close()

    @app.post("/api/items/{item_id}/jump")
    def api_jump(item_id: int, payload: JumpRequest) -> Dict[str, Any]:
        with store_lock:
            st = _open_store()
            try:
                item = st.get_item(item_id)
            finally:
                st.close()
        if item is None:
            raise HTTPException(status_code=404, detail="事项不存在")

        try:
            com_worker.run(lambda: jump.jump_to_item(item, allow_mismatch=payload.allow_mismatch))
            return {"ok": True}
        except jump.ContentMismatch as exc:
            return {
                "ok": False,
                "error_type": "content_mismatch",
                "message": str(exc),
                "expected": item.snapshot,
                "actual": exc.new,
            }
        except jump.FileMissing as exc:
            raise HTTPException(status_code=404, detail=f"底稿文件不存在或已移动：{exc}") from exc
        except jump.SheetMissing as exc:
            raise HTTPException(status_code=404, detail=f"工作表不存在：{exc}") from exc
        except jump.JumpError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        except Exception as exc:
            raise HTTPException(status_code=500, detail=f"定位底稿失败：{exc}") from exc

    @app.patch("/api/items/{item_id}")
    def api_update_item(item_id: int, payload: UpdateItemRequest) -> Dict[str, Any]:
        fields = {k: v for k, v in payload.model_dump().items() if v is not None}
        with store_lock:
            st = _open_store()
            try:
                if st.get_item(item_id) is None:
                    raise HTTPException(status_code=404, detail="事项不存在")
                if fields:
                    st.update_item(item_id, **fields)
                updated = st.get_item(item_id)
                return {"item": _serialize_item(updated) if updated else None}
            finally:
                st.close()

    @app.delete("/api/items/{item_id}")
    def api_delete_item(item_id: int) -> Dict[str, Any]:
        with store_lock:
            st = _open_store()
            try:
                st.delete_item(item_id)
                return {"deleted": item_id}
            finally:
                st.close()

    @app.post("/api/items/batch")
    def api_batch(payload: BatchRequest) -> Dict[str, Any]:
        with store_lock:
            st = _open_store()
            try:
                for item_id in payload.ids:
                    if payload.action == "status":
                        st.set_status(item_id, payload.value)
                    elif payload.action == "project":
                        st.update_item(item_id, project=payload.value)
                    elif payload.action == "delete":
                        st.delete_item(item_id)
                return {"affected": len(payload.ids)}
            finally:
                st.close()

    @app.get("/api/items/{item_id}/events")
    def api_item_events(item_id: int) -> Dict[str, Any]:
        with store_lock:
            st = _open_store()
            try:
                return {"events": [_serialize_event(e) for e in st.list_events(item_id)]}
            finally:
                st.close()

    @app.post("/api/projects/{project_name}/archive")
    def api_archive_project(project_name: str, payload: ArchiveProjectRequest) -> Dict[str, Any]:
        with store_lock:
            st = _open_store()
            try:
                st.set_project_archived(project_name, payload.archived)
                return {"project": project_name, "archived": payload.archived}
            finally:
                st.close()

    @app.post("/api/export")
    def api_export(payload: ExportRequest) -> Dict[str, Any]:
        with store_lock:
            st = _open_store()
            try:
                if payload.format == "csv":
                    n = st.export_csv(payload.dest_path)
                elif payload.format == "xlsx":
                    n = st.export_xlsx(payload.dest_path)
                elif payload.format == "html":
                    n = st.export_html(payload.dest_path)
                else:
                    raise HTTPException(status_code=400, detail=f"不支持的导出格式: {payload.format}")
                return {"count": n, "dest_path": payload.dest_path}
            finally:
                st.close()

    @app.post("/api/backup")
    def api_backup(payload: BackupRequest) -> Dict[str, Any]:
        with store_lock:
            st = _open_store()
            try:
                if payload.encrypt_dpapi:
                    import tempfile
                    fd, tmp_plain = tempfile.mkstemp(suffix=".sqlite", dir=resolved_dir)
                    os.close(fd)
                    try:
                        st.backup(tmp_plain)
                        secure.encrypt_file(tmp_plain, payload.dest_path)
                    finally:
                        if os.path.exists(tmp_plain):
                            os.remove(tmp_plain)
                else:
                    st.backup(payload.dest_path)
                return {"dest_path": payload.dest_path, "encrypted": payload.encrypt_dpapi}
            finally:
                st.close()

    @app.post("/api/items/{item_id}/relink")
    def api_relink(item_id: int, payload: RelinkRequest) -> Dict[str, Any]:
        raw_path = (payload.file_path or "").strip()
        if not raw_path:
            raise HTTPException(status_code=400, detail="请提供新的底稿文件路径")
        abs_path = os.path.abspath(raw_path)
        if not os.path.isfile(abs_path):
            raise HTTPException(status_code=400, detail=f"所选文件不存在：{abs_path}")

        try:
            new_volume, new_index = win32util.file_identity(abs_path)
        except Exception:
            new_volume, new_index = "", ""

        with store_lock:
            st = _open_store()
            try:
                item = st.get_item(item_id)
                if item is None:
                    raise HTTPException(status_code=404, detail="事项不存在")
                old_path = item.file_path
                identity_matched = bool(
                    item.has_file_identity
                    and new_volume
                    and new_index
                    and item.file_volume == new_volume
                    and item.file_index == new_index
                )
                if not payload.confirmed:
                    return {"identity_matched": identity_matched, "old_path": old_path}
                if new_volume and new_index:
                    st.update_path(item_id, abs_path, new_volume, new_index)
                else:
                    st.update_path(item_id, abs_path)
                if os.path.normcase(old_path) != os.path.normcase(abs_path):
                    st.log_event(item_id, "relocate", old_path, abs_path)
                updated = st.get_item(item_id)
                return {
                    "item": _serialize_item(updated) if updated else None,
                    "identity_matched": identity_matched,
                }
            finally:
                st.close()

    @app.post("/api/settings/data-dir")
    def api_set_data_dir(payload: DataDirRequest) -> Dict[str, Any]:
        raw_dir = (payload.new_dir or "").strip()
        if not raw_dir:
            raise HTTPException(status_code=400, detail="请选择目标数据目录")
        target = os.path.abspath(raw_dir)
        current = os.path.abspath(resolved_dir)
        if os.path.normcase(target) == os.path.normcase(current):
            raise HTTPException(status_code=400, detail="所选目录就是当前数据目录")
        if os.path.normcase(target).startswith(os.path.normcase(current) + os.sep):
            raise HTTPException(status_code=400, detail="不能选择当前数据目录的子目录")

        target_db = os.path.join(target, "data.db")
        try:
            if os.path.exists(target_db):
                cfg_mod.set_data_dir(target)
                return {
                    "data_dir": target,
                    "migrated": False,
                    "existing_db": True,
                    "restart_required": True,
                    "message": f"目标目录已存在 data.db，已切换数据目录至 {target}（未覆盖原文件），重启应用后生效。",
                }

            if any(os.path.exists(os.path.join(target, name)) for name in ("config.json", "backups")):
                raise HTTPException(status_code=409, detail="目标目录已有配置或备份，请选择空目录以免覆盖。")
            os.makedirs(target, exist_ok=True)
            with store_lock:
                st = _open_store()
                try:
                    st.backup(target_db)
                finally:
                    st.close()
                src_cfg = os.path.join(current, "config.json")
                if os.path.exists(src_cfg):
                    shutil.copy2(src_cfg, os.path.join(target, "config.json"))
                src_backups = os.path.join(current, "backups")
                if os.path.isdir(src_backups):
                    shutil.copytree(src_backups, os.path.join(target, "backups"), dirs_exist_ok=True)
            cfg_mod.set_data_dir(target)
            return {
                "data_dir": target,
                "migrated": True,
                "existing_db": False,
                "restart_required": True,
                "message": f"数据已安全迁移至 {target}，原目录已保留作为备份。请重启应用以启用新目录。",
            }
        except HTTPException:
            raise
        except Exception as exc:
            raise HTTPException(status_code=500, detail=f"迁移数据目录失败：{exc}") from exc

    @app.post("/api/practice")
    def api_practice() -> Dict[str, Any]:
        path = practice.create_practice_workbook(resolved_dir)
        return {"path": str(path), "folder": str(Path(path).parent)}

    return app


def _bind_loopback(host: str, port: int) -> socket.socket:
    sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    sock.bind((host, port))
    sock.listen(128)
    sock.set_inheritable(True)
    return sock


def main() -> int:
    parser = argparse.ArgumentParser(description="WorkpaperTodo Tauri Sidecar")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=0)
    parser.add_argument("--data-dir", default="")
    args = parser.parse_args()

    app = create_app(args.data_dir or None)
    sock = _bind_loopback(args.host, args.port)
    actual_port = sock.getsockname()[1]
    print(f"WPT_SIDECAR_READY host={args.host} port={actual_port}", flush=True)

    config = uvicorn.Config(app, host=args.host, port=actual_port, log_level="warning", access_log=False)
    server = uvicorn.Server(config)
    try:
        server.run(sockets=[sock])
    finally:
        try:
            sock.close()
        except OSError:
            pass
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
