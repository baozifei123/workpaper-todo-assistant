import React from 'react';
import {
  Clock,
  Crosshair,
  Folder,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Sun,
} from 'lucide-react';
import {
  ProjectInfo,
  STATUS_STYLE,
  STATUS_VIEW_LIST,
  ThemeMode,
} from '../types/todo';

interface SidebarProps {
  hotkey: string;
  collapsed: boolean;
  onToggleCollapse: () => void;
  statusFilter: string;
  agingDays: number | null;
  unassignedOnly: boolean;
  counts: Record<string, number>;
  projects: ProjectInfo[];
  projectFilter: string;
  includeArchived: boolean;
  theme: ThemeMode;
  onSelectStatus: (st: string) => void;
  onSelectAging: () => void;
  onSelectUnassigned: () => void;
  onSelectProject: (name: string) => void;
  onToggleArchived: (val: boolean) => void;
  onToggleTheme: () => void;
  onOpenToolsModal: () => void;
}

const BrandMark: React.FC = () => (
  <div
    className="w-7 h-7 rounded-[7px] shrink-0 flex items-center justify-center"
    style={{
      backgroundColor: 'var(--accent)',
      color: 'var(--accent-fg)',
      boxShadow: 'var(--shadow-btn-primary)',
    }}
    aria-hidden="true"
  >
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none">
      <rect x="2" y="2" width="12" height="12" rx="2.2" stroke="currentColor" strokeWidth="1.4" />
      <path d="M4.8 5.8h6.4M4.8 8.6h4.2M4.8 11.2h2.6" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
      <circle cx="11.3" cy="10.8" r="1.45" fill="currentColor" />
    </svg>
  </div>
);

