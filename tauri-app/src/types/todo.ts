export interface EngineInfo {
  host: string;
  port: number;
}

export interface Hotkey {
  keys: string;
  registered: boolean;
  error: string | null;
}

export interface TodoItem {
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

export interface ProjectInfo {
  name: string;
  archived: boolean;
  item_count: number;
}

export interface ItemEvent {
  id: number;
  label: string;
  old_value: string | null;
  new_value: string | null;
  created_at: string;
}

export type ThemeMode = 'light' | 'dark';

export const STATUSES = ['未完成', '等待资料', '进行中', '已完成'] as const;

export const STATUS_VIEW_LIST = [
  '未完成合计',
  '未完成',
  '等待资料',
  '进行中',
  '已完成',
  '全部',
] as const;

export interface StatusStyle {
  bg: string;
  text: string;
  border: string;
  dot: string;
}

export const STATUS_STYLE: Record<string, StatusStyle> = {
  未完成: {
    bg: 'var(--status-danger-bg)',
    text: 'var(--status-danger-text)',
    border: 'var(--status-danger-border)',
    dot: 'var(--status-danger-dot)',
  },
  等待资料: {
    bg: 'var(--status-warn-bg)',
    text: 'var(--status-warn-text)',
    border: 'var(--status-warn-border)',
    dot: 'var(--status-warn-dot)',
  },
  进行中: {
    bg: 'var(--status-info-bg)',
    text: 'var(--status-info-text)',
    border: 'var(--status-info-border)',
    dot: 'var(--status-info-dot)',
  },
  已完成: {
    bg: 'var(--status-ok-bg)',
    text: 'var(--status-ok-text)',
    border: 'var(--status-ok-border)',
    dot: 'var(--status-ok-dot)',
  },
};
