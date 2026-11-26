import Gtk from 'gi://Gtk?version=3.0';

const label = (text: string, ...classes: string[]): Gtk.Label => {
  const l = new Gtk.Label({ label: text, xalign: 0 });
  for (const c of classes) l.get_style_context().add_class(c);
  return l;
};

export const styled = <T extends Gtk.Widget>(w: T, ...classes: string[]): T => {
  for (const c of classes) w.get_style_context().add_class(c);
  return w;
};

export const text = label;

/** The portfolio's panel: three dots, a title, a meta word, and a body. */
export function panel(title: string, meta: string, body: Gtk.Widget, opts: { hot?: boolean } = {}): Gtk.Box {
  const box = styled(new Gtk.Box({ orientation: Gtk.Orientation.VERTICAL }), 'panel', ...(opts.hot ? ['hot'] : []));
  const head = styled(new Gtk.Box({ orientation: Gtk.Orientation.HORIZONTAL, valign: Gtk.Align.CENTER }), 'panel-head');
  for (const c of ['red', '', '']) {
    const dot = styled(new Gtk.Box({ valign: Gtk.Align.CENTER, halign: Gtk.Align.CENTER }), 'dot', ...(c ? [c] : []));
    dot.set_size_request(8, 8);
    head.pack_start(dot, false, false, 0);
  }
  head.pack_start(label(title, 'panel-title'), false, false, 0);
  const m = label(meta, 'panel-meta');
  m.xalign = 1;
  head.pack_end(m, false, false, 0);
  box.pack_start(head, false, false, 0);
  styled(body, 'panel-body');
  box.pack_start(body, true, true, 0);
  (box as unknown as { meta: Gtk.Label }).meta = m;
  return box;
}

export const metaOf = (p: Gtk.Box): Gtk.Label => (p as unknown as { meta: Gtk.Label }).meta;
