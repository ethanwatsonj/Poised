import { el, icon } from './dom.js';
import './handstand.js';
import { formatDeduction, noteFault, scoreBreakdown, topScore } from './score.js';
import { Timeline, themeLabel } from './timeline.js';

const formatTime = (time) => Number.isFinite(time)
  ? `${Math.floor(time / 60)}:${String(Math.floor(time % 60)).padStart(2, '0')}` : '0:00';

/** The page for one presentation. The video element is kept while results arrive. */
export class Detail {
  constructor(presentation, startTime = 0) {
    this.id = presentation.id;
    this.ended = false;

    this.video = el('video', { src: `app://well-versed/video/${this.id}`, preload: 'auto' });
    this.hint = el('div', { className: 'hint' });
    this.notice = el('div', { className: 'notice', hidden: true });
    const frame = el('div', { className: 'video', onclick: () => this.toggle() }, this.video, this.hint, this.notice);

    this.overall = el('section', { className: 'overall' });
    this.feedback = el('section', { className: 'feedback' });
    this.breakdown = el('aside', { className: 'breakdown' });
    this.status = el('div', { className: 'status' });
    this.element = el('div', { style: { height: '100%' } },
      el('div', { className: 'scroll' },
        el('div', { className: 'detail' }, this.overall,
          el('div', { className: 'columns' }, el('div', { className: 'watch' }, frame, this.feedback), this.breakdown))),
      this.status);

    const refresh = () => this.showPlayback();
    this.video.addEventListener('play', () => { this.ended = false; refresh(); this.follow(); });
    this.video.addEventListener('pause', refresh);
    this.video.addEventListener('seeked', refresh);
    this.video.addEventListener('ended', () => { this.ended = true; refresh(); });
    this.video.addEventListener('loadedmetadata', () => {
      if (startTime) this.video.currentTime = startTime;
      startTime = 0;
      this.timeline.setDuration(this.video.duration);
      refresh();
      // Some formats, such as ProRes, load without an error but only play their sound.
      if (this.video.videoWidth === 0 && !this.triedConversion) this.playConvertedCopy({ hasSound: true });
    });
    this.video.addEventListener('error', () => this.playConvertedCopy());

    this.buildOverall();
    this.buildControls();
    this.update(presentation);
  }

  /** Some recordings use formats the window can't play, so they get a converted copy. */
  async playConvertedCopy({ hasSound = false } = {}) {
    if (this.triedConversion) {
      this.notice.replaceChildren('This video can’t be played here.');
      this.notice.hidden = false;
      return;
    }
    this.triedConversion = true;
    const figure = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    figure.setAttribute('class', 'handstand');
    figure.setAttribute('aria-hidden', 'true');
    this.notice.replaceChildren(figure, 'Preparing video for playback...');
    this.notice.hidden = false;
    Handstand.play(figure);
    const converted = await window.versed.convert(this.id);
    if (converted) {
      this.video.src = `app://well-versed/video/${this.id}?converted`;
      this.hideNotice();
    } else if (hasSound) {
      this.hideNotice();
    } else {
      this.playConvertedCopy();
    }
  }

  hideNotice() {
    this.notice.hidden = true;
    this.notice.replaceChildren(); // Removing the figure stops its animation.
  }

  /** Shows whatever is known so far. Called again each time another result arrives. */
  update(presentation) {
    const signature = JSON.stringify(presentation);
    if (signature === this.signature) return;
    this.signature = signature;

    this.presentation = { ...presentation, ...presentation.preview };
    this.failed = presentation.status === 'failed';
    this.overall.hidden = this.feedback.hidden = this.breakdown.hidden = this.failed;
    this.status.hidden = !this.failed;
    this.element.classList.toggle('failed', this.failed);
    this.element.classList.toggle('busy', !this.failed && presentation.status !== 'ready');
    if (this.failed) {
      this.showFailure();
    } else {
      const score = scoreBreakdown(this.presentation);
      this.showOverall(score);
      this.showBreakdown(score);
      this.timeline.setNotes(this.presentation.analysis?.feedbackNotes ?? [], this.presentation.segments);
    }
    this.showPlayback();
  }

  buildOverall() {
    this.title = el('h1');
    this.score = el('span');
    this.progress = el('span');
    this.progressRow = el('div', { className: 'progress', role: 'status' },
      el('div', { className: 'spinner small' }), this.progress);
    this.summary = el('p', { className: 'summary' });
    this.overall.append(
      this.title,
      el('div', { className: 'score' }, this.score, el('small', {}, `/${topScore.toFixed(1)}`), this.progressRow),
      this.summary);
  }

