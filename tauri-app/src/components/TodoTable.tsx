import React from 'react';
import { Clock, ExternalLink, FileSpreadsheet, Inbox, User } from 'lucide-react';
import { STATUS_STYLE, TodoItem } from '../types/todo';

interface TodoTableProps {
  hotkey: string;
  items: TodoItem[];
  selectedId: number | null;
  checkedIds: Set<number>;
  onSelect: (id: number) => void;
  onToggleCheckAll: (checked: boolean) => void;
  onToggleCheckRow: (id: number, checked: boolean) => void;
  onJump: (id: number) => void;
  onGeneratePractice: () => void;
  practiceBusy: boolean;
}

export const TodoTable: React.FC<TodoTableProps> = ({
  hotkey,
  items,
  selectedId,
  checkedIds,
  onSelect,
  onToggleCheckAll,
  onToggleCheckRow,
  onJump,
  onGeneratePractice,
  practiceBusy,
}) => {
  const allChecked = items.length > 0 && checkedIds.size === items.length;

  if (items.length === 0) {
    return (
      <div className="flex-1 overflow-auto bg-surface flex items-center justify-center p-8">
        <div className="max-w-sm w-full text-center space-y-3.5 p-7 rounded-xl border border-hairline bg-inset/60">
          <div
            className="w-11 h-11 mx-auto rounded-lg border border-hairline bg-surface flex items-center justify-center text-ink-muted"
            style={{ boxShadow: 'var(--shadow-xs)' }}
          >
            <Inbox size={20} />
          </div>
          <div className="space-y-1.5">
            <div className="text-[13.5px] font-semibold text-ink">当前筛选下暂无未完成事项</div>
            <p className="text-[12px] text-ink-muted leading-relaxed">
              {hotkey ? (
                <>
                  在 Excel 或 WPS 选中单元格，按 <kbd className="aw-kbd">{hotkey}</kbd> 即可登记。原底稿全程只读，不会被改写。
                </>
              ) : (
                '请在「工具与数据」中启用登记热键，再到 Excel 或 WPS 中选中单元格。'
              )}
            </p>
          </div>
          <div className="pt-1">
            <button
              onClick={onGeneratePractice}
              disabled={practiceBusy}
              className="aw-btn mx-auto"
            >
              <FileSpreadsheet size={13.5} className="text-accent-text" />
              <span>{practiceBusy ? '正在生成练习底稿…' : '生成一份练习底稿试用'}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="aw-table-container flex-1 overflow-auto bg-surface min-w-0">
      <table className="w-full border-collapse text-left table-fixed">
        <thead className="sticky top-0 z-10 bg-inset border-b border-hairline text-[11.5px] font-semibold text-ink-muted select-none">
          <tr className="h-10">
            <th className="w-9 px-3 py-0">
              <input
                type="checkbox"
                checked={allChecked}
                onChange={e => onToggleCheckAll(e.target.checked)}
                className="w-3.5 h-3.5 align-middle cursor-pointer"
                aria-label="全选当前列表"
              />
            </th>
            <th className="aw-col-status w-[88px] px-2 py-0">状态</th>
            <th className="px-2.5 py-0">项目与程序内容</th>
            <th className="aw-col-coords w-[196px] px-2.5 py-0">底稿与单元格坐标</th>
            <th className="aw-col-owner w-[104px] px-2.5 py-0">负责人 / 等待</th>
            <th className="aw-col-action w-[72px] px-3 py-0 text-right">定位</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-hairline text-[12.5px]">
          {items.map(item => {
            const isSelected = selectedId === item.id;
            const st = STATUS_STYLE[item.status];
            const overdue = item.waiting_days != null && item.waiting_days >= 3;

            return (
              <tr
                key={item.id}
                onClick={() => onSelect(item.id)}
                className={`group cursor-pointer transition-colors ${
                  isSelected ? 'aw-row-selected' : 'hover:bg-subtle/75'
                }`}
              >
                <td
                  className="px-3 py-2.5 align-middle"
                  onClick={e => e.stopPropagation()}
                >
                  <input
                    type="checkbox"
                    checked={checkedIds.has(item.id)}
                    onChange={e => onToggleCheckRow(item.id, e.target.checked)}
                    className="w-3.5 h-3.5 align-middle cursor-pointer"
                    aria-label={`选择事项 #${item.id}`}
                  />
                </td>

                <td className="aw-col-status px-2 py-2.5 align-middle whitespace-nowrap">
                  <span
                    className="inline-flex items-center gap-1.5 px-2 py-[3px] rounded-[5px] border text-[11.5px] font-medium leading-none"
                    style={
                      st
                        ? {
                            backgroundColor: st.bg,
                            color: st.text,
                            borderColor: st.border,
                          }
                        : undefined
                    }
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: st?.dot || 'var(--text-muted)' }}
                    />
                    {item.status}
                  </span>
                </td>

                <td className="px-2.5 py-2.5 align-middle min-w-0">
                  <div
                    className="font-medium text-ink truncate text-[13px] leading-snug"
                    title={item.program_text || item.snapshot || undefined}
                  >
                    {item.program_text || item.snapshot || '（无文本快照）'}
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 min-w-0 text-[11.5px]">
                    <span className="inline-flex items-center px-1.5 py-[1px] rounded bg-subtle text-ink-secondary shrink-0 max-w-[140px] truncate text-[11px]">
                      {item.project || '未分类'}
                    </span>
                    {item.missing_info && (
                      <span
                        className="truncate text-ink-muted"
                        title={`缺失资料：${item.missing_info}`}
                      >
                        缺：{item.missing_info}
                      </span>
                    )}
                    {/* Inline owner/waiting fallback when table container narrows (<650px) */}
                    {(item.missing_owner || item.waiting_days != null) && (
                      <span className="aw-col-owner-inline items-center gap-1.5 ml-auto shrink-0 text-[11px] text-ink-muted aw-tabular">
                        {item.missing_owner && (
                          <span className="inline-flex items-center gap-0.5 text-ink-secondary">
                            <User size={10.5} className="opacity-70" />
                            {item.missing_owner}
                          </span>
                        )}
                        {item.waiting_days != null && (
                          <span
                            className="inline-flex items-center gap-0.5"
                            style={{
                              color: overdue ? 'var(--status-warn-text)' : 'var(--text-muted)',
                              fontWeight: overdue ? 600 : 400,
                            }}
                          >
                            <Clock size={10.5} />
                            {item.waiting_days}天
                          </span>
                        )}
                      </span>
                    )}
                  </div>
                </td>

                <td className="aw-col-coords px-2.5 py-2.5 align-middle">
                  <div
                    className="text-ink-secondary truncate text-[12px] leading-snug"
                    title={item.file_path || item.file_name}
                  >
                    {item.file_name || '—'}
                  </div>
                  <div className="mt-1 flex items-center min-w-0">
                    <span
                      className="aw-mono text-[11px] text-accent-text bg-accent-soft px-1.5 py-[1px] rounded truncate max-w-full leading-tight"
                      title={item.location_text || undefined}
                    >
                      {item.location_text || '—'}
                    </span>
                  </div>
                </td>

                <td className="aw-col-owner px-2.5 py-2.5 align-middle whitespace-nowrap">
                  <div className="text-[12px] text-ink-secondary truncate">
                    {item.missing_owner || <span className="text-ink-faint">未指派</span>}
                  </div>
                  {item.waiting_days != null ? (
                    <div
                      className="text-[11px] aw-tabular mt-0.5 inline-flex items-center gap-1"
                      style={{
                        color: overdue ? 'var(--status-warn-text)' : 'var(--text-muted)',
                        fontWeight: overdue ? 600 : 400,
                      }}
                    >
                      <Clock size={10.5} />
                      <span>等待 {item.waiting_days} 天</span>
                    </div>
                  ) : (
                    <div className="text-[11px] text-ink-faint mt-0.5">—</div>
                  )}
                </td>

                <td
                  className="aw-col-action px-3 py-2.5 align-middle text-right whitespace-nowrap"
                  onClick={e => e.stopPropagation()}
                >
                  <button
                    onClick={() => onJump(item.id)}
                    className={`inline-flex items-center justify-center gap-1 h-7 px-1.5 rounded-md border text-[12px] font-medium cursor-pointer transition ${
                      isSelected
                        ? 'border-accent-border bg-surface text-accent-text shadow-[var(--shadow-xs)] hover:border-accent'
                        : 'border-transparent bg-transparent text-ink-muted group-hover:border-strong group-hover:bg-surface group-hover:text-accent-text group-hover:shadow-[var(--shadow-xs)]'
                    }`}
                    title="跳转回原 Excel / WPS 单元格"
                  >
                    <ExternalLink size={12.5} />
                    <span>定位</span>
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};
