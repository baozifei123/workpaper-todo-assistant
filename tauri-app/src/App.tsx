import React, { useCallback, useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import {
  Archive,
  CheckCircle2,
  Clock,
  Crosshair,
  Download,
  ExternalLink,
  FolderOpen,
  History,
  PlusCircle,
  RefreshCw,
  Search,
  Shield,
  Trash2,
} from 'lucide-react';

interface EngineInfo {
  host: string;
  port: number;
  hotkey: string;
  error: string | null;
}

interface TodoItem {
  id: number;
  project: string;
  program_text: string;
  status: string;
  file_path: string;
  file_name: string;
  sheet_name: string;
  cell_address: string;
  location_text: string;
  snapshot: string;
  missing_info: string;
  missing_owner: string;
  missing_requested_at: string;
  missing_received_at: string;
  note: string;
  source_name: string;
  waiting_days: number | null;
  created_at: string;
  updated_at: string;
}

interface ProjectInfo {
  name: string;
  archived: boolean;
  item_count: number;
}

interface ItemEvent {
  id: number;
  label: string;
  old_value: string | null;
  new_value: string | null;
  created_at: string;
}

const STATUSES = ['未完成', '等待资料', '进行中', '已完成'] as const;

const STATUS_BADGE: Record<string, string> = {
  未完成: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  等待资料: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  进行中: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  已完成: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
};

export const App: React.FC = () => {
  const [apiBase, setApiBase] = useState<string>('');
  const [bootError, setBootError] = useState<string | null>(null);
  const [dataDir, setDataDir] = useState<string>('');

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
  const [mismatchDialog, setMismatchDialog] = useState<{
    itemId: number;
    expected: string;
    actual: string;
    message: string;
  } | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(prev => (prev === msg ? '' : prev)), 3500);
  }, []);

  // Boot sidecar connection
  useEffect(() => {
    (async () => {
      try {
        const info = await invoke<EngineInfo>('get_engine_info');
        if (info.error || !info.port) {
          setBootError(info.error || '未能连接到本地 COM 引擎');
          return;
        }
        const base = `http://${info.host}:${info.port}`;
        setApiBase(base);
        const sumRes = await fetch(`${base}/api/summary`);
        if (sumRes.ok) {
          const sum = await sumRes.json();
          setDataDir(sum.data_dir || '');
          setCaptureProject(sum.last_project || '');
        }
      } catch (e) {
        setBootError(String(e));
      }
    })();
  }, []);

  const refresh = useCallback(async () => {
    if (!apiBase) return;
    const params = new URLSearchParams();
    if (statusFilter) params.set('status', statusFilter);
    if (projectFilter) params.set('project', projectFilter);
    if (keyword.trim()) params.set('keyword', keyword.trim());
    if (agingDays) params.set('aging_days', String(agingDays));
    if (includeArchived) params.set('include_archived', 'true');
    if (unassignedOnly) params.set('unassigned_only', 'true');
    try {
      const r = await fetch(`${apiBase}/api/items?${params.toString()}`);
      if (!r.ok) return;
      const data = await r.json();
      setItems(data.items || []);
      setCounts(data.counts || {});
      setProjects(data.projects || []);
    } catch (e) {
      showToast(`刷新失败：${String(e)}`);
    }
  }, [apiBase, statusFilter, projectFilter, keyword, agingDays, includeArchived, unassignedOnly, showToast]);

  useEffect(() => {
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
          showToast(`已存在重复事项 #${data.existing.id}（${data.existing.location_text}），已为您定位到清单`);
        } else if (data.item) {
          setSelectedId(data.item.id);
          showToast(`已登记：${data.item.file_name} · ${data.item.location_text}`);
        }
        void refresh();
      } catch (e) {
        showToast(`登记异常：${String(e)}`);
      }
    },
    [apiBase, captureProject, refresh, showToast],
  );

  // Listen for global hotkey Ctrl+Alt+D from Tauri Rust layer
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
        showToast(data.detail || '定位失败');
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
      showToast(data.opened_fresh ? '已打开原底稿并定位单元格' : '已切换并定位到目标单元格');
    } catch (e) {
      showToast(`定位异常：${String(e)}`);
    }
  };

  const updateItemField = async (itemId: number, patch: Partial<TodoItem>) => {
    if (!apiBase) return;
    const res = await fetch(`${apiBase}/api/items/${itemId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      void refresh();
    }
  };

  const handleBatchStatus = async (status: string) => {
    if (!apiBase || checkedIds.size === 0) return;
    await fetch(`${apiBase}/api/items/batch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids: Array.from(checkedIds), action: 'status', value: status }),
    });
    setCheckedIds(new Set());
    showToast(`已批量将 ${checkedIds.size} 条事项设为「${status}」`);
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

  if (bootError) {
    return (
      <div className="h-full flex items-center justify-center p-8 bg-slate-950 text-slate-200">
        <div className="max-w-lg w-full rounded-2xl border border-rose-500/40 bg-rose-950/20 p-6">
          <h1 className="text-lg font-bold text-rose-300">底稿未完成助手引擎启动失败</h1>
          <pre className="mt-3 text-xs text-rose-200 whitespace-pre-wrap">{bootError}</pre>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full bg-slate-950 text-slate-100 text-xs">
      {/* Left Sidebar */}
      <aside className="w-56 shrink-0 border-r border-slate-800 bg-slate-900/60 flex flex-col">
        <div className="p-3.5 border-b border-slate-800">
          <div className="text-sm font-bold text-slate-100">底稿未完成助手</div>
          <div className="text-[11px] text-slate-400 mt-0.5">热键 Ctrl+Alt+D · 只读不写底稿</div>
        </div>

        <div className="p-2.5 space-y-1">
          <div className="px-2 py-1 text-[10px] uppercase tracking-wider text-slate-500 font-semibold">状态视图</div>
          {(['未完成合计', '未完成', '等待资料', '进行中', '已完成', '全部'] as const).map(st => (
            <button
              key={st}
              onClick={() => {
                setStatusFilter(st);
                setAgingDays(null);
                setUnassignedOnly(false);
              }}
              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg cursor-pointer transition ${
                statusFilter === st && !agingDays && !unassignedOnly
                  ? 'bg-sky-500/20 text-sky-300 font-medium'
                  : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <span>{st}</span>
              <span className="text-[11px] text-slate-400 tabular-nums">{counts[st] ?? 0}</span>
            </button>
          ))}
        </div>

        <div className="px-2.5 py-1 space-y-1 border-t border-slate-800/70">
          <div className="px-2 py-1 text-[10px] uppercase tracking-wider text-slate-500 font-semibold">快捷筛查</div>
          <button
            onClick={() => {
              setStatusFilter('等待资料');
              setAgingDays(3);
              setUnassignedOnly(false);
            }}
            className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg cursor-pointer ${
              agingDays === 3 ? 'bg-amber-500/20 text-amber-300' : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Clock size={13} /> 等待资料 &ge; 3 天
          </button>
          <button
            onClick={() => {
              setStatusFilter('未完成合计');
              setAgingDays(null);
              setUnassignedOnly(true);
            }}
            className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg cursor-pointer ${
              unassignedOnly ? 'bg-rose-500/20 text-rose-300' : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Crosshair size={13} /> 未指派负责人
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-2.5 py-2 border-t border-slate-800/70 space-y-1">
          <div className="px-2 py-1 flex items-center justify-between">
            <span className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">审计项目</span>
            <label className="flex items-center gap-1 text-[10px] text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                checked={includeArchived}
                onChange={e => setIncludeArchived(e.target.checked)}
              />
              含归档
            </label>
          </div>
          <button
            onClick={() => setProjectFilter('')}
            className={`w-full text-left px-2.5 py-1.5 rounded-lg cursor-pointer ${
              projectFilter === '' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:bg-slate-800/60'
            }`}
          >
            全部活跃项目
          </button>
          {projects
            .filter(p => includeArchived || !p.archived)
            .map(p => (
              <button
                key={p.name}
                onClick={() => setProjectFilter(p.name)}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg cursor-pointer ${
                  projectFilter === p.name ? 'bg-sky-500/20 text-sky-300' : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                <span className="truncate">
                  {p.archived ? '[归档] ' : ''}
                  {p.name}
                </span>
                <span className="text-[10px] text-slate-500 tabular-nums">{p.item_count}</span>
              </button>
            ))}
        </div>

        <div className="p-2.5 border-t border-slate-800 space-y-1.5">
          <button
            onClick={() => void handleBackup(true)}
            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 flex items-center gap-1.5 text-slate-200 cursor-pointer"
          >
            <Shield size={13} className="text-emerald-400" /> DPAPI 加密备份
          </button>
          <button
            onClick={() => dataDir && void invoke('open_dir', { path: dataDir })}
            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 flex items-center gap-1.5 text-slate-300 cursor-pointer"
          >
            <FolderOpen size={13} /> 打开数据目录
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Toolbar */}
        <header className="px-4 py-2.5 border-b border-slate-800 bg-slate-900/40 flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search size={14} className="absolute left-2.5 top-2 text-slate-500" />
            <input
              value={keyword}
              onChange={e => setKeyword(e.target.value)}
              placeholder="全文检索：底稿名、单元格、程序内容、缺失资料、负责人…"
              className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500"
            />
          </div>
          <input
            value={captureProject}
            onChange={e => setCaptureProject(e.target.value)}
            placeholder="默认登记项目名"
            className="w-36 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200"
          />
          <button
            onClick={() => void handleCapture(false)}
            className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <PlusCircle size={14} /> 登记当前单元格
          </button>
          <button
            onClick={() => void handleExport('xlsx')}
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-1 cursor-pointer"
          >
            <Download size={13} /> Excel
          </button>
          <button
            onClick={() => void handleExport('html')}
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-1 cursor-pointer"
          >
            <Download size={13} /> HTML
          </button>
          <button
            onClick={() => void refresh()}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
            title="刷新清单"
          >
            <RefreshCw size={14} />
          </button>
        </header>

        {/* Batch Bar */}
        {checkedIds.size > 0 && (
          <div className="px-4 py-2 bg-sky-950/60 border-b border-sky-700/40 flex items-center gap-2">
            <span className="text-sky-200 font-medium">已选 {checkedIds.size} 条：</span>
            {STATUSES.map(st => (
              <button
                key={st}
                onClick={() => void handleBatchStatus(st)}
                className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-100 cursor-pointer"
              >
                标为{st}
              </button>
            ))}
            <button
              onClick={() => setCheckedIds(new Set())}
              className="ml-auto text-slate-400 hover:text-white cursor-pointer"
            >
              取消选择
            </button>
          </div>
        )}

        {/* Table + Detail Drawer */}
        <div className="flex-1 flex min-h-0">
          <div className="flex-1 overflow-auto">
            <table className="w-full border-collapse">
              <thead className="sticky top-0 bg-slate-900 border-b border-slate-800 text-slate-400">
                <tr>
                  <th className="w-8 px-3 py-2 text-left">
                    <input
                      type="checkbox"
                      checked={items.length > 0 && checkedIds.size === items.length}
                      onChange={e =>
                        setCheckedIds(e.target.checked ? new Set(items.map(i => i.id)) : new Set())
                      }
                    />
                  </th>
                  <th className="px-2 py-2 text-left w-24">状态</th>
                  <th className="px-2 py-2 text-left">项目 / 程序内容</th>
                  <th className="px-2 py-2 text-left">底稿定位</th>
                  <th className="px-2 py-2 text-left w-28">负责人 / 等待</th>
                  <th className="px-3 py-2 text-right w-24">操作</th>
                </tr>
              </thead>
              <tbody>
                {items.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-center py-16 text-slate-500">
                      暂无匹配事项。在 Excel / WPS 选中单元格后按 <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">Ctrl+Alt+D</kbd> 即可登记。
                    </td>
                  </tr>
                ) : (
                  items.map(item => (
                    <tr
                      key={item.id}
                      onClick={() => setSelectedId(item.id)}
                      className={`border-b border-slate-800/60 cursor-pointer transition ${
                        selectedId === item.id ? 'bg-sky-500/10' : 'hover:bg-slate-900/70'
                      }`}
                    >
                      <td className="px-3 py-2" onClick={e => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={checkedIds.has(item.id)}
                          onChange={e => {
                            const next = new Set(checkedIds);
                            if (e.target.checked) next.add(item.id);
                            else next.delete(item.id);
                            setCheckedIds(next);
                          }}
                        />
                      </td>
                      <td className="px-2 py-2">
                        <span className={`px-2 py-0.5 rounded-full border text-[11px] ${STATUS_BADGE[item.status] || ''}`}>
                          {item.status}
                        </span>
                      </td>
                      <td className="px-2 py-2 max-w-md">
                        <div className="font-medium text-slate-100 truncate">{item.program_text || item.snapshot || '（无文本快照）'}</div>
                        <div className="text-[11px] text-slate-400 truncate mt-0.5">
                          {item.project} {item.missing_info ? `· 缺：${item.missing_info}` : ''}
                        </div>
                      </td>
                      <td className="px-2 py-2">
                        <div className="text-slate-200 truncate max-w-[210px]" title={item.file_path}>
                          {item.file_name}
                        </div>
                        <div className="font-mono text-[11px] text-sky-400">{item.location_text}</div>
                      </td>
                      <td className="px-2 py-2">
                        <div className="text-slate-300">{item.missing_owner || '—'}</div>
                        {item.waiting_days != null && (
                          <div className={`text-[11px] ${item.waiting_days >= 3 ? 'text-amber-400 font-medium' : 'text-slate-500'}`}>
                            等待 {item.waiting_days} 天
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right" onClick={e => e.stopPropagation()}>
                        <button
                          onClick={() => void handleJump(item.id, false)}
                          className="px-2.5 py-1 rounded-md bg-sky-600/20 hover:bg-sky-600/40 border border-sky-500/40 text-sky-300 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <ExternalLink size={12} /> 定位
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Right Detail Drawer */}
          {selectedItem && (
            <aside className="w-80 shrink-0 border-l border-slate-800 bg-slate-900/50 p-4 overflow-y-auto space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold">事项 #{selectedItem.id}</h2>
                <button
                  onClick={async () => {
                    await fetch(`${apiBase}/api/items/${selectedItem.id}`, { method: 'DELETE' });
                    setSelectedId(null);
                    showToast(`已删除事项 #${selectedItem.id}`);
                    void refresh();
                  }}
                  className="p-1 text-slate-400 hover:text-rose-400 cursor-pointer"
                  title="删除事项"
                >
                  <Trash2 size={14} />
                </button>
              </div>

              <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 space-y-1">
                <div className="text-[11px] text-slate-400">{selectedItem.source_name}</div>
                <div className="font-mono text-sky-300">{selectedItem.location_text}</div>
                <div className="text-[11px] text-slate-500 break-all">{selectedItem.file_path}</div>
                <button
                  onClick={() => void handleJump(selectedItem.id, false)}
                  className="mt-2 w-full py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-medium flex items-center justify-center gap-1 cursor-pointer"
                >
                  <ExternalLink size={13} /> 定位回原底稿单元格
                </button>
              </div>

              <label className="block space-y-1">
                <span className="text-slate-400">状态</span>
                <select
                  value={selectedItem.status}
                  onChange={e => void updateItemField(selectedItem.id, { status: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700"
                >
                  {STATUSES.map(st => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-slate-400">缺失资料说明</span>
                <input
                  defaultValue={selectedItem.missing_info}
                  key={`mi-${selectedItem.id}-${selectedItem.updated_at}`}
                  onBlur={e =>
                    e.target.value !== selectedItem.missing_info &&
                    void updateItemField(selectedItem.id, { missing_info: e.target.value })
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700"
                />
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="text-slate-400">负责人</span>
                  <input
                    defaultValue={selectedItem.missing_owner}
                    key={`mo-${selectedItem.id}-${selectedItem.updated_at}`}
                    onBlur={e =>
                      e.target.value !== selectedItem.missing_owner &&
                      void updateItemField(selectedItem.id, { missing_owner: e.target.value })
                    }
                    className="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-slate-400">索取日期</span>
                  <input
                    type="date"
                    defaultValue={selectedItem.missing_requested_at}
                    key={`mr-${selectedItem.id}-${selectedItem.updated_at}`}
                    onBlur={e =>
                      e.target.value !== selectedItem.missing_requested_at &&
                      void updateItemField(selectedItem.id, { missing_requested_at: e.target.value })
                    }
                    className="w-full px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-slate-400">备注</span>
                <textarea
                  rows={3}
                  defaultValue={selectedItem.note}
                  key={`nt-${selectedItem.id}-${selectedItem.updated_at}`}
                  onBlur={e =>
                    e.target.value !== selectedItem.note &&
                    void updateItemField(selectedItem.id, { note: e.target.value })
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700"
                />
              </label>

              <div className="pt-2 border-t border-slate-800">
                <div className="flex items-center gap-1 text-slate-400 font-semibold mb-2">
                  <History size={13} /> 变更历史（{events.length}）
                </div>
                <ul className="space-y-1.5">
                  {events.map(ev => (
                    <li key={ev.id} className="p-2 rounded bg-slate-950/70 border border-slate-800/70 text-[11px]">
                      <div className="flex justify-between text-slate-300">
                        <span>{ev.label}</span>
                        <span className="text-slate-500">{ev.created_at?.slice(0, 16)}</span>
                      </div>
                      {(ev.old_value || ev.new_value) && (
                        <div className="text-slate-400 mt-0.5 truncate">
                          {ev.old_value || '空'} → {ev.new_value || '空'}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            </aside>
          )}
        </div>
      </div>

      {/* Explicit ContentMismatch Confirmation Modal (Never Guess!) */}
      {mismatchDialog && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50">
          <div className="max-w-md w-full rounded-2xl bg-slate-900 border border-amber-500/50 p-5 space-y-3">
            <h3 className="text-sm font-bold text-amber-300 flex items-center gap-1.5">
              <CheckCircle2 size={16} /> 单元格内容已变化，请确认是否继续定位
            </h3>
            <p className="text-slate-300">{mismatchDialog.message}</p>
            <div className="text-[11px] space-y-1 bg-slate-950 p-3 rounded-lg border border-slate-800">
              <div className="text-slate-400">登记时快照：{mismatchDialog.expected || '（空）'}</div>
              <div className="text-amber-300">当前单元格：{mismatchDialog.actual || '（空）'}</div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                onClick={() => setMismatchDialog(null)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 cursor-pointer"
              >
                取消
              </button>
              <button
                onClick={() => void handleJump(mismatchDialog.itemId, true)}
                className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white cursor-pointer"
              >
                确认仍然定位
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-4 right-4 px-4 py-2 rounded-xl bg-slate-800 border border-sky-500/50 text-sky-100 shadow-2xl z-50">
          {toast}
        </div>
      )}
    </div>
  );
};
