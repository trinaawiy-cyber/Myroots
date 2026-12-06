import assert from 'node:assert/strict';
import test from 'node:test';
import { createTask, getMetrics, isOverdue, moveTask, seedTasks, todayWib, validateTask } from '../public/tasks.js';
import { loadTasks, saveTasks, STORAGE_KEY } from '../public/storage.js';

const today = '2026-12-06';
const yesterday = '2026-12-05';
const draft = { title: 'QA Kartu Uji', owner: 'Anggota B', dueDate: yesterday };
const metric = (active, overdue, done) => ({ active, overdue, done });

function memoryStore(initialValue = null) {
  let value = initialValue;
  return {
    getItem(key) {
      assert.equal(key, STORAGE_KEY);
      return value;
    },
    setItem(key, nextValue) {
      assert.equal(key, STORAGE_KEY);
      value = nextValue;
    },
  };
}

test('gate 2: seed contains exactly four cards, including one active overdue', () => {
  const tasks = seedTasks(today);
  assert.equal(tasks.length, 4);
  assert.equal(new Set(tasks.map(task => task.id)).size, 4);
  assert.deepEqual(tasks.map(task => task.status).sort(), ['doing', 'done', 'todo', 'todo']);
  assert.deepEqual(getMetrics(tasks, today), metric(3, 1, 1));
});

test('gate 3: each field is required and invalid calendar dates are rejected', () => {
  for (const field of ['title', 'owner', 'dueDate']) {
    assert.ok(validateTask({ ...draft, [field]: '' })[field], field);
  }
  assert.ok(validateTask({ ...draft, title: '   ' }).title);
  assert.ok(validateTask({ ...draft, owner: 'Anggota bukan pilihan' }).owner);
  for (const dueDate of ['2026-02-29', '2026-04-31', '2026-13-01', '2026-12-00', '06/12/2026']) {
    assert.ok(validateTask({ ...draft, dueDate }).dueDate, dueDate);
  }
  assert.deepEqual(validateTask({ ...draft, dueDate: '2028-02-29' }), {});
  assert.deepEqual(validateTask(draft), {});
  assert.equal(createTask({ ...draft, title: '  QA Kartu Uji  ' }).title, draft.title);
});

test('gates 4–7: creation, move, completion and round trip preserve fields and counts', () => {
  const created = createTask(draft);
  assert.equal(created.status, 'todo');
  assert.notEqual(created.id, createTask(draft).id);
  const withNewTask = [...seedTasks(today), created];
  assert.equal(isOverdue(created, today), true);
  assert.deepEqual(getMetrics(withNewTask, today), metric(4, 2, 1));

  const doing = moveTask(withNewTask, created.id, 'doing');
  assert.equal(withNewTask.find(task => task.id === created.id).status, 'todo');
  assert.deepEqual(doing.filter(task => task.id === created.id), [{ ...created, status: 'doing' }]);
  assert.deepEqual(getMetrics(doing, today), metric(4, 2, 1));

  const done = moveTask(doing, created.id, 'done');
  assert.deepEqual(done.filter(task => task.id === created.id), [{ ...created, status: 'done' }]);
  assert.equal(isOverdue(done.find(task => task.id === created.id), today), false);
  assert.deepEqual(getMetrics(done, today), metric(3, 1, 2));

  const storage = memoryStore();
  assert.equal(loadTasks(storage), null);
  saveTasks(storage, done);
  const stored = storage.getItem(STORAGE_KEY);
  assert.deepEqual(JSON.parse(stored), { schemaVersion: 1, tasks: done });
  assert.deepEqual(loadTasks(memoryStore(stored)), done);
});

test('gate 8: overdue flips at midnight WIB and excludes completed tasks', () => {
  const beforeMidnight = todayWib(new Date('2026-12-05T16:59:59.999Z'));
  const atMidnight = todayWib(new Date('2026-12-05T17:00:00.000Z'));
  assert.equal(beforeMidnight, yesterday);
  assert.equal(atMidnight, today);
  const task = createTask(draft);
  assert.equal(isOverdue(task, beforeMidnight), false);
  assert.equal(isOverdue(task, atMidnight), true);
  assert.equal(isOverdue({ ...task, status: 'done' }, atMidnight), false);
  const dueToday = createTask({ ...draft, dueDate: today });
  assert.deepEqual(getMetrics([...seedTasks(today), dueToday], today), metric(4, 1, 1));
});

test('gate 9: local read/write failures and corrupt storage do not change stored data', () => {
  const data = seedTasks(today);
  const baseline = JSON.stringify({ schemaVersion: 1, tasks: data });
  const storage = memoryStore(baseline);
  const readFailure = { ...storage, getItem() { throw new DOMException('QA', 'SecurityError'); } };
  const writeFailure = { ...storage, setItem() { throw new DOMException('QA', 'QuotaExceededError'); } };
  assert.throws(() => loadTasks(readFailure));
  assert.throws(() => saveTasks(writeFailure, [...data, createTask(draft)]));
  assert.equal(storage.getItem(STORAGE_KEY), baseline);

  for (const corrupt of ['{qa-corrupt', JSON.stringify({ schemaVersion: 99, tasks: data })]) {
    const corruptStorage = memoryStore(corrupt);
    assert.throws(() => loadTasks(corruptStorage));
    assert.equal(corruptStorage.getItem(STORAGE_KEY), corrupt);
  }
});
