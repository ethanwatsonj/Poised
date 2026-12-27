import { el, icon } from './dom.js';
import { scoreBreakdown } from './score.js';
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
      this.timeline?.setDuration(this.video.duration);
      refresh();
      // Some formats, such as ProRes, load without an error but only play their sound.
      if (this.video.videoWidth === 0 && !this.triedConversion) this.playConvertedCopy({ hasSound: true });
    });
    this.video.addEventListener('error', () => this.playConvertedCopy());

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
    this.notice.replaceChildren(el('div', { className: 'spinner' }), 'Preparing video for playback...');
    this.notice.hidden = false;
    const converted = await window.versed.convert(this.id);
    if (converted) {
      this.video.src = `app://well-versed/video/${this.id}?converted`;
      this.notice.hidden = true;
    } else if (hasSound) {
      this.notice.hidden = true;
    } else {
      this.playConvertedCopy();
    }
  }

  update(presentation) {
    const signature = JSON.stringify(presentation);
    if (signature === this.signature) return;
    this.signature = signature;

    const isReady = presentation.status === 'ready' && Boolean(presentation.analysis);
    const wasReady = Boolean(this.presentation) && this.isReady;
    this.presentation = presentation;
    this.isReady = isReady;

    this.overall.hidden = this.feedback.hidden = this.breakdown.hidden = !isReady;
    this.status.hidden = presentation.status === 'ready';
    this.element.classList.toggle('busy', !isReady);
    if (isReady) {
      const score = scoreBreakdown(presentation);
      this.showOverall(score);
      this.showBreakdown(score);
      if (!wasReady) this.buildControls();
    } else {
      this.showStatus();
    }
    this.showPlayback();
  }

  showOverall({ overall }) {
    const { title, analysis } = this.presentation;
    this.overall.replaceChildren(
      el('h1', {}, title),
      el('p', { className: 'score' }, String(overall), el('small', {}, '/10')),
      el('p', { className: 'summary' }, analysis.summary));
  }

  showBreakdown({ factors }) {
    this.breakdown.replaceChildren(
      el('h2', {}, 'Score breakdown'),
      ...factors.map(({ name, measurement, target, score, share }) => el('div', { className: 'factor' },
        el('div', { className: 'name' }, name, el('span', {}, score === null ? '–' : score.toFixed(1))),
        el('div', { className: 'measured' }, el('span', {}, measurement),
          el('span', {}, score === null ? 'Not counted' : `${Math.round(share * 100)}% of score`)),
        el('div', { className: 'bar' }, el('i', { style: { width: `${(score ?? 0) * 10}%` } })),
        el('p', {}, target))),
      el('p', {}, "The overall score is the weighted average of these, rounded to the nearest whole number. Anything that couldn't be measured is left out."));
  }

  buildControls() {
    const { segments, analysis } = this.presentation;
    this.playButton = el('button', { type: 'button', className: 'play', onclick: () => this.toggle() });
    this.elapsed = el('time');
    this.total = el('time');
    this.timeline = new Timeline({
      id: this.id, segments, notes: analysis.feedbackNotes, onSeek: (time) => this.seek(time),
    });
    this.timeline.setDuration(this.video.duration || 1);
    this.tip = el('div');
    this.shownNote = null;
    this.feedback.replaceChildren(
      el('div', { className: 'controls' }, this.playButton, this.elapsed, this.timeline.element, this.total),
      this.tip);
  }

  showStatus() {
    const { status, errorMessage } = this.presentation;
    const working = (message, detail) => [
      el('div', { className: 'spinner' }), el('p', { className: 'working' }, message), detail && el('p', {}, detail)];
    const content = {
      importing: () => working('Importing...'),
      transcribing: () => working('Transcribing speech...', 'This may take a moment depending on the video length.'),
      analyzing: () => working('AI is analyzing your presentation...', 'Generating feedback and suggestions.'),
      failed: () => [icon('warning', 'warning'), el('strong', {}, 'Analysis Failed'),
        el('p', { className: 'error' }, errorMessage ?? 'There was an error processing this video.')],
    }[status];
    this.status.replaceChildren(...(content?.() ?? []).filter(Boolean));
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
    else if (paused && this.isReady) this.hint.replaceChildren(icon('playCircle'));
    else this.hint.replaceChildren();
    if (!this.isReady) return;
    this.playButton.replaceChildren(icon(paused ? 'play' : 'pause'));
    this.playButton.ariaLabel = paused ? 'Play' : 'Pause';
    this.total.textContent = formatTime(this.video.duration || 1);
    this.showTime();
  }

  showTime() {
    if (!this.isReady) return;
    const time = this.video.currentTime;
    this.elapsed.textContent = formatTime(time);
    this.timeline.setTime(time);

    const { segments, analysis } = this.presentation;
    const segment = segments.find(({ startTime, endTime }) => time >= startTime && time < endTime);
    const note = segment ? analysis.feedbackNotes.find(({ segmentIndex }) => segmentIndex === segment.index) ?? null : null;
    if (note === this.shownNote || note?.id === this.shownNote?.id) return;
    this.shownNote = note;
    this.tip.replaceChildren(...(note ? [el('div', { className: 'tip' },
      el('h2', {}, note.title, el('span', {}, themeLabel(note.category))),
      el('p', {}, note.detail))] : []));
  }

  close() {
    this.video.pause();
    this.video.removeAttribute('src');
    this.element.remove();
  }
}
