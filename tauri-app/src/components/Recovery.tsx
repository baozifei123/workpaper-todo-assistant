import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Copy, RotateCcw } from 'lucide-react';

export type Prompt = {
  title: string;
  body: string;
  action: string;
  danger?: boolean;
  resolve: (result: boolean) => void;
};

export function Confirmation({ prompt }: { prompt: Prompt }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} aria-labelledby="prompt-title" onCancel={() => prompt.resolve(false)}
      className="m-auto max-w-sm w-full space-y-3 p-5 rounded-lg bg-surface text-ink border border-hairline backdrop:bg-black/30">
      <h2 id="prompt-title" className="font-semibold text-[14px]">{prompt.title}</h2>
      <p className="text-[12.5px] text-ink-secondary whitespace-pre-wrap break-all leading-relaxed">{prompt.body}</p>
      <div className="flex justify-end gap-2">
        <button className="aw-btn" onClick={() => prompt.resolve(false)}>取消</button>
        <button className={'aw-btn ' + (prompt.danger ? 'aw-btn-danger' : 'aw-btn-primary')}
          onClick={() => prompt.resolve(true)}>{prompt.action}</button>
      </div>
    </dialog>
  );
}

function explain(detail: string) {
  if (/未找到内置|os error 2\)/i.test(detail)) return '内置引擎文件缺失。请完整解压便携包，或重新安装助手，再点击重试。';
  if (/拒绝访问|PermissionError|os error 5\)|readonly/i.test(detail)) return '系统拒绝了访问。请检查程序运行权限和本地数据目录的写入权限。';
  if (/database|sqlite|数据目录/i.test(detail)) return '暂时无法打开本地数据。请检查数据目录是否可用，并关闭其他正在使用该数据库的程序。';
  if (/timeout|timed out|fetch|超时/i.test(detail)) return '本地引擎没有及时响应。请稍等片刻，检查安全软件是否阻止了本机连接。';
  return '本地引擎未能正常启动。请检查安装文件是否完整、磁盘是否有可用空间。若仍失败，可复制技术详情给维护人员。';
}

export function Recovery({ detail, retry }: { detail: string; retry: () => void }) {
  const [feedback, setFeedback] = useState('');
  async function copy() {
    try {
      await navigator.clipboard.writeText(detail);
      setFeedback('已复制');
    } catch {
      setFeedback('复制失败，请展开详情手动复制');
    }
  }
  return (
    <div className="h-full grid place-items-center p-8 bg-canvas text-ink overflow-auto">
      <section className="max-w-lg w-full min-w-0 rounded-lg border border-hairline p-6 space-y-4 bg-surface">
        <h1 className="flex items-center gap-2 text-[15px] font-semibold">
          <AlertTriangle size={18} style={{ color: 'var(--status-danger-dot)' }} />暂时无法打开清单
        </h1>
        <p role="alert" className="text-[13px] leading-relaxed text-ink-secondary">{explain(detail)}</p>
        <div className="flex gap-2 items-center flex-wrap">
          <button className="aw-btn aw-btn-primary" onClick={retry}><RotateCcw size={13} />重新启动引擎</button>
          <button className="aw-btn" onClick={copy}><Copy size={13} />复制技术详情</button>
          <span className="text-[12px]" role="status">{feedback}</span>
        </div>
        <details className="text-[12px] text-ink-muted">
          <summary className="cursor-pointer">技术详情</summary>
          <pre className="mt-2 p-3 max-h-48 overflow-auto select-text bg-inset whitespace-pre-wrap break-all">{detail}</pre>
        </details>
      </section>
    </div>
  );
}
