import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Download,
  FileCode2,
  FileSpreadsheet,
  FileText,
  FolderInput,
  PlusCircle,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';

interface TopToolbarProps {
  hotkey: string;
  keyword: string;
  onKeywordChange: (val: string) => void;
  captureProject: string;
  onCaptureProjectChange: (val: string) => void;
  onCapture: () => void;
  onExport: (format: 'xlsx' | 'html' | 'csv') => void;
  onRefresh: () => void;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
}

export const TopToolbar: React.FC<TopToolbarProps> = ({
  hotkey,
  keyword,
  onKeywordChange,
  captureProject,
  onCaptureProjectChange,
  onCapture,
  onExport,
  onRefresh,
  searchInputRef,
}) => {
  const [exportOpen, setExportOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!exportOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportOpen(false);
      }
    };
    window.addEventListener('mousedown', handleClickOutside);
    return () => window.removeEventListener('mousedown', handleClickOutside);
  }, [exportOpen]);

  return (
    <header className="h-12 shrink-0 px-3.5 border-b border-hairline bg-surface flex items-center gap-2">
      {/* Search Input */}
      <div className="relative flex-1 min-w-[200px] max-w-[460px]">
        <Search
          size={14}
          className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-faint pointer-events-none"
        />
        <input
          ref={searchInputRef}
          value={keyword}
          onChange={e => onKeywordChange(e.target.value)}
          placeholder="搜索底稿名、单元格、程序内容、缺失资料、负责人…"
          className="aw-input w-full h-[30px] pl-8 pr-7"
        />
        {keyword ? (
          <button
            onClick={() => onKeywordChange('')}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-ink-muted hover:text-ink cursor-pointer"
            title="清空搜索"
          >
            <X size={13} />
          </button>
        ) : (
          <span className="aw-kbd absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none opacity-75">
            Ctrl+F
          </span>
        )}
      </div>

      {/* Default Capture Project */}
      <div className="relative w-40 shrink-0">
        <FolderInput
          size={13.5}
          className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-faint pointer-events-none"
        />
        <input
          value={captureProject}
          onChange={e => onCaptureProjectChange(e.target.value)}
          placeholder="默认登记项目"
          title="登记时默认归属的审计项目"
          className="aw-input w-full h-[30px] pl-8 pr-2.5"
        />
      </div>

      <div className="flex-1" />

      {/* Primary Action */}
      <button
        onClick={onCapture}
        className="aw-btn aw-btn-primary px-3"
        title={hotkey ? "登记选中单元格 · " + hotkey : "登记选中单元格"}
      >
        <PlusCircle size={14} />
        <span>登记当前单元格</span>
      </button>

      {/* Consolidated Export Dropdown */}
      <div className="relative" ref={exportMenuRef}>
        <button
          onClick={() => setExportOpen(prev => !prev)}
          className="aw-btn px-2.5"
          aria-expanded={exportOpen}
        >
          <Download size={13.5} />
          <span>导出</span>
          <ChevronDown size={13} className="opacity-70" />
        </button>

        {exportOpen && (
          <div
            className="absolute right-0 mt-1.5 w-48 py-1 rounded-lg border border-hairline bg-surface z-40"
            style={{ boxShadow: 'var(--shadow-popover)' }}
          >
            <button
              onClick={() => {
                setExportOpen(false);
                onExport('xlsx');
              }}
              className="w-full px-3 py-2 text-left text-[12.5px] text-ink-secondary hover:bg-subtle hover:text-ink flex items-center gap-2 cursor-pointer"
            >
              <FileSpreadsheet size={14} className="text-accent-text shrink-0" />
              <div>
                <div className="font-medium leading-tight">Excel 复核清单</div>
                <div className="text-[11px] text-ink-muted">.xlsx 标准底稿格式</div>
              </div>
            </button>
            <button
              onClick={() => {
                setExportOpen(false);
                onExport('html');
              }}
              className="w-full px-3 py-2 text-left text-[12.5px] text-ink-secondary hover:bg-subtle hover:text-ink flex items-center gap-2 cursor-pointer"
            >
              <FileCode2 size={14} className="text-ink-muted shrink-0" />
              <div>
                <div className="font-medium leading-tight">HTML 复核清单</div>
                <div className="text-[11px] text-ink-muted">.html 单文件浏览器阅读</div>
              </div>
            </button>
            <button
              onClick={() => {
                setExportOpen(false);
                onExport('csv');
              }}
              className="w-full px-3 py-2 text-left text-[12.5px] text-ink-secondary hover:bg-subtle hover:text-ink flex items-center gap-2 cursor-pointer"
            >
              <FileText size={14} className="text-ink-muted shrink-0" />
              <div>
                <div className="font-medium leading-tight">CSV 纯文本清单</div>
                <div className="text-[11px] text-ink-muted">.csv 通用表格交换</div>
              </div>
            </button>
          </div>
        )}
      </div>

      {/* Refresh */}
      <button
        onClick={onRefresh}
        className="aw-btn w-[30px] px-0"
        title="刷新清单"
      >
        <RefreshCw size={13.5} />
      </button>
    </header>
  );
};
