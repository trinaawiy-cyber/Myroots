export const STATUSES = Object.freeze(['todo', 'doing', 'done']);
export const OWNERS = Object.freeze(['Anggota A', 'Anggota B', 'Anggota C', 'Anggota D']);

const wibDate = new Intl.DateTimeFormat('en', {
  timeZone: 'Asia/Jakarta',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function todayWib(now = new Date()) {
  const parts = Object.fromEntries(wibDate.formatToParts(now).map(({ type, value }) => [type, value]));
  return `${parts.year.padStart(4, '0')}-${parts.month}-${parts.day}`;
}

export function seedTasks(today = todayWib()) {
  const previousDay = new Date(`${today}T00:00:00Z`);
  previousDay.setUTCDate(previousDay.getUTCDate() - 1);
  const yesterday = previousDay.toISOString().slice(0, 10);

  return [
    { id: 'seed-1', title: 'Perbarui judul listing', owner: OWNERS[0], dueDate: yesterday, status: 'todo' },
    { id: 'seed-2', title: 'Susun daftar foto produk', owner: OWNERS[1], dueDate: today, status: 'todo' },
    { id: 'seed-3', title: 'Tinjau deskripsi produk', owner: OWNERS[2], dueDate: today, status: 'doing' },
    { id: 'seed-4', title: 'Periksa panduan pengemasan', owner: OWNERS[3], dueDate: yesterday, status: 'done' },
  ];
}

function isCalendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000-')) {
    return false;
  }

  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function validateTask(draft) {
  const errors = {};

  if (typeof draft?.title !== 'string' || !draft.title.trim()) {
    errors.title = 'Masukkan nama tugas.';
  }
  if (!OWNERS.includes(draft?.owner)) {
    errors.owner = 'Pilih satu penanggung jawab.';
  }
  if (!isCalendarDate(draft?.dueDate)) {
    errors.dueDate = 'Masukkan tanggal tenggat yang sah.';
  }

  return errors;
}

export function createTask(draft) {
  if (Object.keys(validateTask(draft)).length > 0) {
    throw new TypeError('Isian tugas tidak valid.');
  }

  return {
    id: globalThis.crypto.randomUUID(),
    title: draft.title.trim(),
    owner: draft.owner,
    dueDate: draft.dueDate,
    status: 'todo',
  };
}

export function moveTask(tasks, id, status) {
  if (!STATUSES.includes(status)) {
    throw new RangeError('Status tujuan tidak valid.');
  }

  return tasks.map((task) => task.id === id && task.status !== status ? { ...task, status } : task);
}

export function isOverdue(task, today = todayWib()) {
  return (task.status === 'todo' || task.status === 'doing') && task.dueDate < today;
}

export function getMetrics(tasks, today = todayWib()) {
  const metrics = { active: 0, overdue: 0, done: 0 };

  for (const task of tasks) {
    if (task.status === 'done') {
      metrics.done++;
    } else if (task.status === 'todo' || task.status === 'doing') {
      metrics.active++;
      if (isOverdue(task, today)) metrics.overdue++;
    }
  }

  return metrics;
}
