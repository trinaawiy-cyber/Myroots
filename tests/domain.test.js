import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  STATUSES, OWNERS, todayWib, seedTasks, validateTask, createTask,
  moveTask, isOverdue, getMetrics,
} from '../public/tasks.js';
import { STORAGE_KEY, loadTasks, saveTasks } from '../public/storage.js';

const today = '2026-12-01';
const draft = { title: '  Tinjau daftar produk  ', owner: 'Anggota A', dueDate: '2026-11-30' };
const task = { ...draft, id: 'demo-task', title: 'Tinjau daftar produk', status: 'todo' };

function localStorageDouble(initialValue = null) {
  const entries = new Map();
  if (initialValue !== null) entries.set('myroots.prototype.tasks.v1', initialValue);
  return {
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, value),
  };
}

test('WIB rolls over at 17:00 UTC at month and year boundaries', () => {
  assert.equal(todayWib(new Date('2026-11-30T16:59:59.999Z')), '2026-11-30');
  assert.equal(todayWib(new Date('2026-11-30T17:00:00.000Z')), '2026-12-01');
  assert.equal(todayWib(new Date('2026-12-31T17:00:00.000Z')), '2027-01-01');
});

test('seed has four distinct cards and metrics 3 active, 1 overdue, 1 done', () => {
  assert.deepEqual(STATUSES, ['todo', 'doing', 'done']);
  assert.deepEqual(OWNERS, ['Anggota A', 'Anggota B', 'Anggota C', 'Anggota D']);
  for (const [date, yesterday] of [
    [today, '2026-11-30'],
    ['2027-01-01', '2026-12-31'],
    ['2028-03-01', '2028-02-29'],
  ]) {
    const tasks = seedTasks(date);
    assert.deepEqual(tasks.map(({ status }) => status).sort(), ['doing', 'done', 'todo', 'todo']);
    assert.equal(new Set(tasks.map(({ id }) => id)).size, 4);
    assert.deepEqual(getMetrics(tasks, date), { active: 3, overdue: 1, done: 1 });
    assert.deepEqual(tasks.filter((item) => isOverdue(item, date)).map(({ dueDate }) => dueDate), [yesterday]);
  }
});

test('form reports invalid fields and accepts only real calendar dates', () => {
  const errors = validateTask({ title: ' \t ', owner: 'Anggota Z', dueDate: '2026-02-29' });
  assert.deepEqual(Object.keys(errors).sort(), ['dueDate', 'owner', 'title']);
  assert.ok(Object.values(errors).every((error) => typeof error === 'string' && error.length > 0));
  assert.deepEqual(Object.keys(validateTask({})).sort(), ['dueDate', 'owner', 'title']);
  for (const dueDate of ['', '2026-04-31', '2026-13-01', '2026-12-00', '2026-2-01', '2026-12-01\n', '0000-01-01']) {
    assert.deepEqual(Object.keys(validateTask({ ...draft, dueDate })), ['dueDate'], dueDate);
  }
  assert.deepEqual(validateTask({ ...draft, dueDate: '2028-02-29' }), {});
  assert.deepEqual(validateTask(draft), {});
});

test('new cards trim titles, start in todo and have different IDs', () => {
  const first = createTask({ ...draft, id: 'ignored', status: 'done' });
  assert.deepEqual(first, { ...task, id: first.id });
  assert.equal(typeof first.id, 'string');
  assert.ok(first.id.length > 0);
  assert.notEqual(first.id, createTask(draft).id);
  assert.throws(() => createTask({ ...draft, title: '  ' }));
});

test('a due date is overdue only after the WIB day ends and while the card is open', () => {
  assert.equal(isOverdue(task, '2026-11-30'), false);
  assert.equal(isOverdue(task, today), true);
  assert.equal(isOverdue({ ...task, status: 'doing' }, today), true);
  assert.equal(isOverdue({ ...task, status: 'done' }, today), false);
  assert.equal(isOverdue({ ...task, dueDate: '2026-12-02' }, today), false);
});

