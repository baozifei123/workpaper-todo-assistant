import { useCallback, useEffect, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { Confirmation, type Prompt } from './components/Recovery';
import type { Saves } from './saves';

export function useDesktop(saves: Saves) {
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const asking = useRef(false);
  const ask = useCallback((title: string, body: string, action: string, danger = false) => {
    if (asking.current) return Promise.resolve(false);
    asking.current = true;
    return new Promise<boolean>(resolve => {
      setPrompt({ title, body, action, danger, resolve: result => {
        asking.current = false;
        setPrompt(null);
        resolve(result);
      } });
    });
  }, []);

  const quit = useCallback(async () => {
    if (Object.keys(saves.drafts).length) {
      await invoke('show_window');
      const discard = await ask('还有修改未保存', '取消退出后可检查保存进度或重试。现在退出会丢失未保存的修改。', '放弃修改并退出', true);
      if (!discard) return;
    }
    await invoke('quit_app');
  }, [ask, saves]);

  useEffect(() => {
    let active = true;
    let acknowledged = false;
    try { acknowledged = localStorage.getItem('wpt-tray-hint') === '1'; } catch { /* session only */ }
    const subscriptions = Promise.all([
      listen('wpt://quit', () => { if (active) void quit(); }),
      listen('wpt://close', async () => {
        if (!active || asking.current) return;
        if (!acknowledged) {
          if (!await ask('关闭后会留在系统托盘', '助手会在后台运行。点击任务栏右下角的助手图标可重新打开，右键选择「彻底退出」可停止运行。', '知道了，缩至托盘')) return;
          acknowledged = true;
          try { localStorage.setItem('wpt-tray-hint', '1'); } catch { /* session only */ }
        }
        await invoke('hide_to_tray');
      }),
    ]);
    void subscriptions.then(() => { if (active) void invoke('ui_ready'); });
    return () => {
      active = false;
      void subscriptions.then(unsub => unsub.forEach(fn => fn()));
    };
  }, [ask, quit]);

  return { ask, quit, prompt: prompt && <Confirmation prompt={prompt} /> };
}
