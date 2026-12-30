"""Plain coloured windows for part 3 of OS/test/keys.mjs. "tile.py win NAME COLOUR [dialog]" opens one, "tile.py see" says where each colour is on the screen."""
import json, subprocess, sys
C = {'red': (255, 0, 0), 'green': (0, 255, 0), 'blue': (0, 0, 255), 'yellow': (255, 255, 0), 'cyan': (0, 255, 255)}
if sys.argv[1] == 'win':
    import gi; gi.require_version('Gtk', '3.0'); from gi.repository import GLib, Gtk
    GLib.set_prgname(sys.argv[2]); css = Gtk.CssProvider(); css.load_from_data(f'window {{ background: {sys.argv[3]}; }} dialog {{ background: cyan; }}'.encode())
    w = Gtk.Window(title=sys.argv[2]); w.set_decorated(False); w.set_default_size(500, 300); w.connect('destroy', Gtk.main_quit)
    Gtk.StyleContext.add_provider_for_screen(w.get_screen(), css, Gtk.STYLE_PROVIDER_PRIORITY_USER); w.show()
    if 'dialog' in sys.argv: d = Gtk.Dialog(title='Open file', transient_for=w); d.set_default_size(200, 150); GLib.timeout_add(1500, lambda: d.show()); GLib.timeout_add(4000, lambda: d.destroy())
    Gtk.main()
else:
    b = subprocess.run(['grim', '-t', 'ppm', '-'], capture_output=True).stdout; _, wh, _, px = b.split(b'\n', 3); W, H = map(int, wh.split()); out = {}
    for n, c in C.items():
        c = bytes(c); xs, ys = [], []
        for y in range(0, H, 5):
            r = px[y * W * 3:(y + 1) * W * 3]; h = [x for x in range(0, W, 5) if r[x * 3:x * 3 + 3] == c]
            if len(h) > 5: xs += [h[0], h[-1]]; ys.append(y)
        if xs: out[n] = [min(xs), min(ys), max(xs), max(ys)]
    print(json.dumps(out))
