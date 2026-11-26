/**
 * The task list is a plain markdown file (~/tasks.md), so VS Code, DoIT or `vim` can edit it too. A task is a
 * line like "- [ ] write it" or "* [x] wrote it", indented or not. Everything else in the file is left alone.
 * The first unchecked task is the one you are on: the "now" task.
 */
export interface Task {
  /** Index of the line in the file. */
  line: number;
  done: boolean;
  text: string;
}

const TASK = /^(\s*[-*] \[)([ xX])(\] ?)(.*)$/;

export function parseTasks(md: string): Task[] {
  const out: Task[] = [];
  md.split('\n').forEach((l, line) => {
    const m = TASK.exec(l);
    if (m) out.push({ line, done: m[2] !== ' ', text: m[4] });
  });
  return out;
}

export const nowTask = (tasks: Task[]): Task | undefined => tasks.find((t) => !t.done);

function edit(md: string, fn: (lines: string[]) => void): string {
  const lines = md.split('\n');
  fn(lines);
  return lines.join('\n');
}

export function toggle(md: string, line: number): string {
  return edit(md, (ls) => {
    const m = TASK.exec(ls[line] ?? '');
    if (m) ls[line] = `${m[1]}${m[2] === ' ' ? 'x' : ' '}${m[3]}${m[4]}`;
  });
}

export function add(md: string, text: string): string {
  const t = text.trim().replace(/\s+/g, ' ');
  if (!t) return md;
  const body = md.length && !md.endsWith('\n') ? md + '\n' : md;
  return `${body}- [ ] ${t}\n`;
}

export function remove(md: string, line: number): string {
  return edit(md, (ls) => { if (TASK.test(ls[line] ?? '')) ls.splice(line, 1); });
}

/** Make a task the "now" task: move its line directly above the first unchecked task. */
export function makeNow(md: string, line: number): string {
  return edit(md, (ls) => {
    if (!TASK.test(ls[line] ?? '')) return;
    const first = ls.findIndex((l) => { const m = TASK.exec(l); return m && m[2] === ' '; });
    if (first < 0 || first === line) return;
    const [moved] = ls.splice(line, 1);
    const m = TASK.exec(moved)!;
    const unchecked = `${m[1]} ${m[3]}${m[4]}`; // making it "now" also reopens it
    ls.splice(line < first ? first - 1 : first, 0, unchecked);
  });
}
