import { useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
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
    <section className="space-y-2 text-[12px]">
      <div className="flex justify-between items-center">
        <h4 className="font-semibold">全局登记热键</h4>
        <span className="text-ink-muted" role="status">
          {current.registered ? '生效中 · ' + current.keys : '未启用'}
        </span>
      </div>
      <div className="flex gap-2">
        <select aria-label="修饰键" className="aw-input flex-1 px-2" disabled={busy} value={mods}
          onChange={e => { setMods(e.target.value); setError(''); }}>
          {['Ctrl+Alt', 'Ctrl+Shift', 'Alt+Shift', 'Ctrl+Alt+Shift'].map(m => <option key={m}>{m}</option>)}
        </select>
        <select aria-label="字母或数字" className="aw-input w-20 px-2" disabled={busy} value={key}
          onChange={e => { setKey(e.target.value); setError(''); }}>
          {[...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'].map(k => <option key={k}>{k}</option>)}
        </select>
        <button className="aw-btn aw-btn-primary" disabled={busy || active} onClick={apply}>
          {busy ? '正在检查…' : active ? '已启用' : current.keys === keys ? '重试注册' : '应用热键'}
        </button>
      </div>
      {(error || current.error) && <p role="alert" style={{ color: 'var(--status-danger-text)' }}>{error || current.error}</p>}
    </section>
  );
}
