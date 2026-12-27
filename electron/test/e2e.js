// Drives the real app with throwaway data: import, analyze, play, seek, rename, delete, resume.
// Usage: npm test            (makes its own spoken sample)
//        npm test -- <video> (also saves screenshots of that video's page)
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { app, BrowserWindow, Menu, dialog } = require('electron');

// Chromium pauses muted video in covered windows, which would stall playback checks.
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('disable-renderer-backgrounding');

const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'versed-test-'));
const data = path.join(folder, 'data');
process.env.VERSED_DATA = data;
fs.mkdirSync(path.join(data, 'videos'), { recursive: true });

const sample = path.join(folder, 'Spoken sample.m4a');
execFileSync('say', ['-o', sample, 'Good morning everyone. Today I want to talk about why pausing matters. '.repeat(5)]);
const silent = path.join(folder, 'Silent.wav');
execFileSync('say', ['-o', silent, '--data-format=LEI16@22050', '[[slnc 3000]]']);
const broken = path.join(folder, 'Broken.mov');
fs.writeFileSync(broken, 'not a video');

// One item that was mid-transcription when the app "last quit".
fs.copyFileSync(sample, path.join(data, 'videos', 'interrupted.m4a'));
fs.writeFileSync(path.join(data, 'library.json'), JSON.stringify([{
  id: 'interrupted', title: 'Interrupted', dateCreated: 1, videoFileName: 'interrupted.m4a',
  transcript: '', segments: [], status: 'transcribing',
}]));

let chosen;
dialog.showOpenDialog = async () => ({ canceled: !chosen, filePaths: chosen ? [chosen] : [] });
let menu;
const buildFromTemplate = Menu.buildFromTemplate;
Menu.buildFromTemplate = (template) => {
  if (template[0]?.label !== 'Rename') return buildFromTemplate.call(Menu, template);
  menu = template;
  return { popup() {} };
};

const saved = () => JSON.parse(fs.readFileSync(path.join(data, 'library.json'), 'utf8'));
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(description, check, timeout = 60000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const result = await check();
    if (result) return result;
    await wait(100);
  }
  throw new Error(`Timed out waiting for: ${description}`);
}

require('../src/main/main.js');

