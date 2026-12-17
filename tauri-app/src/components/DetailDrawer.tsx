import React, { useEffect, useState } from 'react';
import {
  ExternalLink,
  History,
  Link2,
  Trash2,
  X,
} from 'lucide-react';
import { ItemEvent, STATUSES, TodoItem } from '../types/todo';

interface DetailDrawerProps {
  item: TodoItem;
  events: ItemEvent[];
  width: number;
  onResizeStart: (e: React.MouseEvent) => void;
  onClose: () => void;
  onDelete: (id: number) => Promise<void>;
  onJump: (id: number) => void;
  onRelink: (id: number) => void;
  onUpdateField: (id: number, patch: Partial<TodoItem>) => void;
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
}) => {
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setConfirmDelete(false);
  }, [item.id]);

  return (
    <aside
      style={{ width }}
      className="relative shrink-0 border-l border-hairline bg-surface flex flex-col min-h-0"
    >
      {/* Left Resize Handle */}
      <div
        onMouseDown={onResizeStart}
        className="absolute left-0 top-0 bottom-0 w-1.5 -translate-x-1/2 cursor-col-resize z-20 hover:bg-accent/30 transition-colors"
        title="拖动调整详情栏宽度"
      />

      {/* Drawer Header */}
      <div className="h-11 px-4 border-b border-hairline flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="text-[13px] font-semibold text-ink aw-tabular">
            事项 #{item.id}
          </h2>
          {item.source_name && (
            <span className="px-1.5 py-0.5 rounded text-[11px] bg-subtle border border-hairline text-ink-muted truncate">
              {item.source_name}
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
            >
              <Trash2 size={14} />
            </button>
          )}
          <button
            onClick={onClose}
            className="aw-btn aw-btn-ghost w-7 h-7 px-0"
            title="关闭详情栏 (Esc)"
          >
            <X size={15} />
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Source & Location Card */}
        <section className="p-3 rounded-lg bg-inset border border-hairline space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-ink-muted">底稿坐标</span>
            <span className="aw-mono text-[12px] font-medium text-accent-text truncate">
              {item.location_text || '—'}
            </span>
          </div>
          <div className="text-[11.5px] text-ink-muted break-all leading-relaxed">
            {item.file_path || item.file_name || '—'}
          </div>
          <div className="pt-1 flex items-center gap-2">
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
        <section className="space-y-3">
          <label className="block space-y-1">
            <span className="block text-[11.5px] font-medium text-ink-muted">状态</span>
            <select
              value={item.status}
              onChange={e => onUpdateField(item.id, { status: e.target.value })}
              className="aw-input w-full h-8 px-2.5"
            >
              {STATUSES.map(st => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1">
            <span className="block text-[11.5px] font-medium text-ink-muted">缺失资料说明</span>
            <input
              defaultValue={item.missing_info}
              key={`mi-${item.id}-${item.updated_at}`}
              placeholder="例如：银行对账单盖章扫描件、合同附件…"
              onBlur={e =>
                e.target.value !== item.missing_info &&
                onUpdateField(item.id, { missing_info: e.target.value })
              }
              className="aw-input w-full h-8 px-2.5"
            />
          </label>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="block space-y-1">
              <span className="block text-[11.5px] font-medium text-ink-muted">负责人</span>
              <input
                defaultValue={item.missing_owner}
                key={`mo-${item.id}-${item.updated_at}`}
                placeholder="姓名"
                onBlur={e =>
                  e.target.value !== item.missing_owner &&
                  onUpdateField(item.id, { missing_owner: e.target.value })
                }
                className="aw-input w-full h-8 px-2.5"
              />
            </label>
            <label className="block space-y-1">
              <span className="block text-[11.5px] font-medium text-ink-muted">索取日期</span>
              <input
                type="date"
                defaultValue={item.missing_requested_at}
                key={`mr-${item.id}-${item.updated_at}`}
                onBlur={e =>
                  e.target.value !== item.missing_requested_at &&
                  onUpdateField(item.id, { missing_requested_at: e.target.value })
                }
                className="aw-input w-full h-8 px-2 aw-tabular"
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="block text-[11.5px] font-medium text-ink-muted">备注</span>
            <textarea
              rows={3}
              defaultValue={item.note}
              key={`nt-${item.id}-${item.updated_at}`}
              placeholder="补充跟进进展或底稿复核说明…"
              onBlur={e =>
                e.target.value !== item.note &&
                onUpdateField(item.id, { note: e.target.value })
              }
              className="aw-input w-full px-2.5 py-2 resize-y"
            />
          </label>
        </section>

        {/* Change History */}
        <section className="pt-3 border-t border-hairline space-y-2">
          <div className="flex items-center justify-between text-[11.5px] font-semibold text-ink-muted">
            <span className="flex items-center gap-1.5">
              <History size={13} />
              变更历史
            </span>
            <span className="aw-tabular">{events.length} 条</span>
          </div>

          {events.length === 0 ? (
            <div className="text-[11.5px] text-ink-faint py-2">暂无变更记录</div>
          ) : (
            <ul className="space-y-1.5">
              {events.map(ev => (
                <li
                  key={ev.id}
                  className="px-2.5 py-2 rounded-md bg-inset border border-hairline text-[11.5px]"
                >
                  <div className="flex items-center justify-between gap-2 text-ink-secondary">
                    <span className="font-medium truncate">{ev.label}</span>
                    <span className="text-ink-faint aw-tabular shrink-0 text-[11px]">
                      {ev.created_at?.slice(0, 16)}
                    </span>
                  </div>
                  {(ev.old_value || ev.new_value) && (
                    <div className="text-ink-muted mt-1 truncate">
                      {ev.old_value || '空'} → {ev.new_value || '空'}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </aside>
  );
};
