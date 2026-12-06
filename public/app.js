import {
  STATUSES, OWNERS, todayWib, seedTasks, validateTask, createTask, moveTask, isOverdue, getMetrics,
} from './tasks.js';
import { loadTasks, saveTasks } from './storage.js';

const addButton = document.querySelector('#add-task');
const dialog = document.querySelector('#task-dialog');
const form = document.querySelector('#task-form');
const boardNotice = document.querySelector('#board-notice');
const formNotice = document.querySelector('#form-notice');
const feedback = document.querySelector('#task-feedback');
const cardTemplate = document.querySelector('#task-card-template');
const columns = new Map(STATUSES.map((status) => [status, document.querySelector(`[data-status="${status}"]`)]));
const statusLabels = new Map(STATUSES.map((status) => [status, columns.get(status).querySelector('h3').textContent]));
const fields = ['title', 'owner', 'dueDate'].map((name) => form.elements.namedItem(name));
const navLinks = document.querySelectorAll('.nav a');
const dateFormat = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeZone: 'UTC' });
const saveError = 'Perubahan gagal disimpan. Periksa izin penyimpanan browser, lalu coba lagi.';
let tasks = [];
let renderedToday;
let feedbackTimeout;

function setMessage(element, message = '') {
  element.textContent = message;
  element.hidden = !message;
}

function announce(message) {
  window.clearTimeout(feedbackTimeout);
  feedback.textContent = message;
  feedbackTimeout = window.setTimeout(() => { feedback.textContent = ''; }, 4_000);
}

function highlightNav() {
  const active = window.location.hash === '#kanban' ? '#kanban' : '#dashboard';
  for (const link of navLinks) {
    if (link.hash === active) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
}

function makeCard(task, today) {
  const card = cardTemplate.content.firstElementChild.cloneNode(true);
  card.dataset.taskId = task.id;
  card.querySelector('.task-title').textContent = task.title;
  card.querySelector('.task-owner').textContent = task.owner;

  const due = card.querySelector('.task-due');
  due.dateTime = task.dueDate;
  due.textContent = `Tenggat ${dateFormat.format(new Date(task.dueDate))}`;
  card.querySelector('.late-badge').hidden = !isOverdue(task, today);

  const select = card.querySelector('.move-select');
  const moveNotice = document.createElement('p');
  moveNotice.className = 'notice';
  moveNotice.setAttribute('role', 'alert');
  moveNotice.hidden = true;
  select.insertAdjacentElement('afterend', moveNotice);
  select.setAttribute('aria-label', `Pindah status ${task.title}`);
  for (const [status, label] of statusLabels) {
    select.add(new Option(label, status, false, task.status === status));
  }
  select.addEventListener('change', () => {
    const status = select.value;
    if (status === task.status) return;

    if (persist(moveTask(tasks, task.id, status), moveNotice)) {
      setMessage(boardNotice);
      renderBoard(task.id);
      announce(`Tugas ${task.title} dipindahkan ke ${statusLabels.get(status)}.`);
    } else {
      select.value = task.status;
    }
  });
  return card;
}

function renderMetrics(today) {
  for (const [metric, value] of Object.entries(getMetrics(tasks, today))) {
    document.querySelector(`[data-metric="${metric}"] .metric-value`).textContent = value;
  }
  renderedToday = today;
}

function refreshDate() {
  if (document.hidden) return;
  const today = todayWib();
  if (today === renderedToday) return;

  renderMetrics(today);
  const tasksById = new Map(tasks.map((task) => [task.id, task]));
  for (const card of document.querySelectorAll('.task-card')) {
    const task = tasksById.get(card.dataset.taskId);
    card.querySelector('.late-badge').hidden = !isOverdue(task, today);
  }
}

function renderBoard(focusTaskId) {
  const today = todayWib();
  renderMetrics(today);

  let focusTarget;
  for (const [status, column] of columns) {
    const columnTasks = tasks.filter((task) => task.status === status);
    const cards = columnTasks.map((task) => {
      const card = makeCard(task, today);
      if (task.id === focusTaskId) focusTarget = card.querySelector('.move-select');
      return card;
    });

    if (cards.length === 0) {
      const empty = document.createElement('li');
      empty.className = 'empty-state';
      empty.textContent = 'Belum ada tugas di kolom ini.';
      cards.push(empty);
    }
    column.querySelector('.column-count').textContent = columnTasks.length;
    column.querySelector('.task-list').replaceChildren(...cards);
  }
  focusTarget?.focus();
}

function persist(nextTasks, notice) {
  feedback.textContent = '';
  try {
    saveTasks(window.localStorage, nextTasks);
  } catch {
    setMessage(notice, saveError);
    return false;
  }
  tasks = nextTasks;
  setMessage(notice);
  return true;
}

function setFieldError(field, message) {
  setMessage(document.getElementById(field.getAttribute('aria-describedby')), message);
  if (message) field.setAttribute('aria-invalid', 'true');
  else field.removeAttribute('aria-invalid');
}

addButton.addEventListener('click', () => {
  form.reset();
  fields.forEach((field) => setFieldError(field));
  setMessage(formNotice);
  dialog.showModal();
});

function closeDialog() {
  dialog.close();
  addButton.focus({ preventScroll: true });
}

document.querySelector('#cancel-task').addEventListener('click', closeDialog);
dialog.addEventListener('cancel', (event) => {
  event.preventDefault();
  closeDialog();
});

form.addEventListener('submit', (event) => {
  event.preventDefault();
  setMessage(formNotice);
  const draft = Object.fromEntries(new FormData(form));
  const errors = validateTask(draft);
  if (form.elements.dueDate.validity.badInput) errors.dueDate = 'Masukkan tanggal tenggat yang sah.';

  fields.forEach((field) => setFieldError(field, errors[field.name]));
  const firstInvalid = fields.find((field) => errors[field.name]);
  if (firstInvalid) {
    firstInvalid.focus();
    return;
  }

  const task = createTask(draft);
  if (!persist([...tasks, task], formNotice)) return;

  setMessage(boardNotice);
  renderBoard();
  closeDialog();
  announce(`Tugas ${task.title} ditambahkan ke Harus Dikerjakan.`);
});

function initialize() {
  let storedTasks;
  try {
    storedTasks = loadTasks(window.localStorage);
  } catch {
    setMessage(boardNotice, 'Data tugas gagal dibaca. Periksa izin penyimpanan browser, lalu muat ulang halaman.');
    return;
  }

  if (storedTasks === null) {
    if (!persist(seedTasks(), boardNotice)) return;
  } else {
    tasks = storedTasks;
  }

  for (const owner of OWNERS) form.elements.owner.add(new Option(owner, owner));
  renderBoard();
  addButton.disabled = false;

  window.addEventListener('focus', refreshDate);
  document.addEventListener('visibilitychange', refreshDate);
  window.setInterval(refreshDate, 30_000);
}

highlightNav();
window.addEventListener('hashchange', highlightNav);
initialize();
