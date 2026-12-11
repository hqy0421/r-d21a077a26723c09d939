export class FrameConductor {
  #clock;
  #journal;
  #render;
  #pending = [];
  #frame = 0;
  #read = () => null;

  constructor(clock, journal, render) {
    this.#clock = clock;
    this.#journal = journal;
    this.#render = render;
  }

  request(readCandidate, event) {
    this.#read = readCandidate;
    if (event) this.#pending.push(event);
    if (!this.#frame) this.#frame = requestAnimationFrame((stamp) => this.flush(stamp));
  }

  flush(frameStamp = performance.now()) {
    if (this.#frame) cancelAnimationFrame(this.#frame);
    this.#frame = 0;
    const renderedAt = performance.now();
    const pending = this.#pending.splice(0);
    const result = this.#render(this.#read());
    this.#journal.claimFrame(pending, result, this.#clock.frame(renderedAt, frameStamp, result.workMs));
    return result;
  }

  reset(readCandidate) {
    if (this.#frame) cancelAnimationFrame(this.#frame);
    this.#frame = 0;
    this.#pending.length = 0;
    this.#read = readCandidate;
  }
}
