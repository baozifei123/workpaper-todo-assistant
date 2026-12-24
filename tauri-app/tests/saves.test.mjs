import test from 'node:test';
import assert from 'node:assert/strict';
import { Saves } from '../src/saves.ts';

test('retry preserves the whole draft after an error, even across row changes', async () => {
  const sent = [];
  const saves = new Saves(async (id, patch) => {
    sent.push([id, patch]);
    if (sent.length === 1) throw new Error('locked');
    return { id, ...patch };
  }, () => {});
  saves.edit(1, { note: '跟进' });
  saves.edit(1, { missing_owner: '王' });
  await saves.flush(1);
  assert.match(saves.drafts[1].error, /locked/);
  saves.edit(2, { note: '独立事项' });
  await saves.flush(2);
  assert.equal(saves.drafts[1].patch.note, '跟进');
  await saves.flush(1);
  assert.deepEqual(sent[0], sent[2]);
  assert.deepEqual(saves.drafts, {});
});

test('an in-flight save cannot erase later edits or report premature success', async () => {
  const sent = [];
  const saved = [];
  const first = Promise.withResolvers();
  const saves = new Saves(async (id, patch) => {
    sent.push(patch);
    if (sent.length === 1) await first.promise;
    return { id, ...patch };
  }, (_, item) => { if (item) saved.push(item); });
  saves.edit(3, { note: '一' });
  const pending = saves.flush(3);
  saves.edit(3, { note: '二' });
  saves.edit(3, { status: '等待资料' });
  await saves.flush(3);
  assert.equal(sent.length, 1);
  first.resolve();
  await pending;
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(saved, [{ id: 3, note: '二', status: '等待资料' }]);
  assert.equal(sent.length, 2);
  assert.deepEqual(saves.drafts, {});
});

test('without blur, typing still saves and clears a field', async () => {
  const result = Promise.withResolvers();
  const saves = new Saves(async (id, patch) => ({ id, ...patch }), (_, item) => {
    if (item) result.resolve(item);
  });
  saves.edit(4, { note: 'a' });
  saves.edit(4, { note: '' });
  assert.deepEqual(await result.promise, { id: 4, note: '' });
});
