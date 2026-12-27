import React, { useEffect, useState } from 'react';
import {
  Check,
  Clock,
  ExternalLink,
  Folder,
  History,
  Link2,
  Trash2,
  X,
} from 'lucide-react';
import { ItemEvent, STATUSES, STATUS_STYLE, TodoItem } from '../types/todo';

interface DetailDrawerProps {
  item: TodoItem;
  events: ItemEvent[];
  width: number;
  onResizeStart: (e: React.MouseEvent) => void;
  onClose: () => void;
  onDelete: (id: number) => Promise<void>;
  onJump: (id: number) => void;
  onRelink: (id: number) => void;
  onUpdateField: (id: number, patch: import('../saves').Edit) => void;
  onFlush: () => void;
  saveStatus: string;
}

export const DetailDrawer: React.FC<DetailDrawerProps> = ({
  item,
  events,
  width,
  onResizeStart,
  onClose,
  onDelete,
  onJump,
  onRelink,
  onUpdateField,
  onFlush,
  saveStatus,
}) => {
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setConfirmDelete(false);
  }, [item.id]);

  const overdue = item.waiting_days != null && item.waiting_days >= 3;
  const saveFailed = saveStatus.includes('失败');
  const saveDone = saveStatus === '已保存';

  return (
    <aside
      style={{ width, maxWidth: 'min(480px, 40vw)', minWidth: 296 }}
      className="relative shrink-0 border-l border-hairline bg-surface flex flex-col min-h-0"
    >
      {/* Left Resize Handle */}
      <div
        onMouseDown={onResizeStart}
        className="absolute left-0 top-0 bottom-0 w-1.5 -translate-x-1/2 cursor-col-resize z-20 hover:bg-accent/35 transition-colors"
        title="拖动调整详情栏宽度"
      />

      {/* Drawer Header (h-10 aligns flush with TodoTable thead; inline save status prevents layout jump) */}
      <div className="h-10 px-4 border-b border-hairline flex items-center justify-between gap-2 shrink-0 bg-inset">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="text-[13px] font-semibold text-ink aw-tabular shrink-0">
            事项 #{item.id}
          </h2>
          {item.source_name && (
            <span className="px-1.5 py-[2px] rounded text-[10.5px] font-medium bg-subtle border border-hairline text-ink-muted truncate">
              {item.source_name}
            </span>
          )}
          {saveStatus && (
            <span
              role="status"
              className="inline-flex items-center gap-1 px-1.5 py-[2px] rounded text-[10.5px] font-medium truncate"
              style={
                saveFailed
                  ? {
                      backgroundColor: 'var(--status-danger-bg)',
                      color: 'var(--status-danger-text)',
                    }
                  : saveDone
                    ? {
                        backgroundColor: 'var(--status-ok-bg)',
                        color: 'var(--status-ok-text)',
                      }
                    : {
                        backgroundColor: 'var(--bg-subtle)',
                        color: 'var(--text-muted)',
                      }
              }
            >
              {saveDone && <Check size={10.5} />}
              <span className="truncate">{saveStatus}</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {confirmDelete ? (
            <div className="flex items-center gap-1">
              <button
                onClick={() => void onDelete(item.id)}
                className="aw-btn aw-btn-danger h-6 px-2 text-[11.5px]"
              >
                确认删除
              </button>
              <button
                onClick={() => setConfirmDelete(false)}
                className="aw-btn aw-btn-ghost h-6 px-1.5 text-[11.5px]"
              >
                取消
              </button>
            </div>
          ) : (
            <button
              onClick={() => setConfirmDelete(true)}
              className="aw-btn aw-btn-ghost w-7 h-7 px-0 hover:text-[var(--status-danger-text)]"
              title="删除事项"
              aria-label="删除事项"
            >
              <Trash2 size={14} />
            </button>
          )}
          <button
            onClick={onClose}
            className="aw-btn aw-btn-ghost w-7 h-7 px-0"
            title="关闭详情栏 (Esc)"
            aria-label="关闭详情栏"
          >
            <X size={15} />
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Read-Only Program Summary & Meta */}
        <section className="space-y-2">
          <div className="flex items-center flex-wrap gap-1.5">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-subtle text-[11px] font-medium text-ink-secondary">
              <Folder size={11} className="opacity-70" />
              {item.project || '未分类项目'}
            </span>
            {item.waiting_days != null && (
              <span
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-medium aw-tabular"
                style={
                  overdue
                    ? {
                        backgroundColor: 'var(--status-warn-bg)',
                        borderColor: 'var(--status-warn-border)',
                        color: 'var(--status-warn-text)',
                      }
                    : {
                        backgroundColor: 'var(--bg-inset)',
                        borderColor: 'var(--border-hairline)',
                        color: 'var(--text-muted)',
                      }
                }
              >
                <Clock size={11} />
                已等待 {item.waiting_days} 天
              </span>
            )}
          </div>
          <div className="text-[13px] font-medium text-ink leading-relaxed break-words">
            {item.program_text || item.snapshot || '（无单元格文本快照）'}
          </div>
        </section>

        {/* Source & Location Card */}
        <section className="p-3 rounded-lg bg-inset border border-hairline space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-ink-muted shrink-0">底稿坐标</span>
            <span
              className="aw-mono text-[11.5px] font-medium text-accent-text bg-accent-soft px-2 py-0.5 rounded truncate"
              title={item.location_text || undefined}
            >
              {item.location_text || '—'}
            </span>
          </div>
          <div
            className="text-[11.5px] text-ink-muted break-all leading-relaxed select-text"
            title={item.file_path || item.file_name}
          >
            {item.file_path || item.file_name || '—'}
          </div>
          <div className="pt-0.5 flex items-center gap-2">
            <button
              onClick={() => onJump(item.id)}
              className="aw-btn aw-btn-primary flex-1 h-8"
            >
              <ExternalLink size={13} />
              <span>定位回原底稿</span>
            </button>
            <button
              onClick={() => onRelink(item.id)}
              className="aw-btn h-8 px-2.5"
              title="若底稿文件已移动或重命名，可重新关联"
            >
              <Link2 size={13} />
              <span>重新关联</span>
            </button>
          </div>
        </section>

        {/* Editable Fields */}
        <section className="space-y-3.5">
          {/* 1-Click Tactile Segmented Status Control */}
          <div className="space-y-1.5">
            <span className="block text-[11.5px] font-medium text-ink-muted">当前状态</span>
            <div
              role="radiogroup"
              aria-label="状态"
              className="grid grid-cols-2 gap-1.5"
            >
              {STATUSES.map(st => {
                const active = item.status === st;
                const style = STATUS_STYLE[st];
                return (
                  <button
                    key={st}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => onUpdateField(item.id, { status: st })}
                    className={`h-8 px-2.5 rounded-md border text-[12px] flex items-center gap-2 cursor-pointer transition ${
                      active
                        ? 'font-semibold shadow-[var(--shadow-xs)]'
                        : 'border-hairline bg-inset text-ink-secondary hover:bg-subtle hover:text-ink'
                    }`}
                    style={
                      active && style
                        ? {
                            backgroundColor: style.bg,
                            borderColor: style.border,
                            color: style.text,
                          }
                        : undefined
                    }
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: style?.dot || 'var(--text-muted)' }}
                    />
                    <span className="truncate">{st}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <label className="block space-y-1">
            <span className="block text-[11.5px] font-medium text-ink-muted">缺失资料说明</span>
            <input
              value={item.missing_info ?? ''}
              placeholder="例如：银行对账单盖章扫描件、合同附件…"
              onChange={e => onUpdateField(item.id, { missing_info: e.target.value })}
              onBlur={onFlush}
              className="aw-input w-full h-8 px-2.5"
            />
          </label>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="block space-y-1">
              <span className="block text-[11.5px] font-medium text-ink-muted">负责人</span>
              <input
                value={item.missing_owner ?? ''}
                placeholder="姓名"
                onChange={e => onUpdateField(item.id, { missing_owner: e.target.value })}
                onBlur={onFlush}
                className="aw-input w-full h-8 px-2.5"
              />
            </label>
            <label className="block space-y-1">
              <span className="block text-[11.5px] font-medium text-ink-muted">索取日期</span>
              <input
                type="date"
                value={item.missing_requested_at ?? ''}
                onChange={e => onUpdateField(item.id, { missing_requested_at: e.target.value })}
                onBlur={onFlush}
                className="aw-input w-full h-8 px-2 aw-tabular"
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="block text-[11.5px] font-medium text-ink-muted">复核备注</span>
            <textarea
              rows={3}
              value={item.note ?? ''}
              placeholder="补充跟进进展或底稿复核说明…"
              onChange={e => onUpdateField(item.id, { note: e.target.value })}
              onBlur={onFlush}
              className="aw-input w-full px-2.5 py-2 resize-y leading-relaxed"
            />
          </label>
        </section>

        {/* Change History — Compact Timeline */}
        <section className="pt-3.5 border-t border-hairline space-y-2.5">
          <div className="flex items-center justify-between text-[11.5px] font-semibold text-ink-muted">
            <span className="flex items-center gap-1.5">
              <History size={13} />
              变更历史
            </span>
            <span className="aw-tabular font-normal text-ink-faint">{events.length} 条</span>
          </div>

          {events.length === 0 ? (
            <div className="text-[11.5px] text-ink-faint py-1">暂无变更记录</div>
          ) : (
            <ol className="relative pl-3.5 space-y-2.5 before:content-[''] before:absolute before:left-[4px] before:top-1.5 before:bottom-1.5 before:w-px before:bg-hairline">
              {events.map(ev => (
                <li key={ev.id} className="relative text-[11.5px]">
                  <span
                    className="absolute -left-[13px] top-1.5 w-[7px] h-[7px] rounded-full border border-surface bg-strong"
                    aria-hidden="true"
                  />
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-medium text-ink-secondary truncate">{ev.label}</span>
                    <span className="text-ink-faint aw-tabular shrink-0 text-[10.5px]">
                      {ev.created_at?.slice(0, 16)}
                    </span>
                  </div>
                  {(ev.old_value || ev.new_value) && (
                    <div className="mt-1 text-[11px] text-ink-muted break-words leading-snug">
                      <span className="line-through opacity-75">{ev.old_value || '空'}</span>
                      <span className="mx-1.5 text-ink-faint">→</span>
                      <span className="text-ink-secondary font-medium">{ev.new_value || '空'}</span>
                    </div>
                  )}
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </aside>
  );
};