app.whenReady().then(async () => {
  const window = await until('the window', () => BrowserWindow.getAllWindows()[0]);
  window.setIgnoreMouseEvents(true); // A stray real click would change what is being tested.
  const problems = [];
  window.webContents.on('console-message', (event) => { if (event.level === 'error') problems.push(event.message); });
  const page = (code) => window.webContents.executeJavaScript(code, true);
  const press = (keyCode) => {
    for (const type of ['keyDown', 'keyUp']) window.webContents.sendInputEvent({ type, keyCode });
  };
  const capture = async (name) => {
    const file = path.join(folder, `${name}.png`);
    fs.writeFileSync(file, (await window.webContents.capturePage()).toPNG());
    console.log('screenshot', file);
  };
  const passed = (name) => console.log('ok -', name);
  const importFile = async (file) => {
    const before = new Set(saved().map(({ id }) => id));
    chosen = file;
    await page('document.getElementById("import").click()');
    return until('the import', () => saved().find(({ id }) => !before.has(id))?.id);
  };
  const finished = (id) => until(`${id} to finish`, () => {
    const item = saved().find((candidate) => candidate.id === id);
    return ['ready', 'failed'].includes(item?.status) && item;
  });

  await until('the page', () => page('Boolean(document.querySelector(".empty h1"))'));
  await page('document.fonts.ready.then(() => true)');
  await capture('empty');
  passed('opens to the empty page');

  const [sampleId, silentId, brokenId] = [await importFile(sample), await importFile(silent), await importFile(broken)];
  const videoId = process.argv[2] ? await importFile(path.resolve(process.argv[2])) : null;
  const open = (id) => page(`window.versed.list().then((items) => {
    document.querySelectorAll('.row')[items.findIndex((item) => item.id === ${JSON.stringify(id)})].click(); })`);

  // Record what the page shows while one video is processed.
  const watchedId = videoId ?? sampleId;
  await open(watchedId);
  await page(`(() => {
    const text = (selector) => document.querySelector(selector)?.textContent ?? '';
    window.seen = [];
    const timer = setInterval(() => {
      if (!document.querySelector('.busy')) { clearInterval(timer); return; }
      const heard = text('.summary.heard');
      window.seen.push({
        heard, summary: heard ? '' : text('.summary'), progress: text('.progress'), score: text('.score > span'),
        pace: text('.factor .name span'), patches: document.querySelectorAll('.patch').length,
        controls: Boolean(document.querySelector('.controls .play')),
      });
    }, 30);
  })()`);
  await capture('waiting');
  await until('the first words', () => page('Boolean(document.querySelector(".summary.heard")?.textContent)'));
  await capture('transcribing');
  await until('the newest words to stay in view', () => page(`(() => {
    const summary = document.querySelector('.summary.heard');
    return summary && summary.scrollHeight > summary.clientHeight + 10 && summary.scrollTop + summary.clientHeight >= summary.scrollHeight - 1;
  })()`));
  await capture('words');
  await until('the first of the summary', () => page('Boolean(document.querySelector(".summary:not(.heard)")?.textContent)'));
  await wait(400);
  await capture('writing');
  const [sampleItem, silentItem, brokenItem, resumed, videoItem] = await Promise.all(
    [sampleId, silentId, brokenId, 'interrupted', videoId].map((id) => id && finished(id)));

  assert.equal(sampleItem.status, 'ready', sampleItem.errorMessage);
  assert.ok(sampleItem.transcript && sampleItem.segments.length && sampleItem.speechMetrics && sampleItem.analysis);
  passed('imports and analyzes');
  const seen = await page('window.seen');
  assert.ok(seen.every(({ controls }) => controls), 'the video can be played throughout');
  const first = (check) => seen.findIndex(check);
  const [words, pace] = [first(({ heard }) => heard), first(({ pace }) => pace !== '–')];
  assert.ok(words >= 0 && pace >= 0, `order: ${[words, pace]}`);
  assert.ok(seen.every(({ score }) => score === '–'), 'there is no score until every deduction is in');
  assert.ok(new Set(seen.map(({ summary }) => summary)).size > 2, 'the summary is shown as it is written');
  assert.ok(!saved().some(({ preview }) => preview), 'previews are not saved');
  passed(`feeds in results (${[...new Set(seen.map(({ progress }) => progress))].join(' > ')}; most patches while working: ${Math.max(...seen.map(({ patches }) => patches))})`);
  assert.equal(silentItem.status, 'failed');
  assert.equal(silentItem.errorMessage, 'No speech detected in this video.');
  assert.equal(brokenItem.status, 'failed');
  assert.match(brokenItem.errorMessage, /^Transcription failed: /);
  passed('explains failures');

  assert.equal(resumed.status, 'ready', resumed.errorMessage);
  passed('resumes interrupted work');

  const video = (expression) => page(`(() => { const video = document.querySelector('video'); return ${expression}; })()`);

  await open(videoId ?? sampleId);
  await until('the video to load', () => video('video.readyState >= 1'));
  if (videoId) {
    await until('the picture', () => video('video.videoWidth > 0'));
    passed('shows the picture');
  }
  const scores = await page(`(() => {
    const number = (element) => Number(element.textContent.replace('−', '-').replace('–', '0'));
    return {
      shown: number(document.querySelector('.score > span')),
      final: number(document.querySelector('.total.final span')),
      deductions: [...document.querySelectorAll('.factor .name span')].map(number),
    };
  })()`);
  assert.equal(scores.deductions.length, 5);
  assert.ok(scores.deductions.every((deduction) => deduction <= 0));
  assert.equal(scores.shown.toFixed(1), Math.max(10 + scores.deductions.reduce((sum, value) => sum + value, 0), 0).toFixed(1));
  assert.equal(scores.final, scores.shown);
  passed(`starts from 10.0 and takes deductions (${scores.shown.toFixed(1)})`);
  await until('the waveform', () => page('[...document.querySelectorAll(".bars i")].some((bar) => parseFloat(bar.style.height) > 10)'));
  await wait(500);
  await capture('ready');
  passed('shows the waveform');

  await video('(video.muted = true)');
  press('Space');
  await until('playback', () => video('!video.paused && video.currentTime > 0.3'), 10000);
  assert.ok(await page('document.querySelector(".bars i").classList.contains("played")'));
  press('Space');
  await until('pause', () => video('video.paused'), 5000);
  passed('Space plays and pauses');

  const box = await page('(({ left, top, width, height }) => ({ left, top, width, height }))(document.querySelector(".timeline").getBoundingClientRect())');
  const pointer = (type, fraction) => window.webContents.sendInputEvent({
    type, button: 'left', clickCount: 1, x: Math.round(box.left + box.width * fraction), y: Math.round(box.top + box.height / 2),
  });
  pointer('mouseDown', 0.2); pointer('mouseMove', 0.9); pointer('mouseUp', 0.9);
  await until('the seek', () => video('Math.abs(video.currentTime / video.duration - 0.9) < 0.02 && !video.seeking'), 5000);
  assert.equal(await page('getComputedStyle(document.querySelector(".timeline")).cursor'), 'pointer');
  passed('dragging the timeline seeks');

  await video('(video.currentTime = video.duration - 0.2, video.play(), true)');
  await until('the replay hint', () => page('document.querySelector(".hint").textContent.includes("replay")'), 5000);
  press('Space');
  await until('the replay', () => video('!video.paused && video.currentTime < 5'), 5000);
  press('Space');
  passed('replays from the end');

  const shown = videoItem ?? sampleItem;
  const note = shown.analysis.feedbackNotes[0];
  if (note) {
    const segment = shown.segments.find(({ index }) => index === note.segmentIndex);
    await video(`(video.currentTime = ${(segment.startTime + segment.endTime) / 2}, true)`);
    await until('the feedback', () => page(`document.querySelector(".tip")?.textContent.includes(${JSON.stringify(note.detail)})`), 5000);
    await wait(400);
    await capture('feedback');
    passed('shows feedback for the current section');
  }

  await page(`window.versed.showRowMenu(${JSON.stringify(sampleId)})`);
  await until('the menu', () => menu);
  menu.find(({ label }) => label === 'Rename').click();
  await until('the name field', () => page('Boolean(document.querySelector(".row input"))'));
  await page(`(() => { const input = document.querySelector('.row input'); input.value = 'Renamed'; })()`);
  press('Enter');
  await until('the new name', () => saved().find(({ id }) => id === sampleId).title === 'Renamed');
  passed('renames');

  await open(sampleId);
  menu.find(({ label }) => label === 'Delete').click();
  await until('the empty page', () => page('Boolean(document.querySelector(".empty"))'));
  assert.ok(!saved().some(({ id }) => id === sampleId));
  assert.ok(!fs.existsSync(path.join(data, 'videos', sampleItem.videoFileName)));
  passed('deletes the item and its video');

  await open(videoId ?? 'interrupted');
  window.setContentSize(820, 760);
  await until('the narrow layout', () => page('getComputedStyle(document.querySelector(".columns")).flexDirection === "column"'));
  await wait(300);
  await capture('narrow');
  passed('stacks in a narrow window');

  // The broken file is expected to fail to play; anything else is a bug.
  assert.deepEqual(problems, []);
  console.log('ALL PASSED');
  app.exit(0);
}).catch(async (error) => {
  console.error('FAILED', error);
  const state = await BrowserWindow.getAllWindows()[0]?.webContents.executeJavaScript(`(() => {
    const video = document.querySelector('video');
    return JSON.stringify({ visibility: document.visibilityState, hint: document.querySelector('.hint')?.textContent,
      paused: video?.paused, ended: video?.ended, seeking: video?.seeking, ready: video?.readyState,
      time: video?.currentTime, duration: video?.duration, error: video?.error?.message });
  })()`);
  console.error('page state', state);
  app.exit(1);
});
