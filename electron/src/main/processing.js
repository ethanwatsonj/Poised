// Takes a video from imported to scored, saving each result as it arrives.
const fs = require('node:fs');
const helper = require('./helper');

const inProgress = ['importing', 'transcribing', 'analyzing'];

class Processing {
  constructor(library) {
    this.library = library;
    this.jobs = new Map();
    this.queue = Promise.resolve();
    this.quitting = false;
  }

  /**
   * Adds a video to the queue. Only one runs at a time: the on-device AI stalls
   * when several helpers ask it for feedback at once.
   */
  process(id) {
    this.queue = this.queue.then(() => this.#run(id)).catch((error) => console.error('Processing failed:', error));
    return this.queue;
  }

  async #run(id) {
    if (this.quitting) return;
    const item = this.library.get(id);
    if (!item) return;
    const videoPath = this.library.videoPath(item);
    const fail = (errorMessage) => this.library.update(id, { status: 'failed', errorMessage });

    if (!fs.existsSync(videoPath)) {
      fail('Could not resolve video file location.');
      return;
    }

    // Anything left from an interrupted run is measured again.
    this.library.update(id, {
      status: 'transcribing', errorMessage: undefined, transcript: '', segments: [],
      speechMetrics: undefined, visualMetrics: undefined, analysis: undefined,
    });
    const job = helper.run(['process', videoPath], (type, value) => {
      if (this.quitting) return;
      switch (type) {
        case 'preview': this.library.preview(id, value); break;
        case 'transcription': this.library.update(id, value); break;
        case 'analysis': this.library.update(id, { analysis: value, status: 'ready' }); break;
        case 'error': fail(value); break;
        case 'title': case 'status': case 'speechMetrics': case 'visualMetrics':
          this.library.update(id, { [type]: value });
          break;
      }
    });
    this.jobs.set(id, job);
    await job.done;
    this.jobs.delete(id);

    // Unfinished work is left as it is when quitting, so the next launch restarts it.
    if (!this.quitting && inProgress.includes(this.library.get(id)?.status)) {
      fail('The analysis stopped unexpectedly.');
    }
  }

  /** Restarts work left unfinished when the app last quit. */
  resumeInterrupted() {
    for (const { id, status } of this.library.list()) {
      if (inProgress.includes(status)) this.process(id);
    }
  }

  cancel(id) {
    this.jobs.get(id)?.stop();
  }

  quit() {
    this.quitting = true;
    helper.stopAll();
  }
}

module.exports = { Processing };
