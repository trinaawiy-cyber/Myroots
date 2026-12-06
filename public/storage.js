import { STATUSES, validateTask } from './tasks.js';

export const STORAGE_KEY = 'myroots.prototype.tasks.v1';
const SCHEMA_VERSION = 1;

function assertValidTasks(tasks) {
  if (!Array.isArray(tasks)) {
    throw new TypeError('Daftar tugas tidak valid.');
  }

  const ids = new Set();
  for (const task of tasks) {
    if (typeof task?.id !== 'string' || !task.id.trim() || ids.has(task.id) ||
        !STATUSES.includes(task.status) || Object.keys(validateTask(task)).length > 0) {
      throw new TypeError('Data tugas tidak valid atau memiliki ID ganda.');
    }
    ids.add(task.id);
  }
}

export function loadTasks(storage) {
  const raw = storage.getItem(STORAGE_KEY);
  if (raw === null) return null;

  let data;
  try {
    data = JSON.parse(raw);
  } catch (cause) {
    throw new Error('Data tugas tersimpan bukan JSON yang sah.', { cause });
  }

  if (data?.schemaVersion !== SCHEMA_VERSION) {
    throw new Error('Versi data tugas tersimpan tidak didukung.');
  }

  assertValidTasks(data.tasks);
  return data.tasks;
}

export function saveTasks(storage, tasks) {
  assertValidTasks(tasks);
  // Preserve an existing value if it is unreadable or belongs to another schema version.
  loadTasks(storage);
  storage.setItem(STORAGE_KEY, JSON.stringify({ schemaVersion: SCHEMA_VERSION, tasks }));
}
