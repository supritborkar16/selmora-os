"""A keyboard for OS/test/keys.sh that presses real key codes, as a laptop's does: press.py alt+tab:900 text=hello wait=500
"+" holds keys together, ":900" keeps the last-but-one held that many ms after the last key was tapped. "alt+tab,tab" taps twice, "_" waits a moment."""
import ctypes, os, socket, struct, sys, time
X = ctypes.CDLL('libxkbcommon.so.0'); X.xkb_context_new.restype = X.xkb_keymap_new_from_names.restype = ctypes.c_void_p; X.xkb_keymap_get_as_string.restype = ctypes.c_char_p
km = X.xkb_keymap_new_from_names(ctypes.c_void_p(X.xkb_context_new(0)), None, 0); km_s = X.xkb_keymap_get_as_string(ctypes.c_void_p(km), 1) + b'\0'
s = socket.socket(socket.AF_UNIX); s.connect(os.environ['XDG_RUNTIME_DIR'] + '/' + os.environ['WAYLAND_DISPLAY'])
def send(o, op, b=b'', fd=None):
    m = struct.pack('II', o, (8 + len(b)) << 16 | op) + b
    s.sendmsg([m], [(socket.SOL_SOCKET, socket.SCM_RIGHTS, struct.pack('i', fd))] if fd is not None else [])
def st(t): t = t.encode() + b'\0'; return struct.pack('I', len(t)) + t + b'\0' * (-len(t) % 4)
send(1, 1, struct.pack('I', 2)); send(1, 0, struct.pack('I', 3)); buf, G, done = b'', {}, False
while not done:
    buf += s.recv(65536)
    while len(buf) >= 8 and len(buf) >= (n := struct.unpack_from('I', buf, 4)[0] >> 16):
        o, op, b, buf = *struct.unpack_from('IH', buf), buf[8:n], buf[n:]
        if o == 2: name, l = struct.unpack_from('II', b); G[b[8:7 + l].decode()] = name
        if o == 3: done = True
for i, (f, v) in enumerate((('wl_seat', 1), ('zwp_virtual_keyboard_manager_v1', 1))): send(2, 0, struct.pack('I', G[f]) + st(f) + struct.pack('II', v, 4 + i))
send(5, 0, struct.pack('II', 4, 6)); fd = os.memfd_create('k'); os.write(fd, km_s); send(6, 0, struct.pack('II', 1, len(km_s)), fd)
K = dict(zip('1234567890', range(2, 12))) | dict(zip('qwertyuiop', range(16, 26))) | dict(zip('asdfghjkl', range(30, 39))) | dict(zip('zxcvbnm', range(44, 51))) | {
    'esc': 1, 'minus': 12, 'equal': 13, 'back': 14, 'tab': 15, 'enter': 28, 'ctrl': 29, 'shift': 42, 'dot': 52, '.': 52, '/': 53, 'alt': 56, ' ': 57, 'space': 57, 'f2': 60, 'f4': 62, 'f11': 87, 'up': 103, 'left': 105, 'right': 106, 'down': 108, 'del': 111, 'print': 99, 'win': 125, '-': 12}
M = {'shift': 1, 'ctrl': 4, 'alt': 8, 'win': 64}; held = 0; t0 = time.monotonic()
def key(k, on):
    global held
    send(6, 1, struct.pack('III', int((time.monotonic() - t0) * 1000), K[k], on))
    if k in M: held = held | M[k] if on else held & ~M[k]; send(6, 2, struct.pack('IIII', held, 0, 0, 0))
    time.sleep(.012)
def tap(k): key(k, 1); key(k, 0)
time.sleep(.1)
for a in sys.argv[1:]:
    if a[:5] == 'wait=': time.sleep(int(a[5:]) / 1000)
    elif a[:5] == 'text=': [tap(c) for c in a[5:]]
    else:
        a, _, ms = a.partition(':'); *mods, last = a.split('+')
        for m in mods: key(m, 1)
        for x in last.split(','): time.sleep(.4) if x == '_' else tap(x); time.sleep(.12 if ',' in last else 0)
        time.sleep(int(ms or 0) / 1000)
        for m in mods[::-1]: key(m, 0)
time.sleep(.1)
