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
          className="fixed inset-0 flex items-center justify-center p-4 z-50"
          style={{ backgroundColor: 'var(--backdrop)' }}
          onClick={onCloseMismatch}
        >
          <div
            className="max-w-md w-full rounded-lg bg-surface border border-hairline p-5 space-y-3.5"
            style={{ boxShadow: 'var(--shadow-modal)' }}
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <AlertTriangle size={16} style={{ color: 'var(--status-warn-dot)' }} />
                <h3 className="text-[14px] font-semibold text-ink">
                  单元格内容已变化，确认继续定位？
                </h3>
              </div>
              <button onClick={onCloseMismatch} className="aw-btn aw-btn-ghost w-7 h-7 px-0">
                <X size={14} />
              </button>
            </div>
            <p className="text-[12.5px] text-ink-secondary">{mismatchDialog.message}</p>
            <div className="p-3 rounded-md bg-inset border border-hairline space-y-1.5 text-[12px]">
              <div className="text-ink-muted">
                登记时快照：<span className="text-ink">{mismatchDialog.expected || '（空）'}</span>
              </div>
              <div className="text-ink-muted">
                当前单元格：
                <span style={{ color: 'var(--status-warn-text)' }} className="font-medium">
                  {mismatchDialog.actual || '（空）'}
                </span>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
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
          className="fixed inset-0 flex items-center justify-center p-4 z-50"
          style={{ backgroundColor: 'var(--backdrop)' }}
          onClick={onCloseMissingFile}
        >
          <div
            className="max-w-md w-full rounded-lg bg-surface border border-hairline p-5 space-y-3.5"
            style={{ boxShadow: 'var(--shadow-modal)' }}
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <AlertTriangle size={16} style={{ color: 'var(--status-danger-dot)' }} />
                <h3 className="text-[14px] font-semibold text-ink">未找到原底稿文件</h3>
              </div>
              <button onClick={onCloseMissingFile} className="aw-btn aw-btn-ghost w-7 h-7 px-0">
                <X size={14} />
              </button>
            </div>
            <p className="text-[12.5px] text-ink-secondary">{missingFileDialog.detail}</p>
            <div className="p-3 rounded-md bg-inset border border-hairline space-y-1 text-[12px]">
              <div className="font-medium text-ink">{missingFileDialog.fileName}</div>
              {missingFileDialog.filePath && (
                <div className="aw-mono text-[11.5px] text-ink-muted break-all">
                  {missingFileDialog.filePath}
                </div>
              )}
            </div>
            <p className="text-[12px] text-ink-muted leading-relaxed">
              若底稿已移动或重命名，可重新选择新路径关联，系统将自动尝试定位原单元格。
            </p>
            <div className="flex justify-end gap-2 pt-1">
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
          className="fixed inset-0 flex items-center justify-center p-4 z-50"
          style={{ backgroundColor: 'var(--backdrop)' }}
          onClick={onCloseToolsModal}
        >
          <div
            className="max-w-lg w-full max-h-full overflow-y-auto rounded-lg bg-surface border border-hairline p-5 space-y-4"
            style={{ boxShadow: 'var(--shadow-modal)' }}
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[14px] font-semibold text-ink flex items-center gap-2">
                <Settings size={15} className="text-accent-text" />
                <span>工具与本地数据管理</span>
              </h3>
              <button onClick={onCloseToolsModal} className="aw-btn aw-btn-ghost w-7 h-7 px-0">
                <X size={15} />
              </button>
            </div>

            <HotkeySettings current={hotkey} onChange={onHotkey} />

            {/* Quick Maintenance Actions */}
            <div className="grid grid-cols-3 gap-2">
              <button
                onClick={onGeneratePractice}
                disabled={practiceBusy}
                className="p-2.5 rounded-md border border-hairline bg-inset hover:bg-subtle text-left cursor-pointer transition disabled:opacity-50"
              >
                <FileSpreadsheet size={15} className="text-accent-text mb-1.5" />
                <div className="text-[12.5px] font-medium text-ink">
                  {practiceBusy ? '正在生成…' : '生成练习底稿'}
                </div>
                <div className="text-[11px] text-ink-muted mt-0.5">快速演练热键定位</div>
              </button>

              <button
                onClick={() => onBackup(true)}
                className="p-2.5 rounded-md border border-hairline bg-inset hover:bg-subtle text-left cursor-pointer transition"
              >
                <Shield size={15} style={{ color: 'var(--status-ok-text)' }} className="mb-1.5" />
                <div className="text-[12.5px] font-medium text-ink">DPAPI 加密备份</div>
                <div className="text-[11px] text-ink-muted mt-0.5">本机凭据加密导出</div>
              </button>

              <button
                onClick={() => onBackup(false)}
                className="p-2.5 rounded-md border border-hairline bg-inset hover:bg-subtle text-left cursor-pointer transition"
              >
                <Database size={15} className="text-ink-muted mb-1.5" />
                <div className="text-[12.5px] font-medium text-ink">SQLite 原库备份</div>
                <div className="text-[11px] text-ink-muted mt-0.5">导出通用 .sqlite</div>
              </button>
            </div>

            {/* Data Directory Info */}
            <div className="p-3.5 rounded-md bg-inset border border-hairline space-y-2 text-[12px]">
              <div>
                <span className="text-ink-muted text-[11.5px]">当前数据目录</span>
                <div className="aw-mono text-accent-text break-all mt-0.5">{dataDir || '—'}</div>
              </div>
              {defaultDataDir && defaultDataDir !== dataDir && (
                <div>
                  <span className="text-ink-muted text-[11.5px]">系统默认目录</span>
                  <div className="aw-mono text-ink-secondary break-all mt-0.5">{defaultDataDir}</div>
                </div>
              )}
              <div className="text-ink-muted pt-1 aw-tabular text-[11.5px]">
                本地库 <code className="aw-mono text-ink-secondary">data.db</code> 大小：
                {(dbSizeBytes / 1024).toFixed(1)} KB（纯本地存储，不上传任何底稿内容）
              </div>
            </div>

            <p className="text-[11.5px] text-ink-muted leading-relaxed">
              迁移会将当前 <code className="aw-mono">data.db</code>、<code className="aw-mono">config.json</code> 和备份复制到目标目录，并保留原目录作为备份。若目标目录已有数据库，将直接切换而不会覆盖。
            </p>

            {dataDirResult && (
              <div
                className="p-3 rounded-md border text-[12px] space-y-2"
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

            <div className="flex items-center justify-between pt-1">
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
