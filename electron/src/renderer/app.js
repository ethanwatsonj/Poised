import { el, icon } from './dom.js';
import { Detail } from './detail.js';

const rows = document.getElementById('rows');
const sheet = document.getElementById('sheet');
const working = ['importing', 'transcribing', 'analyzing'];

let presentations = [];
let selectedId = null;
let renamingId = null;
let detail = null;

// MARK: Sidebar

function row(presentation) {
  const { id, title, status } = presentation;
  if (id === renamingId) return renameRow(presentation);

  return el('div', {
    className: `row${id === selectedId ? ' selected' : ''}`,
    role: 'button',
    tabIndex: 0,
    onclick: () => select(id),
    onkeydown: (event) => { if (event.key === 'Enter') select(id); },
    oncontextmenu: (event) => { event.preventDefault(); window.versed.showRowMenu(id); },
  },
  el('span', { className: 'title', title }, title),
  working.includes(status) ? el('span', { className: 'spinner mini', ariaLabel: 'Processing' }) : null,
  status === 'failed' ? icon('warning', 'warning') : null);
}

function renameRow({ id, title }) {
  let finished = false;
  const finish = (save) => {
    if (finished) return;
    finished = true;
    renamingId = null;
    const name = input.value.trim();
    if (save && name && name !== title) window.versed.rename(id, name);
    showSidebar();
  };
  const input = el('input', {
    value: title,
    ariaLabel: 'Title',
    onblur: () => finish(true),
    onkeydown: (event) => {
      if (event.key === 'Enter') finish(true);
      if (event.key === 'Escape') finish(false);
    },
  });
  return el('div', { className: `row${id === selectedId ? ' selected' : ''}` }, input);
}

let shownRows = '';

function showSidebar() {
  // Leave the text field alone while a name is being typed.
  if (renamingId && rows.querySelector('input')) return;
  // Results arrive many times a second; rebuilding rows each time would interrupt clicks.
  const signature = JSON.stringify([selectedId, renamingId, presentations.map(({ id, title, status }) => [id, title, status])]);
  if (signature === shownRows) return;
  shownRows = signature;
  rows.replaceChildren(...presentations.map(row));
  const input = rows.querySelector('input');
  input?.focus();
  input?.select();
}

// MARK: Sheet

function showSheet(startTime) {
  const selected = presentations.find(({ id }) => id === selectedId);
  if (!selected) {
    detail?.close();
    detail = null;
    selectedId = null;
    sheet.replaceChildren(el('div', { className: 'empty' },
      el('h1', {}, 'The floor is yours.'),
      el('p', {}, 'Import a video to get feedback on how you speak.')));
  } else if (detail?.id === selectedId) {
    detail.update(selected);
  } else {
    detail?.close();
    detail = new Detail(selected, startTime);
    sheet.replaceChildren(detail.element);
  }
}

function select(id, startTime) {
  selectedId = id;
  showSidebar();
  showSheet(startTime);
}

function setLibrary(items) {
  presentations = items;
  showSheet();
  showSidebar();
}

// MARK: Events

document.getElementById('import').addEventListener('click', async () => {
  const id = await window.versed.importVideo();
  if (!id) return;
  presentations = await window.versed.list();
  select(id);
});

document.addEventListener('keydown', (event) => {
  if (event.code !== 'Space' || event.target instanceof HTMLInputElement) return;
  event.preventDefault();
  if (!event.repeat) detail?.toggle();
});
// Buttons act on Space when it is released; Space belongs to the video here.
document.addEventListener('keyup', (event) => {
  if (event.code === 'Space' && !(event.target instanceof HTMLInputElement) && detail) event.preventDefault();
});

window.versed.onLibrary(setLibrary);
window.versed.onStartRename((id) => { renamingId = id; showSidebar(); });

// Development only: show edits without losing your place.
window.versed.onStylesChanged(() => {
  document.querySelector('link[rel=stylesheet]').href = `styles.css?${Date.now()}`;
});
window.versed.onInterfaceChanged(() => {
  sessionStorage.setItem('place', JSON.stringify({ id: selectedId, time: detail?.video.currentTime ?? 0 }));
  location.reload();
});

setLibrary(await window.versed.list());
const place = JSON.parse(sessionStorage.getItem('place') ?? 'null');
sessionStorage.removeItem('place');
if (place?.id) select(place.id, place.time);
