// The saved list of presentations: one JSON file plus a folder of video copies.
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

class Library {
  constructor(directory, onChange) {
    this.file = path.join(directory, 'library.json');
    this.videosDirectory = path.join(directory, 'videos');
    this.onChange = onChange;
    fs.mkdirSync(this.videosDirectory, { recursive: true });
    this.items = this.#read();
    /** Unfinished results by item, shown but never saved. */
    this.previews = new Map();
  }

  #read() {
    if (!fs.existsSync(this.file)) return [];
    try {
      return JSON.parse(fs.readFileSync(this.file, 'utf8'));
    } catch (error) {
      // Keep the unreadable file so nothing is lost when a new one is written.
      fs.renameSync(this.file, `${this.file}.unreadable-${Date.now()}`);
      console.error('Could not read the library:', error);
      return [];
    }
  }

  #save() {
    const temporary = `${this.file}.tmp`;
    fs.writeFileSync(temporary, JSON.stringify(this.items, null, 2));
    fs.renameSync(temporary, this.file);
    this.onChange(this.list());
  }

  /** Newest first. */
  list() {
    return this.items
      .map((item) => ({ ...item, preview: this.previews.get(item.id) }))
      .sort((a, b) => b.dateCreated - a.dateCreated);
  }

  get(id) {
    return this.items.find((item) => item.id === id);
  }

  videoPath(item) {
    return path.join(this.videosDirectory, item.videoFileName);
  }

  /** Path of the converted copy, used when the original can't be played directly. */
  playbackPath(item) {
    return path.join(this.videosDirectory, `${path.parse(item.videoFileName).name}.playback.mp4`);
  }

  async add(sourcePath) {
    const { name, ext } = path.parse(sourcePath);
    const id = randomUUID();
    const videoFileName = `${id}${ext}`;
    await fs.promises.copyFile(
      sourcePath,
      path.join(this.videosDirectory, videoFileName),
      fs.constants.COPYFILE_FICLONE,
    );
    const item = { id, title: name, dateCreated: Date.now(), videoFileName, transcript: '', segments: [], status: 'importing' };
    this.items.push(item);
    this.#save();
    return item;
  }

  update(id, changes) {
    const item = this.get(id);
    if (!item) return;
    Object.assign(item, changes);
    // A finished result replaces its preview.
    const preview = this.previews.get(id);
    for (const key of Object.keys(changes)) delete preview?.[key];
    if (['ready', 'failed'].includes(item.status)) this.previews.delete(id);
    this.#save();
  }

  preview(id, results) {
    if (!this.get(id)) return;
    this.previews.set(id, { ...this.previews.get(id), ...results });
    this.onChange(this.list());
  }

  remove(id) {
    const item = this.get(id);
    if (!item) return;
    this.items = this.items.filter((other) => other !== item);
    this.previews.delete(id);
    fs.rmSync(this.videoPath(item), { force: true });
    fs.rmSync(this.playbackPath(item), { force: true });
    this.#save();
  }
}

module.exports = { Library };
