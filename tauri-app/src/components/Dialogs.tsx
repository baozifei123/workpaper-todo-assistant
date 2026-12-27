import { HotkeySettings } from './HotkeySettings';
import type { Hotkey } from '../types/todo';
import React from 'react';
import {
  AlertTriangle,
  Database,
  FileSpreadsheet,
  FolderOpen,
  Link2,
  Settings,
  Shield,
  X,
} from 'lucide-react';

interface MismatchDialogState {
  itemId: number;
  expected: string;
  actual: string;
  message: string;
}

interface MissingFileDialogState {
  itemId: number;
  fileName: string;
  filePath: string;
  detail: string;
}

interface DataDirResultState {
  message: string;
  restartRequired: boolean;
  error?: boolean;
}

interface DialogsProps {
  hotkey: Hotkey;
  onHotkey: (value: Hotkey) => void;
  mismatchDialog: MismatchDialogState | null;
  onCloseMismatch: () => void;
  onConfirmMismatchJump: (itemId: number) => void;

  missingFileDialog: MissingFileDialogState | null;
  onCloseMissingFile: () => void;
  onRelinkMissingFile: (itemId: number) => void;

  toolsModalOpen: boolean;
  onCloseToolsModal: () => void;
  dataDir: string;
  defaultDataDir: string;
  dbSizeBytes: number;
  practiceBusy: boolean;
  dataDirBusy: boolean;
  dataDirResult: DataDirResultState | null;
  onGeneratePractice: () => void;
  onBackup: (encryptDpapi: boolean) => void;
  onOpenDataDir: () => void;
  onMigrateDataDir: () => void;
  onQuitApp: () => void;
}