test('moving one card preserves the original list and all other fields', () => {
  const card = Object.freeze({ ...task });
  const other = Object.freeze({ ...task, id: 'other-task' });
  const original = Object.freeze([card, other]);
  const moved = moveTask(original, card.id, 'doing');
  assert.notEqual(moved, original);
  assert.deepEqual(original, [task, { ...task, id: 'other-task' }]);
  assert.deepEqual(moved, [{ ...task, status: 'doing' }, other]);
  assert.deepEqual(moveTask(moved, card.id, 'todo'), original);
  assert.throws(() => moveTask(original, card.id, 'invalid'));
});

test('adding yesterday’s card then completing it updates metrics and survives reload', () => {
  const storage = localStorageDouble();
  const initial = seedTasks(today);
  saveTasks(storage, initial);
  const added = createTask(draft);
  const withNewCard = [...loadTasks(storage), added];
  assert.deepEqual(getMetrics(withNewCard, today), { active: 4, overdue: 2, done: 1 });
  const completed = moveTask(moveTask(withNewCard, added.id, 'doing'), added.id, 'done');
  saveTasks(storage, completed);
  const reloaded = loadTasks(storage);
  assert.deepEqual(reloaded.filter(({ id }) => id === added.id), [{ ...added, status: 'done' }]);
  assert.deepEqual(getMetrics(reloaded, today), { active: 3, overdue: 1, done: 2 });
});

test('the storage key distinguishes a missing board from an empty board', () => {
  const storage = localStorageDouble();
  assert.equal(STORAGE_KEY, 'myroots.prototype.tasks.v1');
  assert.equal(loadTasks(storage), null);
  assert.equal(saveTasks(storage, []), undefined);
  assert.deepEqual(JSON.parse(storage.getItem('myroots.prototype.tasks.v1')), { schemaVersion: 1, tasks: [] });
  assert.deepEqual(loadTasks(storage), []);
});

test('corrupt or incompatible stored values cannot be read or overwritten', () => {
  const invalidValues = [
    '', '{invalid', 'null', '[]', '{"schemaVersion":1,"tasks":null}',
    JSON.stringify({ schemaVersion: 2, tasks: [task] }),
    ...[
      [null], [{}], [task, task], [{ ...task, id: ' ' }], [{ ...task, title: ' ' }],
      [{ ...task, owner: 'Anggota Z' }], [{ ...task, dueDate: '2026-11-31' }],
      [{ ...task, status: 'unknown' }],
    ].map((tasks) => JSON.stringify({ schemaVersion: 1, tasks })),
  ];
  for (const raw of invalidValues) {
    const storage = localStorageDouble(raw);
    assert.throws(() => loadTasks(storage), undefined, raw);
    assert.throws(() => saveTasks(storage, [task]), undefined, raw);
    assert.equal(storage.getItem(STORAGE_KEY), raw);
  }
});

test('invalid outgoing data does not replace a previously saved board', () => {
  const storage = localStorageDouble();
  saveTasks(storage, [task]);
  assert.throws(() => saveTasks(storage, [task, task]));
  assert.throws(() => saveTasks(storage, new Array(1)));
  assert.deepEqual(loadTasks(storage), [task]);
});

test('read access failures are surfaced and prevent writing', () => {
  const denied = new Error('storage access denied');
  const storage = localStorageDouble();
  saveTasks(storage, [task]);
  const inaccessible = { ...storage, getItem: () => { throw denied; } };
  assert.throws(() => loadTasks(inaccessible), (error) => error === denied);
  assert.throws(() => saveTasks(inaccessible, []), (error) => error === denied);
  assert.deepEqual(loadTasks(storage), [task]);
});

test('a failed write leaves the previous data intact and can be retried', () => {
  const quota = new Error('storage quota exceeded');
  const storage = localStorageDouble();
  saveTasks(storage, [task]);
  const full = { ...storage, setItem: () => { throw quota; } };
  const moved = moveTask([task], task.id, 'done');
  assert.throws(() => saveTasks(full, moved), (error) => error === quota);
  assert.deepEqual(loadTasks(storage), [task]);
  saveTasks(storage, moved);
  assert.deepEqual(loadTasks(storage), [{ ...task, status: 'done' }]);
});
