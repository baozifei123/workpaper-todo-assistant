import React, { useCallback, useEffect, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { Recovery } from './components/Recovery';
import { useDesktop } from './useDesktop';
import { Saves, type Drafts } from './saves';
import { AlertTriangle, CheckCircle2, RotateCcw, X } from 'lucide-react';
import { DetailDrawer } from './components/DetailDrawer';
import { Dialogs } from './components/Dialogs';
import { Sidebar } from './components/Sidebar';
import { TodoTable } from './components/TodoTable';
import { TopToolbar } from './components/TopToolbar';
import {
  EngineInfo,
  Hotkey,
  ItemEvent,
  ProjectInfo,
  STATUSES,
  ThemeMode,
  TodoItem,
} from './types/todo';

export const App: React.FC = () => {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      return localStorage.getItem('wpt-theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [drawerWidth, setDrawerWidth] = useState<number>(348);

  const [apiBase, setApiBase] = useState<string>('');
  const [bootError, setBootError] = useState<string | null>(null);
  const [dataDir, setDataDir] = useState<string>('');
  const [defaultDataDir, setDefaultDataDir] = useState<string>('');
  const [dbSizeBytes, setDbSizeBytes] = useState<number>(0);

  const [items, setItems] = useState<TodoItem[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [projects, setProjects] = useState<ProjectInfo[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('未完成合计');
  const [projectFilter, setProjectFilter] = useState<string>('');
  const [keyword, setKeyword] = useState<string>('');
  const [agingDays, setAgingDays] = useState<number | null>(null);
  const [unassignedOnly, setUnassignedOnly] = useState<boolean>(false);
  const [includeArchived, setIncludeArchived] = useState<boolean>(false);

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [checkedIds, setCheckedIds] = useState<Set<number>>(new Set());
  const [events, setEvents] = useState<ItemEvent[]>([]);
  const [captureProject, setCaptureProject] = useState<string>('');
  const [toast, setToast] = useState<string>('');
  const [undoBar, setUndoBar] = useState<{
    itemId: number;
    fileName: string;
    locationText: string;
    secondsLeft: number;
  } | null>(null);
  const [mismatchDialog, setMismatchDialog] = useState<{
    itemId: number;
    expected: string;
    actual: string;
    message: string;
  } | null>(null);
  const [missingFileDialog, setMissingFileDialog] = useState<{
    itemId: number;
    fileName: string;
    filePath: string;
    detail: string;
  } | null>(null);
  const [toolsModalOpen, setToolsModalOpen] = useState<boolean>(false);
  const [dataDirBusy, setDataDirBusy] = useState<boolean>(false);
  const [dataDirResult, setDataDirResult] = useState<{
    message: string;
    restartRequired: boolean;
    error?: boolean;
  } | null>(null);
  const [practiceBusy, setPracticeBusy] = useState<boolean>(false);

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Sync theme to document root
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem('wpt-theme', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(prev => (prev === msg ? '' : prev)), 3500);
  }, []);

  // 5-second countdown for post-capture Undo bar
  useEffect(() => {
    if (!undoBar) return;
    if (undoBar.secondsLeft <= 0) {
      setUndoBar(null);
      return;
    }
    const timer = window.setTimeout(() => {
      setUndoBar(prev => (prev ? { ...prev, secondsLeft: prev.secondsLeft - 1 } : null));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [undoBar]);

  const [hotkey, setHotkey] = useState<Hotkey | null>(null);
  const [drafts, setDrafts] = useState<Drafts>({});
  const [savedId, setSavedId] = useState<number>();
  const [attempt, setAttempt] = useState(0);
  const request = useRef(0);
  const engine = useRef('');
  const refreshLatest = useRef<() => void>(() => {});
  const [saves] = useState(() => new Saves(async (id, patch, retry) => {
    // A failed engine may have exited between edits. Resolve its live port again on retry.
    if (retry) {
      const info = await invoke<EngineInfo>('get_engine_info', { restart: false });
      const base = 'http://' + info.host + ':' + info.port;
      engine.current = base;
      setApiBase(base);
    }
    const res = await fetch(engine.current + '/api/items/' + id, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
      signal: AbortSignal.timeout(12000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.item?.id !== id) throw new Error(data.detail || '无法写入本地数据');
    return data.item;
  }, (pending, saved) => {
    setDrafts(pending);
    if (saved) {
      setItems(prev => prev.map(i => i.id === saved.id ? saved : i));
      setSavedId(saved.id);
      refreshLatest.current();
    }
  }));
  const { ask, quit, prompt } = useDesktop(saves);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [info, binding] = await Promise.all([
          invoke<EngineInfo>('get_engine_info', { restart: attempt > 0 }),
          invoke<Hotkey>('get_hotkey'),
        ]);
        if (!active) return;
        const base = 'http://' + info.host + ':' + info.port;
        const response = await fetch(base + '/api/summary', { signal: AbortSignal.timeout(12000) });
        if (!response.ok) throw new Error('本地数据库连接失败 HTTP ' + response.status);
        const sum = await response.json();
        if (!active) return;
        engine.current = base;
        setApiBase(base);
        setHotkey(binding);
        setDataDir(sum.data_dir || '');
        setDefaultDataDir(sum.default_data_dir || '');
        setDbSizeBytes(sum.db_size_bytes || 0);
        setCaptureProject(sum.last_project || '');
      } catch (e) {
        if (active) setBootError(String(e));
      }
    })();
    return () => { active = false; };
  }, [attempt]);

  const refresh = useCallback(async () => {
    if (!apiBase) return;
    const seq = ++request.current;
    const params = new URLSearchParams();
    if (statusFilter) params.set('status', statusFilter);
    if (projectFilter) params.set('project', projectFilter);
    if (keyword.trim()) params.set('keyword', keyword.trim());
    if (agingDays) params.set('aging_days', String(agingDays));
    if (includeArchived) params.set('include_archived', 'true');
    if (unassignedOnly) params.set('unassigned_only', 'true');
    try {
      const r = await fetch(`${apiBase}/api/items?${params.toString()}`);
      if (!r.ok) throw new Error('读取清单失败 HTTP ' + r.status);
      const data = await r.json();
      if (seq !== request.current) return;
      const rows: TodoItem[] = data.items || [];
      setItems(rows);
      setCheckedIds(prev => new Set(rows.filter(row => prev.has(row.id)).map(row => row.id)));
      const total = data.counts?.合计 || 0;
      setCounts({ ...data.counts, 全部: total, 未完成合计: total - (data.counts?.已完成 || 0) });
      setProjects(data.projects || []);
    } catch (e) {
      showToast(`刷新失败：${String(e)}`);
    }
  }, [apiBase, statusFilter, projectFilter, keyword, agingDays, includeArchived, unassignedOnly, showToast]);

  useEffect(() => {
    refreshLatest.current = refresh;
    void refresh();
  }, [refresh]);

  // Load events for selected item
  useEffect(() => {
    if (!apiBase || selectedId == null) {
      setEvents([]);
      return;
    }
    fetch(`${apiBase}/api/items/${selectedId}/events`)
      .then(r => (r.ok ? r.json() : { events: [] }))
      .then(d => setEvents(d.events || []))
      .catch(() => setEvents([]));
  }, [apiBase, selectedId, items]);

  // Desktop keyboard ergonomics: Ctrl+F, Esc, ArrowUp/ArrowDown
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (prompt) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        return;
      }

      if (e.key === 'Escape') {
        if (mismatchDialog) setMismatchDialog(null);
        else if (missingFileDialog) setMissingFileDialog(null);
        else if (toolsModalOpen) setToolsModalOpen(false);
        else if (selectedId != null) setSelectedId(null);
        return;
      }

      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && items.length > 0) {
        e.preventDefault();
        const idx = items.findIndex(i => i.id === selectedId);
        if (idx === -1) {
          setSelectedId(items[0].id);
        } else {
          const nextIdx =
            e.key === 'ArrowDown'
              ? Math.min(items.length - 1, idx + 1)
              : Math.max(0, idx - 1);
          setSelectedId(items[nextIdx].id);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [items, selectedId, mismatchDialog, missingFileDialog, toolsModalOpen, prompt]);

  // Draggable detail drawer resize
  const handleResizeDrawer = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      const startX = e.clientX;
      const startWidth = drawerWidth;
      const onMove = (ev: MouseEvent) => {
        const next = Math.min(480, Math.max(300, startWidth + (startX - ev.clientX)));
        setDrawerWidth(next);
      };
      const onUp = () => {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    },
    [drawerWidth],
  );

  const handleCapture = useCallback(
    async (forceNew = false) => {
      if (!apiBase) return;
      try {
        const res = await fetch(`${apiBase}/api/capture`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ project: captureProject, force_new: forceNew }),
        });
        const data = await res.json();
        if (!res.ok) {
          showToast(data.detail || '登记失败');
          return;
        }
        if (data.duplicate) {
          setSelectedId(data.existing.id);
          showToast(`已存在重复事项 #${data.existing.id}（${data.existing.location_text}），已定位到清单`);
        } else if (data.item) {
          setSelectedId(data.item.id);
          setUndoBar({
            itemId: data.item.id,
            fileName: data.item.file_name || '',
            locationText: data.item.location_text || '',
            secondsLeft: 5,
          });
        }
        void refresh();
      } catch (e) {
        showToast(`登记异常：${String(e)}`);
      }
    },
    [apiBase, captureProject, refresh, showToast],
  );

  const handleUndoCapture = async () => {
    if (!apiBase || !undoBar) return;
    const targetId = undoBar.itemId;
    if (saves.drafts[targetId]) return showToast('还有修改未保存，请先完成保存。');
    setUndoBar(null);
    try {
      const res = await fetch(`${apiBase}/api/items/${targetId}`, { method: 'DELETE' });
      if (res.ok) {
        if (selectedId === targetId) setSelectedId(null);
        showToast(`已撤销登记事项 #${targetId}`);
        void refresh();
      } else {
        showToast('撤销登记失败');
      }
    } catch (e) {
      showToast(`撤销登记异常：${String(e)}`);
    }
  };

  // Capture before changing focus away from Excel/WPS.
  useEffect(() => {
    const p = listen('wpt://hotkey-capture', () => {
      void handleCapture(false);
    });
    return () => {
      void p.then(fn => fn());
    };
  }, [handleCapture]);

  const handleJump = async (itemId: number, allowMismatch = false) => {
    if (!apiBase) return;
    try {
      const res = await fetch(`${apiBase}/api/items/${itemId}/jump`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ allow_mismatch: allowMismatch }),
      });
      const data = await res.json();
      if (!res.ok) {
        const detail = String(data.detail || '定位失败');
        if (res.status === 404 && (detail.includes('底稿文件不存在') || detail.includes('已移动'))) {
          const item = items.find(i => i.id === itemId);
          setMissingFileDialog({
            itemId,
            fileName: item?.file_name || `事项 #${itemId}`,
            filePath: item?.file_path || '',
            detail,
          });
          return;
        }
        showToast(detail);
        return;
      }
      if (!data.ok && data.error_type === 'content_mismatch') {
        setMismatchDialog({
          itemId,
          expected: data.expected || '',
          actual: data.actual || '',
          message: data.message || '单元格内容与登记时快照不一致',
        });
        return;
      }
      setMismatchDialog(null);
      showToast('已切换并定位到目标单元格');
    } catch (e) {
      showToast(`定位异常：${String(e)}`);
    }
  };

  const handleRelink = async (itemId: number, autoJump = false) => {
    if (!apiBase) return;
    try {
      const picked = await invoke<string | null>('pick_open_excel');
      if (!picked) return;
      const relink = async (confirmed: boolean) => {
        const res = await fetch(apiBase + '/api/items/' + itemId + '/relink', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ file_path: picked, confirmed }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || '重新关联失败');
        return data;
      };
      const preview = await relink(false);
      const identity = preview.identity_matched ? '文件指纹一致。' : '无法确认文件指纹一致，请仔细核对。';
      if (!await ask('更改事项 #' + itemId + ' 的底稿路径？',
        identity + '\n原文件：' + preview.old_path + '\n新文件：' + picked, '确认关联')) return;
      const data = await relink(true);
      setMissingFileDialog(null);
      await refresh();
      showToast(
        data.identity_matched
          ? `已重新关联（文件指纹一致）：${data.item?.file_name || picked}`
          : `已重新关联底稿：${data.item?.file_name || picked}`,
      );
      if (autoJump) {
        void handleJump(itemId, false);
      }
    } catch (e) {
      showToast(`重新关联异常：${String(e)}`);
    }
  };

  const handleGeneratePractice = async () => {
    if (!apiBase || practiceBusy) return;
    setPracticeBusy(true);
    try {
      const res = await fetch(`${apiBase}/api/practice`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.detail || '生成练习底稿失败');
        return;
      }
      const folder = data.folder || (data.path ? String(data.path).replace(/[\\/][^\\/]+$/, '') : '');
      if (folder) {
        void invoke('open_dir', { path: folder });
      }
      showToast(`已生成练习底稿：${data.path}`);
    } catch (e) {
      showToast(`生成练习底稿异常：${String(e)}`);
    } finally {
      setPracticeBusy(false);
    }
  };

  const handleMigrateDataDir = async () => {
    if (!apiBase || dataDirBusy) return;
    const picked = await invoke<string | null>('pick_folder');
    if (!picked) return;
    if (Object.keys(saves.drafts).length) return showToast('还有修改未保存，请先完成保存。');
    if (!await ask('迁移或切换数据目录？', '原目录将保留。若目标已有数据库，重启后将使用目标库。\n' + picked, '确认更改')) return;
    setDataDirBusy(true);
    setDataDirResult(null);
    try {
      const res = await fetch(`${apiBase}/api/settings/data-dir`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ new_dir: picked }),
      });
      const data = await res.json();
      if (!res.ok) {
        setDataDirResult({ message: data.detail || '数据目录设置失败', restartRequired: false, error: true });
        return;
      }
      setDataDirResult({
        message: data.message || `已设置新数据目录：${data.data_dir}`,
        restartRequired: Boolean(data.restart_required),
      });
    } catch (e) {
      setDataDirResult({ message: `迁移异常：${String(e)}`, restartRequired: false, error: true });
    } finally {
      setDataDirBusy(false);
    }
  };

  const handleDeleteItem = async (itemId: number) => {
    if (saves.drafts[itemId]) return showToast('还有修改未保存，请先完成保存。');
    try {
      const res = await fetch(apiBase + '/api/items/' + itemId, { method: 'DELETE' });
      if (!res.ok) throw new Error('请检查本地数据目录');
      setSelectedId(null);
      showToast('已删除事项 #' + itemId);
      void refresh();
    } catch (e) {
      showToast('删除失败：' + String(e));
    }
  };

  const handleBatchStatus = async (status: string) => {
    const ids = [...checkedIds];
    if (!ids.length || !await ask('批量更改状态？', '将所选 ' + ids.length + ' 条事项标为「' + status + '」。', '确认更改')) return;
    if (ids.some(id => saves.drafts[id])) return showToast('所选事项还有修改未保存。');
    try {
      const response = await fetch(apiBase + '/api/items/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids, action: 'status', value: status }),
      });
      if (!response.ok) throw new Error('请刷新清单后核对状态');
      setCheckedIds(new Set());
      showToast('已将 ' + ids.length + ' 条事项标为「' + status + '」');
    } catch (e) {
      showToast('批量更改失败：' + String(e));
    }
    void refresh();
  };

  const handleExport = async (format: 'csv' | 'xlsx' | 'html') => {
    if (!apiBase) return;
    const labels = { csv: 'CSV 清单', xlsx: 'Excel 复核清单', html: 'HTML 复核清单' };
    const dest = await invoke<string | null>('pick_save_file', {
      defaultName: `底稿未完成清单.${format}`,
      filterName: labels[format],
      ext: format,
    });
    if (!dest) return;
    const res = await fetch(`${apiBase}/api/export`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ format, dest_path: dest }),
    });
    if (res.ok) {
      const d = await res.json();
      showToast(`已导出 ${d.count} 条记录至 ${dest}`);
    }
  };

  const handleBackup = async (encryptDpapi: boolean) => {
    if (!apiBase) return;
    const dest = await invoke<string | null>('pick_save_file', {
      defaultName: encryptDpapi ? 'workpaper_backup.dpapi' : 'workpaper_backup.sqlite',
      filterName: encryptDpapi ? 'DPAPI 加密备份' : 'SQLite 数据库备份',
      ext: encryptDpapi ? 'dpapi' : 'sqlite',
    });
    if (!dest) return;
    const res = await fetch(`${apiBase}/api/backup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dest_path: dest, encrypt_dpapi: encryptDpapi }),
    });
    if (res.ok) {
      showToast(encryptDpapi ? `已创建 Windows DPAPI 加密备份：${dest}` : `已备份数据库至：${dest}`);
    }
  };

  const selectedItem = items.find(i => i.id === selectedId) || null;

  const activeScopeLabel = agingDays
    ? `等待资料 ≥ ${agingDays} 天`
    : unassignedOnly
      ? '未指派负责人'
      : statusFilter;

  if (bootError) {
    return <>{prompt}<Recovery detail={bootError} retry={() => {
      setBootError(null);
      setAttempt(n => n + 1);
    }} /></>;
  }
  if (!hotkey) return <>{prompt}<div role="status" className="grid h-full place-items-center bg-canvas text-ink-muted">正在连接本地引擎…</div></>;

  const keys = hotkey.registered ? hotkey.keys : '';
  const draft = selectedItem && drafts[selectedItem.id];
  const failed = Object.entries(drafts).filter(([, d]) => d.error);

  return (
    <div className="flex h-full bg-canvas text-ink overflow-hidden">
      {prompt}
      <Sidebar
        hotkey={keys}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed(prev => !prev)}
        statusFilter={statusFilter}
        agingDays={agingDays}
        unassignedOnly={unassignedOnly}
        counts={counts}
        projects={projects}
        projectFilter={projectFilter}
        includeArchived={includeArchived}
        theme={theme}
        onSelectStatus={st => {
          setStatusFilter(st);
          setAgingDays(null);
          setUnassignedOnly(false);
        }}
        onSelectAging={() => {
          setStatusFilter('等待资料');
          setAgingDays(3);
          setUnassignedOnly(false);
        }}
        onSelectUnassigned={() => {
          setStatusFilter('未完成合计');
          setAgingDays(null);
          setUnassignedOnly(true);
        }}
        onSelectProject={setProjectFilter}
        onToggleArchived={setIncludeArchived}
        onToggleTheme={() => setTheme(prev => (prev === 'light' ? 'dark' : 'light'))}
        onOpenToolsModal={() => {
          setDataDirResult(null);
          setToolsModalOpen(true);
        }}
      />

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        <TopToolbar
          hotkey={keys}
          keyword={keyword}
          onKeywordChange={setKeyword}
          captureProject={captureProject}
          onCaptureProjectChange={setCaptureProject}
          onCapture={() => void handleCapture(false)}
          onExport={fmt => void handleExport(fmt)}
          onRefresh={() => void refresh()}
          searchInputRef={searchInputRef}
        />

        {!hotkey.registered && (
          <div
            role="alert"
            className="flex items-center gap-2 px-4 py-2 text-[12px] border-b shrink-0"
            style={{
              backgroundColor: 'var(--status-warn-bg)',
              borderColor: 'var(--status-warn-border)',
              color: 'var(--status-warn-text)',
            }}
          >
            <AlertTriangle size={14} className="shrink-0" />
            <span className="truncate">登记热键未启用。{hotkey.error}</span>
            <button className="aw-btn h-7 ml-auto shrink-0" onClick={() => setToolsModalOpen(true)}>
              设置热键
            </button>
          </div>
        )}
        {failed.length > 0 && (
          <div className="max-h-28 overflow-auto shrink-0 border-b" style={{ borderColor: 'var(--status-danger-border)' }} role="alert">
            {failed.map(([id, entry]) => (
              <div
                key={id}
                className="flex gap-2 px-4 py-2 text-[12px] items-center"
                style={{
                  backgroundColor: 'var(--status-danger-bg)',
                  color: 'var(--status-danger-text)',
                }}
              >
                <AlertTriangle size={14} className="shrink-0" />
                <span title={entry.error} className="truncate">
                  事项 #{id} 保存失败，修改仍保留在当前窗口。
                </span>
                <button className="aw-btn h-7 ml-auto shrink-0" onClick={() => void saves.flush(Number(id))}>
                  重试保存
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Contextual Batch Action Bar (appears only when rows checked) */}
        {checkedIds.size > 0 && (
          <div className="h-10 shrink-0 px-3.5 border-b border-accent-border bg-accent-soft flex items-center gap-2 text-[12px] overflow-x-auto">
            <span className="font-semibold text-accent-text aw-tabular shrink-0">
              已选 {checkedIds.size} 条
            </span>
            <span className="w-px h-3.5 bg-accent-border shrink-0" aria-hidden="true" />
            <div className="flex items-center gap-1.5 shrink-0">
              {STATUSES.map(st => (
                <button
                  key={st}
                  onClick={() => void handleBatchStatus(st)}
                  className="aw-btn h-7 px-2.5 text-[12px]"
                >
                  标为{st}
                </button>
              ))}
            </div>
            <button
              onClick={() => setCheckedIds(new Set())}
              className="aw-btn aw-btn-ghost ml-auto h-7 px-2 text-[12px] shrink-0"
            >
              取消选择
            </button>
          </div>
        )}

        {/* Main Split: Ledger Table + Resizable/Closeable Detail Drawer */}
        <div className="flex-1 flex min-h-0">
          <TodoTable
            hotkey={keys}
            items={items}
            selectedId={selectedId}
            checkedIds={checkedIds}
            onSelect={setSelectedId}
            onToggleCheckAll={checked =>
              setCheckedIds(checked ? new Set(items.map(i => i.id)) : new Set())
            }
            onToggleCheckRow={(id, checked) => {
              const next = new Set(checkedIds);
              if (checked) next.add(id);
              else next.delete(id);
              setCheckedIds(next);
            }}
            onJump={id => void handleJump(id, false)}
            onGeneratePractice={() => void handleGeneratePractice()}
            practiceBusy={practiceBusy}
          />

          {selectedItem && (
            <DetailDrawer
              item={{ ...selectedItem, ...draft?.patch }}
              onFlush={() => void saves.flush(selectedItem.id)}
              saveStatus={draft?.error ? '保存失败，请在上方重试' : draft ? (draft.saving ? '正在保存…' : '待保存') : savedId === selectedItem.id ? '已保存' : ''}
              events={events}
              width={drawerWidth}
              onResizeStart={handleResizeDrawer}
              onClose={() => setSelectedId(null)}
              onDelete={handleDeleteItem}
              onJump={id => void handleJump(id, false)}
              onRelink={id => void handleRelink(id, false)}
              onUpdateField={(id, patch) => saves.edit(id, patch)}
            />
          )}
        </div>

        {/* Slim Desktop Status Bar — h-9 aligns seamlessly with Sidebar utility footer */}
        <footer className="h-9 shrink-0 px-3.5 border-t border-hairline bg-sidebar flex items-center justify-between gap-4 text-[11.5px] text-ink-muted select-none">
          <div className="flex items-center gap-3 min-w-0 aw-tabular">
            <span className="truncate">
              视图：<strong className="font-medium text-ink-secondary">{activeScopeLabel}</strong>
            </span>
            {projectFilter && (
              <>
                <span className="w-px h-3 bg-hairline shrink-0" aria-hidden="true" />
                <span className="truncate">
                  项目：<strong className="font-medium text-ink-secondary">{projectFilter}</strong>
                </span>
              </>
            )}
            <span className="w-px h-3 bg-hairline shrink-0" aria-hidden="true" />
            <span className="shrink-0">共 {items.length} 条</span>
          </div>
          <div className="flex items-center gap-2 shrink-0 text-[11px] text-ink-faint">
            <span className="inline-flex items-center gap-1">
              <kbd className="aw-kbd">↑</kbd>
              <kbd className="aw-kbd">↓</kbd>
              <span>切换行</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="aw-kbd">Esc</kbd>
              <span>关闭详情</span>
            </span>
          </div>
        </footer>
      </div>

      {/* Modals */}
      <Dialogs
        hotkey={hotkey}
        onHotkey={setHotkey}
        mismatchDialog={mismatchDialog}
        onCloseMismatch={() => setMismatchDialog(null)}
        onConfirmMismatchJump={id => void handleJump(id, true)}
        missingFileDialog={missingFileDialog}
        onCloseMissingFile={() => setMissingFileDialog(null)}
        onRelinkMissingFile={id => void handleRelink(id, true)}
        toolsModalOpen={toolsModalOpen}
        onCloseToolsModal={() => setToolsModalOpen(false)}
        dataDir={dataDir}
        defaultDataDir={defaultDataDir}
        dbSizeBytes={dbSizeBytes}
        practiceBusy={practiceBusy}
        dataDirBusy={dataDirBusy}
        dataDirResult={dataDirResult}
        onGeneratePractice={() => void handleGeneratePractice()}
        onBackup={enc => void handleBackup(enc)}
        onOpenDataDir={() => dataDir && void invoke('open_dir', { path: dataDir })}
        onMigrateDataDir={() => void handleMigrateDataDir()}
        onQuitApp={() => void quit()}
      />

      {/* 5-second Post-Capture Undo Bar */}
      {undoBar && (
        <div
          className="fixed bottom-12 left-1/2 -translate-x-1/2 px-3.5 py-2 rounded-xl bg-surface border border-hairline text-ink z-50 flex items-center gap-3 text-[12.5px]"
          style={{ boxShadow: 'var(--shadow-modal)' }}
        >
          <CheckCircle2 size={15} style={{ color: 'var(--status-ok-dot)' }} className="shrink-0" />
          <div className="flex items-center gap-2">
            <span className="font-medium">已登记事项 #{undoBar.itemId}</span>
            <span className="text-ink-secondary">{undoBar.fileName}</span>
            {undoBar.locationText && (
              <span className="aw-mono text-accent-text bg-accent-soft px-1.5 py-0.5 rounded text-[11.5px]">
                {undoBar.locationText}
              </span>
            )}
            <span className="text-ink-muted aw-tabular text-[11.5px]">({undoBar.secondsLeft}s)</span>
          </div>
          <button
            onClick={() => void handleUndoCapture()}
            className="aw-btn aw-btn-danger h-7 px-2.5 text-[12px]"
          >
            <RotateCcw size={12} />
            <span>撤销</span>
          </button>
          <button
            onClick={() => setUndoBar(null)}
            className="aw-btn aw-btn-ghost w-6 h-6 px-0"
            title="关闭提示"
            aria-label="关闭提示"
          >
            <X size={13} />
          </button>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div
          className={`fixed right-4 max-w-md px-3.5 py-2 rounded-lg bg-surface border border-accent-border text-ink text-[12.5px] z-50 ${
            undoBar ? 'bottom-24' : 'bottom-12'
          }`}
          style={{ boxShadow: 'var(--shadow-popover)' }}
        >
          {toast}
        </div>
      )}
    </div>
  );
};
