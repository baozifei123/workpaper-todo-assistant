import { useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { Keyboard } from 'lucide-react';
import type { Hotkey } from '../types/todo';

export function HotkeySettings({ current, onChange }: {
  current: Hotkey;
  onChange: (value: Hotkey) => void;
}) {
  const split = current.keys.lastIndexOf('+');
  const [mods, setMods] = useState(current.keys.slice(0, split));
  const [key, setKey] = useState(current.keys.slice(split + 1));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const keys = mods + '+' + key;
  const active = current.registered && current.keys === keys;

  async function apply() {
    setBusy(true);
    setError('');
    try {
      onChange(await invoke<Hotkey>('set_hotkey', { keys }));
    } catch (e) {
      setError(String(e));
      onChange(await invoke<Hotkey>('get_hotkey').catch(() => current));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="p-3.5 rounded-lg bg-inset border border-hairline space-y-2.5 text-[12px]">
      <div className="flex justify-between items-center gap-2">
        <h4 className="font-semibold text-ink flex items-center gap-1.5">
          <Keyboard size={14} className="text-accent-text" />
          <span>全局登记热键</span>
        </h4>
        <span
          role="status"
          className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[5px] border text-[11px] font-medium"
          style={
            current.registered
              ? {
                  backgroundColor: 'var(--status-ok-bg)',
                  borderColor: 'var(--status-ok-border)',
                  color: 'var(--status-ok-text)',
                }
              : {
                  backgroundColor: 'var(--status-warn-bg)',
                  borderColor: 'var(--status-warn-border)',
                  color: 'var(--status-warn-text)',
                }
          }
        >
          <span
            className="w-1.5 h-1.5 rounded-full shrink-0"
            style={{
              backgroundColor: current.registered
                ? 'var(--status-ok-dot)'
                : 'var(--status-warn-dot)',
            }}
          />
          {current.registered ? (
            <>
              <span>生效中</span>
              <span className="aw-mono">{current.keys}</span>
            </>
          ) : (
            <span>未启用</span>
          )}
        </span>
      </div>

      <div className="flex items-center gap-2">
        <select
          aria-label="修饰键"
          className="aw-input flex-1 h-8 px-2.5"
          disabled={busy}
          value={mods}
          onChange={e => { setMods(e.target.value); setError(''); }}
        >
          {['Ctrl+Alt', 'Ctrl+Shift', 'Alt+Shift', 'Ctrl+Alt+Shift'].map(m => (
            <option key={m}>{m}</option>
          ))}
        </select>
        <span className="text-ink-faint font-semibold select-none">+</span>
        <select
          aria-label="字母或数字"
          className="aw-input w-20 h-8 px-2.5 aw-mono"
          disabled={busy}
          value={key}
          onChange={e => { setKey(e.target.value); setError(''); }}
        >
          {[...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'].map(k => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <button
          className="aw-btn aw-btn-primary h-8 px-3 shrink-0"
          disabled={busy || active}
          onClick={apply}
        >
          {busy ? '正在检查…' : active ? '已启用' : current.keys === keys ? '重试注册' : '应用热键'}
        </button>
      </div>

      {(error || current.error) && (
        <p
          role="alert"
          className="text-[11.5px] leading-snug"
          style={{ color: 'var(--status-danger-text)' }}
        >
          {error || current.error}
        </p>
      )}
    </section>
  );
}
