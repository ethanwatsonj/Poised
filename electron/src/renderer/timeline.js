import { el } from './dom.js';

const barCount = 110;
const height = 44;
const patchGap = 4;
const themes = { delivery: 'Delivery', clarity: 'Clarity', structure: 'Structure', presence: 'Presence', language: 'Language' };
export const themeLabel = (category) => themes[category] ?? 'Delivery';

/** The waveform with feedback patches. Click or drag to seek; clicking a patch jumps to its start. */
export class Timeline {
  constructor({ id, onSeek }) {
    this.duration = 1;
    this.chunks = [];
    this.bars = Array.from({ length: barCount }, () => el('i', { style: { height: '4px' } }));
    this.playhead = el('div', { className: 'playhead' });
    this.element = el('div', { className: 'timeline' },
      el('div', { className: 'bars' }, ...this.bars),
      this.playhead);

    const seekToPointer = (event) => {
      const { left, width } = this.element.getBoundingClientRect();
      onSeek(Math.max(0, Math.min((event.clientX - left) / width, 1)) * this.duration);
    };
    let pressed = null;
    this.element.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      pressed = { x: event.clientX, chunk: this.chunks.find((chunk) => chunk.element === event.target) };
      this.element.setPointerCapture(event.pointerId);
      seekToPointer(event);
    });
    this.element.addEventListener('pointermove', (event) => { if (pressed) seekToPointer(event); });
    this.element.addEventListener('pointerup', (event) => {
      if (pressed?.chunk && Math.abs(event.clientX - pressed.x) < 4) onSeek(pressed.chunk.segment.startTime);
      pressed = null;
    });
    this.element.addEventListener('pointercancel', () => { pressed = null; });

    window.versed.waveform(id, barCount).then((levels) => {
      levels.forEach((level, index) => {
        this.bars[index].style.height = `${Math.max(4, level * (height - 10))}px`;
      });
    });
  }

  /** Adds patches for notes that aren't shown yet. */
  setNotes(notes, segments) {
    for (const note of notes) {
      const segment = segments.find(({ index }) => index === note.segmentIndex);
      if (!segment || this.chunks.some((chunk) => chunk.note.id === note.id)) continue;
      const element = el('div', { className: 'patch', title: themeLabel(note.category) });
      this.chunks.push({ note, segment, element });
      this.element.prepend(element);
    }
    this.setDuration(this.duration);
  }

  setDuration(duration) {
    this.duration = duration;
    for (const { segment, element } of this.chunks) {
      const start = (segment.startTime / duration) * 100;
      const width = ((segment.endTime - segment.startTime) / duration) * 100;
      element.style.left = `calc(${start}% + ${patchGap / 2}px)`;
      element.style.width = `max(6px, calc(${width}% - ${patchGap}px))`;
    }
  }

  setTime(time) {
    const progress = Math.min(Math.max(time / this.duration, 0), 1);
    this.playhead.style.left = `${progress * 100}%`;
    this.bars.forEach((bar, index) => bar.classList.toggle('played', index / barCount < progress));
    for (const { segment, element } of this.chunks) {
      element.classList.toggle('active', time >= segment.startTime && time < segment.endTime);
    }
  }
}