  showOverall({ overall }) {
    const { title, status, transcript, analysis } = this.presentation;
    this.title.textContent = title;
    this.score.textContent = overall?.toFixed(1) ?? '–';
    this.score.className = overall === null ? 'pending' : '';
    this.progressRow.hidden = status === 'ready';
    const progress = this.progressMessage();
    if (this.progress.textContent !== progress) this.progress.textContent = progress;
    // Until the summary is written, its place shows the latest words heard.
    this.summary.classList.toggle('heard', !analysis);
    this.summary.textContent = analysis?.summary ?? transcript;
    this.summary.scrollTop = analysis ? 0 : this.summary.scrollHeight;
  }

  progressMessage() {
    const { status, analysis, visualMetrics, preview } = this.presentation;
    if (status === 'importing') return 'Getting ready...';
    if (status === 'transcribing') return 'Transcribing speech...';
    if (!analysis && (!visualMetrics || preview?.visualMetrics)) return 'Checking eye contact and posture...';
    return 'Writing your feedback...';
  }

  showBreakdown({ overall, factors }) {
    const line = (className, name, value) => el('div', { className }, name, el('span', {}, value));
    this.breakdown.replaceChildren(
      el('h2', {}, 'Score breakdown'),
      line('total', 'Top score', topScore.toFixed(1)),
      ...factors.map(({ name, measurement, target, size, deduction, notes = [], pending }) =>
        el('div', { className: `factor${pending ? ' pending' : ''}${deduction ? ' faulted' : ''}` },
          line('name', name, deduction === null ? '–' : formatDeduction(deduction)),
          el('div', { className: 'measured' },
            el('span', {}, pending ? 'Not judged yet' : measurement),
            el('span', {}, pending ? '' : size)),
          ...notes.map((note) => this.noteFaultRow(note)),
          el('p', {}, target))),
      line('total final', 'Final score', overall === null ? '–' : overall.toFixed(1)),
      el('p', {}, 'A wobble costs 0.1, a step 0.3, a stumble 0.5 and a fall 1.0. Anything that couldn’t be measured costs nothing.'));
  }

  /** One fault from the AI's notes. Clicking it goes to where it happened. */
  noteFaultRow({ note, fault }) {
    const start = this.presentation.segments.find(({ index }) => index === note.segmentIndex)?.startTime ?? 0;
    return el('button', { type: 'button', className: 'fault', title: fault.label, onclick: () => this.seek(start) },
      el('time', {}, formatTime(start)), el('span', {}, note.title), el('b', {}, formatDeduction(fault.tenths)));
  }

  buildControls() {
    this.playButton = el('button', { type: 'button', className: 'play', onclick: () => this.toggle() });
    this.elapsed = el('time');
    this.total = el('time');
    this.timeline = new Timeline({ id: this.id, onSeek: (time) => this.seek(time) });
    this.tip = el('div');
    this.shownNote = null;
    this.feedback.append(
      el('div', { className: 'controls' }, this.playButton, this.elapsed, this.timeline.element, this.total),
      this.tip);
  }

  showFailure() {
    this.status.replaceChildren(icon('warning', 'warning'), el('strong', {}, 'Analysis Failed'),
      el('p', { className: 'error' }, this.presentation.errorMessage ?? 'There was an error processing this video.'));
  }

  // MARK: Playback

  toggle() {
    if (this.video.paused) this.video.play().catch(() => {});
    else this.video.pause();
  }

  seek(time) {
    this.ended = false;
    this.video.currentTime = time;
    this.showPlayback();
  }

  follow() {
    if (this.video.paused || !this.element.isConnected) return;
    this.showTime();
    requestAnimationFrame(() => this.follow());
  }

  showPlayback() {
    const { paused } = this.video;
    if (this.ended) this.hint.replaceChildren(icon('replay'), 'Press Space to replay');
    else if (paused && !this.failed) this.hint.replaceChildren(icon('playCircle'));
    else this.hint.replaceChildren();
    if (this.failed) return;
    this.playButton.replaceChildren(icon(paused ? 'play' : 'pause'));
    this.playButton.ariaLabel = paused ? 'Play' : 'Pause';
    this.total.textContent = formatTime(this.video.duration || 1);
    this.showTime();
  }

  showTime() {
    if (this.failed) return;
    const time = this.video.currentTime;
    this.elapsed.textContent = formatTime(time);
    this.timeline.setTime(time);

    const { segments, analysis } = this.presentation;
    const segment = segments.find(({ startTime, endTime }) => time >= startTime && time < endTime);
    const note = segment ? analysis?.feedbackNotes.find(({ segmentIndex }) => segmentIndex === segment.index) ?? null : null;
    if (note === this.shownNote || note?.id === this.shownNote?.id) return;
    this.shownNote = note;
    const fault = note && noteFault(note);
    this.tip.replaceChildren(...(note ? [el('div', { className: 'tip' },
      el('h2', {}, note.title, el('span', {}, themeLabel(note.category)),
        fault ? el('b', {}, formatDeduction(fault.tenths)) : null),
      el('p', {}, note.detail))] : []));
  }

  close() {
    this.video.pause();
    this.video.removeAttribute('src');
    this.element.remove();
  }
}
