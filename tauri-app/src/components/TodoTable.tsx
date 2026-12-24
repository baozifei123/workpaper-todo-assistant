import React from 'react';
import { ExternalLink, FileSpreadsheet, Inbox } from 'lucide-react';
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
        <div className="max-w-sm text-center space-y-3">
          <div className="w-11 h-11 mx-auto rounded-lg border border-hairline bg-subtle flex items-center justify-center text-ink-muted">
            <Inbox size={20} />
          </div>
          <div className="space-y-1">
            <div className="text-[13.5px] font-semibold text-ink">当前筛选下暂无未完成事项</div>
            <p className="text-[12px] text-ink-muted leading-relaxed">
              {hotkey ? <>在 Excel 或 WPS 选中单元格，按 <kbd className="aw-kbd">{hotkey}</kbd> 登记。原底稿不会被改写。</>
                : '请在「工具与数据」中启用登记热键，再到 Excel 或 WPS 中选中单元格。'}
            </p>
          </div>
          <div className="pt-1">
            <button
              onClick={onGeneratePractice}
              disabled={practiceBusy}
              className="aw-btn mx-auto"
            >
              <FileSpreadsheet size={13.5} />
              <span>{practiceBusy ? '正在生成练习底稿…' : '生成一份练习底稿试用'}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-auto bg-surface min-w-0">
      <table className="w-full border-collapse text-left">
        <thead className="sticky top-0 z-10 bg-subtle border-b border-hairline text-[11.5px] font-semibold text-ink-muted select-none">
          <tr>
            <th className="w-9 px-3 py-2">
              <input
                type="checkbox"
                checked={allChecked}
                onChange={e => onToggleCheckAll(e.target.checked)}
                className="w-3.5 h-3.5 align-middle cursor-pointer"
                aria-label="全选当前列表"
              />
            </th>
            <th className="w-[96px] px-2 py-2">状态</th>
            <th className="px-2.5 py-2">项目与程序内容</th>
            <th className="w-[230px] px-2.5 py-2">底稿与单元格坐标</th>
            <th className="w-[122px] px-2.5 py-2">负责人 / 等待</th>
            <th className="w-[84px] px-3 py-2 text-right">定位</th>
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
                  isSelected ? 'bg-active/85' : 'hover:bg-subtle/75'
                }`}
              >
                <td
                  className="px-3 py-2 align-middle"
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

                <td className="px-2 py-2 align-middle whitespace-nowrap">
                  <span
                    className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[11.5px] font-medium"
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

                <td className="px-2.5 py-2 align-middle max-w-[380px]">
                  <div className="font-medium text-ink truncate leading-snug">
                    {item.program_text || item.snapshot || '（无文本快照）'}
                  </div>
                  <div className="text-[11.5px] text-ink-muted truncate mt-0.5 flex items-center gap-1.5">
                    <span className="truncate">{item.project || '未分类项目'}</span>
                    {item.missing_info && (
                      <>
                        <span className="text-ink-faint">·</span>
                        <span className="truncate text-ink-secondary">
                          缺：{item.missing_info}
                        </span>
                      </>
                    )}
                  </div>
                </td>

                <td className="px-2.5 py-2 align-middle max-w-[230px]">
                  <div
                    className="text-ink-secondary truncate text-[12px] leading-snug"
                    title={item.file_path}
                  >
                    {item.file_name || '—'}
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5">
                    <span className="aw-mono text-[11.5px] text-accent-text truncate">
                      {item.location_text || '—'}
                    </span>
                  </div>
                </td>

                <td className="px-2.5 py-2 align-middle whitespace-nowrap">
                  <div className="text-[12px] text-ink-secondary truncate">
                    {item.missing_owner || '—'}
                  </div>
                  {item.waiting_days != null && (
                    <div
                      className="text-[11.5px] aw-tabular mt-0.5"
                      style={{
                        color: overdue ? 'var(--status-warn-text)' : 'var(--text-muted)',
                        fontWeight: overdue ? 600 : 400,
                      }}
                    >
                      等待 {item.waiting_days} 天
                    </div>
                  )}
                </td>

                <td
                  className="px-3 py-2 align-middle text-right whitespace-nowrap"
                  onClick={e => e.stopPropagation()}
                >
                  <button
                    onClick={() => onJump(item.id)}
                    className="aw-btn h-7 px-2.5 text-[12px] hover:border-accent hover:text-accent-text"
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
