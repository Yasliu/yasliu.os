/**
 * The dial's motion, with no GTK in it so it can be tested. A damped spring pulls `pos` (a fractional
 * workspace index) toward `target`. It is slightly under-damped, so it overshoots a little and settles,
 * like the portfolio's wheel did (back.out). It only needs frames while it is moving.
 */
export class DialModel {
  pos = 0;
  vel = 0;
  target = 0;
  /** Stiffness and damping ratio. 0.6 overshoots by about 9%. */
  private k = 180;
  private zeta = 0.6;

  constructor(readonly count: number) {}

  /** Move to workspace index i (clamped). Returns the index actually chosen. */
  to(i: number): number {
    this.target = Math.min(this.count - 1, Math.max(0, Math.round(i)));
    return this.target;
  }

  /** Jump without animating (first appearance). */
  snap(i: number): void {
    this.pos = this.target = i;
    this.vel = 0;
  }

  get moving(): boolean {
    return Math.abs(this.target - this.pos) > 0.001 || Math.abs(this.vel) > 0.01;
  }

  /** Advance by dt seconds. Fixed sub-steps keep the spring stable on a long frame. */
  step(dt: number): void {
    const c = 2 * this.zeta * Math.sqrt(this.k);
    let left = Math.min(dt, 0.1);
    while (left > 0) {
      const h = Math.min(left, 1 / 240);
      this.vel += (this.k * (this.target - this.pos) - c * this.vel) * h;
      this.pos += this.vel * h;
      left -= h;
    }
    if (!this.moving) { this.pos = this.target; this.vel = 0; }
  }
}