export const Dialogs: React.FC<DialogsProps> = ({
  hotkey,
  onHotkey,
  mismatchDialog,
  onCloseMismatch,
  onConfirmMismatchJump,
  missingFileDialog,
  onCloseMissingFile,
  onRelinkMissingFile,
  toolsModalOpen,
  onCloseToolsModal,
  dataDir,
  defaultDataDir,
  dbSizeBytes,
  practiceBusy,
  dataDirBusy,
  dataDirResult,
  onGeneratePractice,
  onBackup,
  onOpenDataDir,
  onMigrateDataDir,
  onQuitApp,
}) => {
  return (
    <>
      {/* Content Mismatch Confirmation Modal */}
      {mismatchDialog && (
        <div
          className="fixed inset-0 flex items-center justify-center p-4 z-50 backdrop-blur-[2px]"
          style={{ backgroundColor: 'var(--backdrop)' }}
          onClick={onCloseMismatch}
        >
          <div
            className="max-w-md w-full rounded-xl bg-surface border border-hairline overflow-hidden"
            style={{ boxShadow: 'var(--shadow-modal)' }}
            onClick={e => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-hairline flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className="w-8 h-8 rounded-lg border flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: 'var(--status-warn-bg)',
                    borderColor: 'var(--status-warn-border)',
                    color: 'var(--status-warn-dot)',
                  }}
                >
                  <AlertTriangle size={16} />
                </div>
                <h3 className="text-[14px] font-semibold text-ink truncate">
                  单元格内容已变化，确认继续定位？
                </h3>
              </div>
              <button
                onClick={onCloseMismatch}
                className="aw-btn aw-btn-ghost w-7 h-7 px-0 shrink-0"
                aria-label="关闭"
              >
                <X size={14} />
              </button>
            </div>

            <div className="p-5 space-y-3.5">
              <p className="text-[12.5px] text-ink-secondary leading-relaxed">
                {mismatchDialog.message}
              </p>
              <div className="p-3 rounded-lg bg-inset border border-hairline space-y-2 text-[12px]">
                <div className="flex gap-2">
                  <span className="text-ink-muted shrink-0">登记时快照：</span>
                  <span className="text-ink break-words">{mismatchDialog.expected || '（空）'}</span>
                </div>
                <div className="border-t border-hairline pt-2 flex gap-2">
                  <span className="text-ink-muted shrink-0">当前单元格：</span>
                  <span
                    style={{ color: 'var(--status-warn-text)' }}
                    className="font-medium break-words"
                  >
                    {mismatchDialog.actual || '（空）'}
                  </span>
                </div>
              </div>
            </div>

            <div className="px-5 py-3 bg-inset border-t border-hairline flex justify-end gap-2">
              <button onClick={onCloseMismatch} className="aw-btn">
                取消
              </button>
              <button
                onClick={() => onConfirmMismatchJump(mismatchDialog.itemId)}
                className="aw-btn aw-btn-primary"
              >
                确认仍然定位
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Missing File Relink Modal */}
      {missingFileDialog && (
        <div
          className="fixed inset-0 flex items-center justify-center p-4 z-50 backdrop-blur-[2px]"
          style={{ backgroundColor: 'var(--backdrop)' }}
          onClick={onCloseMissingFile}
        >
          <div
            className="max-w-md w-full rounded-xl bg-surface border border-hairline overflow-hidden"
            style={{ boxShadow: 'var(--shadow-modal)' }}
            onClick={e => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 border-b border-hairline flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className="w-8 h-8 rounded-lg border flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: 'var(--status-danger-bg)',
                    borderColor: 'var(--status-danger-border)',
                    color: 'var(--status-danger-dot)',
                  }}
                >
                  <AlertTriangle size={16} />
                </div>
                <h3 className="text-[14px] font-semibold text-ink truncate">未找到原底稿文件</h3>
              </div>
              <button
                onClick={onCloseMissingFile}
                className="aw-btn aw-btn-ghost w-7 h-7 px-0 shrink-0"
                aria-label="关闭"
              >
                <X size={14} />
              </button>
            </div>

            <div className="p-5 space-y-3.5">
              <p className="text-[12.5px] text-ink-secondary leading-relaxed">
                {missingFileDialog.detail}
              </p>
              <div className="p-3 rounded-lg bg-inset border border-hairline space-y-1 text-[12px]">
                <div className="font-medium text-ink">{missingFileDialog.fileName}</div>
                {missingFileDialog.filePath && (
                  <div className="aw-mono text-[11.5px] text-ink-muted break-all select-text">
                    {missingFileDialog.filePath}
                  </div>
                )}
              </div>
              <p className="text-[12px] text-ink-muted leading-relaxed">
                若底稿已移动或重命名，可重新选择新路径关联，系统将自动尝试定位原单元格。
              </p>
            </div>

            <div className="px-5 py-3 bg-inset border-t border-hairline flex justify-end gap-2">
              <button onClick={onCloseMissingFile} className="aw-btn">
                取消
              </button>
              <button
                onClick={() => onRelinkMissingFile(missingFileDialog.itemId)}
                className="aw-btn aw-btn-primary"
              >
                <Link2 size={13.5} />
                <span>重新关联底稿</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Consolidated Tools & Data Directory Modal */}
      {toolsModalOpen && (
        <div
          className="fixed inset-0 flex items-center justify-center p-4 z-50 backdrop-blur-[2px]"
          style={{ backgroundColor: 'var(--backdrop)' }}
          onClick={onCloseToolsModal}
        >
          <div
            className="max-w-lg w-full max-h-[90vh] flex flex-col rounded-xl bg-surface border border-hairline overflow-hidden"
            style={{ boxShadow: 'var(--shadow-modal)' }}
            onClick={e => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-5 py-3.5 border-b border-hairline flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-accent-soft border border-accent-border flex items-center justify-center text-accent-text shrink-0">
                  <Settings size={15} />
                </div>
                <div>
                  <h3 className="text-[14px] font-semibold text-ink leading-tight">
                    工具与本地数据管理
                  </h3>
                  <p className="text-[11px] text-ink-muted mt-0.5">
                    全局热键、练习底稿、离线加密备份与数据目录迁移
                  </p>
                </div>
              </div>
              <button
                onClick={onCloseToolsModal}
                className="aw-btn aw-btn-ghost w-7 h-7 px-0 shrink-0"
                aria-label="关闭"
              >
                <X size={15} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              <HotkeySettings current={hotkey} onChange={onHotkey} />

              {/* Quick Maintenance Actions */}
              <div className="space-y-2">
                <div className="text-[11.5px] font-semibold text-ink-muted">快捷维护与备份</div>
                <div className="grid grid-cols-3 gap-2.5">
                  <button
                    onClick={onGeneratePractice}
                    disabled={practiceBusy}
                    className="p-3 rounded-lg border border-hairline bg-inset hover:bg-subtle hover:border-strong text-left cursor-pointer transition disabled:opacity-50"
                  >
                    <div className="w-7 h-7 rounded-md bg-accent-soft text-accent-text flex items-center justify-center mb-2">
                      <FileSpreadsheet size={14} />
                    </div>
                    <div className="text-[12.5px] font-medium text-ink leading-snug">
                      {practiceBusy ? '正在生成…' : '生成练习底稿'}
                    </div>
                    <div className="text-[11px] text-ink-muted mt-0.5">快速演练热键定位</div>
                  </button>

                  <button
                    onClick={() => onBackup(true)}
                    className="p-3 rounded-lg border border-hairline bg-inset hover:bg-subtle hover:border-strong text-left cursor-pointer transition"
                  >
                    <div
                      className="w-7 h-7 rounded-md flex items-center justify-center mb-2"
                      style={{
                        backgroundColor: 'var(--status-ok-bg)',
                        color: 'var(--status-ok-text)',
                      }}
                    >
                      <Shield size={14} />
                    </div>
                    <div className="text-[12.5px] font-medium text-ink leading-snug">DPAPI 加密备份</div>
                    <div className="text-[11px] text-ink-muted mt-0.5">本机凭据加密导出</div>
                  </button>

                  <button
                    onClick={() => onBackup(false)}
                    className="p-3 rounded-lg border border-hairline bg-inset hover:bg-subtle hover:border-strong text-left cursor-pointer transition"
                  >
                    <div className="w-7 h-7 rounded-md bg-subtle text-ink-secondary flex items-center justify-center mb-2">
                      <Database size={14} />
                    </div>
                    <div className="text-[12.5px] font-medium text-ink leading-snug">SQLite 原库备份</div>
                    <div className="text-[11px] text-ink-muted mt-0.5">导出通用 .sqlite</div>
                  </button>
                </div>
              </div>

              {/* Data Directory Info */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11.5px] font-semibold text-ink-muted">本地数据存储</span>
                  <span className="text-[11px] text-ink-muted aw-tabular">
                    <code className="aw-mono text-ink-secondary">data.db</code> {(dbSizeBytes / 1024).toFixed(1)} KB
                  </span>
                </div>
                <div className="p-3.5 rounded-lg bg-inset border border-hairline space-y-2 text-[12px]">
                  <div>
                    <span className="text-ink-muted text-[11px]">当前数据目录</span>
                    <div className="aw-mono text-[11.5px] text-accent-text break-all mt-0.5 select-text">
                      {dataDir || '—'}
                    </div>
                  </div>
                  {defaultDataDir && defaultDataDir !== dataDir && (
                    <div className="pt-1.5 border-t border-hairline">
                      <span className="text-ink-muted text-[11px]">系统默认目录</span>
                      <div className="aw-mono text-[11.5px] text-ink-secondary break-all mt-0.5 select-text">
                        {defaultDataDir}
                      </div>
                    </div>
                  )}
                  <div className="text-ink-muted pt-1.5 border-t border-hairline text-[11px] leading-relaxed">
                    纯本地存储，不上传任何底稿内容。迁移时复制 <code className="aw-mono">data.db</code>、<code className="aw-mono">config.json</code> 与备份并保留原目录；若目标已有库则直接切换不覆盖。
                  </div>
                </div>
              </div>

              {dataDirResult && (
                <div
                  className="p-3 rounded-lg border text-[12px] space-y-2"
                  style={
                    dataDirResult.error
                      ? {
                          backgroundColor: 'var(--status-danger-bg)',
                          borderColor: 'var(--status-danger-border)',
                          color: 'var(--status-danger-text)',
                        }
                      : {
                          backgroundColor: 'var(--status-ok-bg)',
                          borderColor: 'var(--status-ok-border)',
                          color: 'var(--status-ok-text)',
                        }
                  }
                >
                  <div>{dataDirResult.message}</div>
                  {dataDirResult.restartRequired && (
                    <button onClick={onQuitApp} className="aw-btn aw-btn-primary h-7 text-[12px]">
                      立即退出以便重启
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-5 py-3 bg-inset border-t border-hairline flex items-center justify-between gap-2 shrink-0">
              <button onClick={onOpenDataDir} className="aw-btn">
                <FolderOpen size={13.5} />
                <span>打开当前目录</span>
              </button>
              <div className="flex items-center gap-2">
                <button onClick={onCloseToolsModal} className="aw-btn">
                  关闭
                </button>
                <button
                  onClick={onMigrateDataDir}
                  disabled={dataDirBusy}
                  className="aw-btn aw-btn-primary"
                >
                  {dataDirBusy ? '正在迁移…' : '选择新目录并迁移'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