export const Sidebar: React.FC<SidebarProps> = ({
  hotkey,
  collapsed,
  onToggleCollapse,
  statusFilter,
  agingDays,
  unassignedOnly,
  counts,
  projects,
  projectFilter,
  includeArchived,
  theme,
  onSelectStatus,
  onSelectAging,
  onSelectUnassigned,
  onSelectProject,
  onToggleArchived,
  onToggleTheme,
  onOpenToolsModal,
}) => {
  if (collapsed) {
    return (
      <aside className="w-[52px] shrink-0 border-r border-hairline bg-sidebar flex flex-col items-center select-none">
        <div className="h-12 w-full border-b border-hairline flex items-center justify-center">
          <BrandMark />
        </div>

        <div className="flex-1 w-full py-2.5 flex flex-col items-center gap-1.5">
          <button
            onClick={onToggleCollapse}
            className="aw-btn aw-btn-ghost w-8 h-8 px-0"
            title="展开侧边栏"
          >
            <PanelLeftOpen size={15} />
          </button>
          <div className="w-6 border-t border-hairline my-1" />
          <button
            onClick={onSelectAging}
            className={`w-8 h-8 rounded-md flex items-center justify-center cursor-pointer transition ${
              agingDays === 3
                ? 'aw-nav-active'
                : 'text-ink-muted hover:bg-hover hover:text-ink'
            }`}
            title="等待资料 ≥ 3 天"
          >
            <Clock size={15} />
          </button>
          <button
            onClick={onSelectUnassigned}
            className={`w-8 h-8 rounded-md flex items-center justify-center cursor-pointer transition ${
              unassignedOnly
                ? 'aw-nav-active'
                : 'text-ink-muted hover:bg-hover hover:text-ink'
            }`}
            title="未指派负责人"
          >
            <Crosshair size={15} />
          </button>
        </div>

        <div className="w-full py-1.5 border-t border-hairline flex flex-col items-center gap-1">
          <button
            onClick={onToggleTheme}
            className="aw-btn aw-btn-ghost w-8 h-7 px-0"
            title={theme === 'light' ? '切换暗色主题' : '切换浅色主题'}
          >
            {theme === 'light' ? <Moon size={14} /> : <Sun size={14} />}
          </button>
          <button
            onClick={onOpenToolsModal}
            className="aw-btn aw-btn-ghost w-8 h-7 px-0"
            title="工具与数据设置"
          >
            <Settings size={14} />
          </button>
        </div>
      </aside>
    );
  }

  const visibleProjects = projects.filter(p => includeArchived || !p.archived);

  return (
    <aside className="w-[216px] shrink-0 border-r border-hairline bg-sidebar flex flex-col select-none">
      {/* Brand Header — aligned to TopToolbar h-12 */}
      <div className="h-12 px-3 border-b border-hairline flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <BrandMark />
          <div className="min-w-0">
            <div className="text-[13px] font-semibold text-ink truncate leading-tight tracking-[-0.01em]">
              底稿未完成助手
            </div>
            <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
              <span className="text-[10.5px] text-ink-muted shrink-0">只读追踪</span>
              {hotkey ? (
                <kbd className="aw-kbd truncate">{hotkey}</kbd>
              ) : (
                <span className="text-[10.5px] truncate" style={{ color: 'var(--status-warn-text)' }}>
                  未设热键
                </span>
              )}
            </div>
          </div>
        </div>
        <button
          onClick={onToggleCollapse}
          className="aw-btn aw-btn-ghost w-7 h-7 px-0 shrink-0"
          title="收起侧边栏"
        >
          <PanelLeftClose size={14} />
        </button>
      </div>

      {/* Status Views */}
      <div className="px-2.5 py-2.5 space-y-0.5">
        <div className="px-2 pb-1 text-[11px] font-semibold text-ink-faint">
          状态视图
        </div>
        {STATUS_VIEW_LIST.map(st => {
          const active = statusFilter === st && !agingDays && !unassignedOnly;
          const dotColor = STATUS_STYLE[st]?.dot;
          const count = counts[st] ?? 0;
          return (
            <button
              key={st}
              onClick={() => onSelectStatus(st)}
              className={`w-full h-[30px] flex items-center justify-between px-2.5 rounded-md text-[12.5px] cursor-pointer transition ${
                active
                  ? 'aw-nav-active'
                  : 'text-ink-secondary hover:bg-hover hover:text-ink'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{
                    backgroundColor: dotColor || (active ? 'var(--accent-text)' : 'var(--text-faint)'),
                  }}
                />
                <span className="truncate">{st}</span>
              </span>
              <span
                className={`text-[11px] aw-tabular px-1.5 py-0.5 rounded min-w-[22px] text-center leading-none ${
                  active
                    ? 'bg-surface/80 text-accent-text font-semibold'
                    : count > 0
                      ? 'text-ink-muted'
                      : 'text-ink-faint'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Quick Risk Filters */}
      <div className="px-2.5 py-2.5 border-t border-hairline space-y-0.5">
        <div className="px-2 pb-1 text-[11px] font-semibold text-ink-faint">
          风险筛查
        </div>
        <button
          onClick={onSelectAging}
          className={`w-full h-[30px] flex items-center gap-2 px-2.5 rounded-md text-[12.5px] cursor-pointer transition ${
            agingDays === 3
              ? 'aw-nav-active'
              : 'text-ink-secondary hover:bg-hover hover:text-ink'
          }`}
        >
          <Clock
            size={13.5}
            className="shrink-0"
            style={{ color: agingDays === 3 ? 'var(--status-warn-dot)' : 'var(--text-muted)' }}
          />
          <span className="truncate">等待资料 &ge; 3 天</span>
        </button>
        <button
          onClick={onSelectUnassigned}
          className={`w-full h-[30px] flex items-center gap-2 px-2.5 rounded-md text-[12.5px] cursor-pointer transition ${
            unassignedOnly
              ? 'aw-nav-active'
              : 'text-ink-secondary hover:bg-hover hover:text-ink'
          }`}
        >
          <Crosshair
            size={13.5}
            className="shrink-0"
            style={{ color: unassignedOnly ? 'var(--status-danger-dot)' : 'var(--text-muted)' }}
          />
          <span className="truncate">未指派负责人</span>
        </button>
      </div>

      {/* Projects */}
      <div className="flex-1 min-h-0 flex flex-col border-t border-hairline">
        <div className="px-4 pt-2.5 pb-1.5 flex items-center justify-between">
          <span className="text-[11px] font-semibold text-ink-faint">
            审计项目
          </span>
          <label className="flex items-center gap-1.5 text-[11px] text-ink-muted cursor-pointer hover:text-ink-secondary">
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={e => onToggleArchived(e.target.checked)}
              className="w-3.5 h-3.5 rounded"
            />
            含归档
          </label>
        </div>

        <div className="flex-1 overflow-y-auto px-2.5 pb-2.5 space-y-0.5">
          <button
            onClick={() => onSelectProject('')}
            className={`w-full h-[30px] flex items-center justify-between px-2.5 rounded-md text-[12.5px] cursor-pointer transition ${
              projectFilter === ''
                ? 'aw-nav-active'
                : 'text-ink-secondary hover:bg-hover hover:text-ink'
            }`}
          >
            <span className="flex items-center gap-2 truncate">
              <Folder size={13} className="shrink-0 opacity-75" />
              <span className="truncate">全部活跃项目</span>
            </span>
            <span
              className={`text-[11px] aw-tabular px-1.5 py-0.5 rounded leading-none ${
                projectFilter === ''
                  ? 'bg-surface/80 text-accent-text font-semibold'
                  : 'text-ink-muted'
              }`}
            >
              {visibleProjects.length}
            </span>
          </button>

          {visibleProjects.map(p => {
            const active = projectFilter === p.name;
            return (
              <button
                key={p.name}
                onClick={() => onSelectProject(p.name)}
                className={`w-full h-[30px] flex items-center justify-between px-2.5 rounded-md text-[12.5px] cursor-pointer transition ${
                  active
                    ? 'aw-nav-active'
                    : 'text-ink-secondary hover:bg-hover hover:text-ink'
                }`}
                title={p.name}
              >
                <span className="truncate flex items-center gap-1.5 min-w-0">
                  {p.archived && (
                    <span className="text-[10px] px-1 py-0.2 rounded bg-subtle border border-hairline text-ink-muted shrink-0">
                      归档
                    </span>
                  )}
                  <span className="truncate">{p.name}</span>
                </span>
                <span
                  className={`text-[11px] aw-tabular ml-2 shrink-0 px-1.5 py-0.5 rounded leading-none ${
                    active ? 'bg-surface/80 text-accent-text font-semibold' : 'text-ink-muted'
                  }`}
                >
                  {p.item_count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Unified h-9 Utility Footer — seamlessly aligns with main workspace status bar */}
      <div className="h-9 px-2 border-t border-hairline flex items-center justify-between gap-1 shrink-0">
        <button
          onClick={onOpenToolsModal}
          className="aw-btn aw-btn-ghost flex-1 justify-start h-7 px-2 text-[12px]"
          title="热键、练习底稿、加密备份与数据目录设置"
        >
          <Settings size={13.5} />
          <span>工具与数据</span>
        </button>
        <button
          onClick={onToggleTheme}
          className="aw-btn aw-btn-ghost h-7 px-2 text-[12px] shrink-0"
          title={theme === 'light' ? '切换到暗色主题' : '切换到浅色主题'}
        >
          {theme === 'light' ? <Moon size={13.5} /> : <Sun size={13.5} />}
          <span>{theme === 'light' ? '暗色' : '浅色'}</span>
        </button>
      </div>
    </aside>
  );
};
