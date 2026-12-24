import type { TodoItem } from './types/todo';

export type Edit = Partial<Pick<TodoItem, 'note' | 'status' | 'missing_info' | 'missing_owner' | 'missing_requested_at'>>;
type Draft = { patch: Edit; saving?: boolean; error?: string };
export type Drafts = Record<number, Draft>;

// One writer per item. A late response must never clear a newer keystroke.
export class Saves {
  drafts: Drafts = {};
  timers = new Map<number, ReturnType<typeof setTimeout>>();
  write: (id: number, patch: Edit, retry: boolean) => Promise<TodoItem>;
  publish: (drafts: Drafts, saved?: TodoItem) => void;

  constructor(write: Saves['write'], publish: Saves['publish']) {
    this.write = write;
    this.publish = publish;
  }

  edit(id: number, patch: Edit) {
    const current = this.drafts[id];
    this.drafts[id] = { saving: current?.saving, patch: { ...current?.patch, ...patch } };
    this.publish({ ...this.drafts });
    clearTimeout(this.timers.get(id));
    if (patch.status) void this.flush(id);
    else this.timers.set(id, setTimeout(() => void this.flush(id), 700));
  }

  async flush(id: number) {
    clearTimeout(this.timers.get(id));
    this.timers.delete(id);
    const draft = this.drafts[id];
    if (!draft || draft.saving) return;
    this.drafts[id] = { patch: draft.patch, saving: true };
    this.publish({ ...this.drafts });
    let saved: TodoItem;
    try {
      saved = await this.write(id, draft.patch, !!draft.error);
    } catch (error) {
      this.drafts[id] = { patch: this.drafts[id].patch, error: String(error) };
      this.publish({ ...this.drafts });
      return;
    }
    const latest = this.drafts[id].patch;
    if (latest === draft.patch) {
      delete this.drafts[id];
      this.publish({ ...this.drafts }, saved);
    } else {
      this.drafts[id] = { patch: latest };
      void this.flush(id);
    }
  }
}
