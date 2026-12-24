"""Exercise the loopback API with a disposable database, never Office."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
from urllib.error import HTTPError
from urllib.request import Request, urlopen

import pytest

from workpaper_todo import jump, models, store


def seed(folder):
    info = models.SelectionInfo(
        file_path=str(folder / "old.xlsx"), file_name="old.xlsx", file_key="old",
        sheet_name="Sheet1", cell_address="A1", cell_address_abs="$A$1",
        merge_range=None, snapshot="测试", source_app="excel", source_exe="",
    )
    db = store.Store(str(folder / "data.db"))
    try:
        return db.add_item(info, "测试项目")
    finally:
        db.close()


def test_sidecar(tmp_path):
    item = seed(tmp_path)
    binary = os.environ.get("WPT_TEST_SIDECAR")
    command = [binary] if binary else [sys.executable, "-m", "workpaper_todo.sidecar_api"]
    with tempfile.TemporaryFile() as log, subprocess.Popen(
        [*command, "--data-dir", str(tmp_path), "--port", "0"],
        stdout=subprocess.PIPE, stderr=log,
        creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
    ) as proc:
        try:
            line = proc.stdout.readline().decode().strip()
            if not line:
                log.seek(0)
                pytest.fail(log.read().decode(errors="replace"))
            assert line.startswith("WPT_SIDECAR_READY host=127.0.0.1 port=")
            port = int(line.rsplit("=", 1)[1])
            assert port > 0

            def request(path, method="GET", payload=None):
                req = Request(
                    f"http://127.0.0.1:{port}/api/{path}", method=method,
                    data=json.dumps(payload).encode() if payload is not None else None,
                    headers={"Content-Type": "application/json", "Origin": "http://tauri.localhost"},
                )
                with urlopen(req, timeout=20) as response:
                    assert response.headers["Access-Control-Allow-Origin"] == "http://tauri.localhost"
                    return json.load(response)

            assert Path(request("summary")["data_dir"]) == tmp_path
            assert request("items")["items"][0]["id"] == item
            url = f"items/{item}"
            patch = {"note": "回函待跟进", "missing_owner": "李", "status": "已完成"}
            result = request(url, "PATCH", patch)["item"]
            assert all(result[key] == value for key, value in patch.items())
            assert request("items?status=%E6%9C%AA%E5%AE%8C%E6%88%90%E5%90%88%E8%AE%A1")["items"] == []
            assert request(url + "/events")["events"]
            practice = request("practice", "POST")["path"]
            assert Path(practice).is_file()
            body = {"file_path": practice}
            preview = request(url + "/relink", "POST", body)
            assert preview["old_path"] == request("items")["items"][0]["file_path"]
            assert not preview["identity_matched"]
            assert request(url + "/relink", "POST", {**body, "confirmed": True})["item"]["file_path"] == practice
            request(url, "DELETE")
            with pytest.raises(HTTPError) as error:
                request(url, "PATCH", patch)
            assert error.value.code == 404
        finally:
            proc.kill()
            proc.wait(timeout=5)


@pytest.mark.skipif(os.name != "nt", reason="Windows job objects")
def test_office_breaks_away_from_engine_job(monkeypatch, tmp_path):
    monkeypatch.setenv("WPT_ENGINE_JOB", "1")
    calls = []
    monkeypatch.setattr(subprocess, "Popen", lambda *args, **kwargs: calls.append(kwargs))
    jump._launch(models.Item(file_path=str(tmp_path / "example.xlsx"), source_exe=sys.executable))
    assert calls[0]["creationflags"] & subprocess.CREATE_BREAKAWAY_FROM_JOB
