import Gio from 'gi://Gio';

/** Run a command and collect what it prints. Never throws: a missing tool is just { ok: false }. */
export function run(argv: string[]): Promise<{ ok: boolean; out: string }> {
  return new Promise((resolve) => {
    try {
      const p = Gio.Subprocess.new(argv, Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_SILENCE);
      p.communicate_utf8_async(null, null, (_p, res) => {
        try {
          const [, out] = p.communicate_utf8_finish(res);
          resolve({ ok: p.get_successful(), out: out ?? '' });
        } catch {
          resolve({ ok: false, out: '' });
        }
      });
    } catch {
      resolve({ ok: false, out: '' });
    }
  });
}

/** Start something and leave it running. */
export function spawn(argv: string[]): boolean {
  try {
    Gio.Subprocess.new(argv, Gio.SubprocessFlags.NONE);
    return true;
  } catch {
    return false;
  }
}
