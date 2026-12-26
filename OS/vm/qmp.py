# Talks to the running virtual machine like a person would: screen, keys, mouse, power button.
#   qmp.py shot name | key a | key ctrl-spc | click X Y (0 to 1) | off
import json, socket, sys, time
s = socket.socket(socket.AF_UNIX); s.connect('/tmp/qmp'); f = s.makefile('rw')
def do(c, **a):
    f.write(json.dumps({'execute': c, 'arguments': a}) + '\n'); f.flush()
    while True:
        r = json.loads(f.readline())
        if 'return' in r or 'error' in r: return r
f.readline(); do('qmp_capabilities')
v, a = sys.argv[1], sys.argv[2:]
if v == 'shot': print(do('screendump', filename=f'/disk/{a[0]}.png', format='png'))
elif v == 'key': print(do('send-key', keys=[{'type': 'qcode', 'data': k} for k in a[0].split('-')]))
elif v == 'type':
    M = {' ': 'spc', '\n': 'ret', '-': 'minus', '=': 'equal', ';': 'semicolon', "'": 'apostrophe', ',': 'comma', '.': 'dot', '/': 'slash', '\\': 'backslash', '`': 'grave_accent', '[': 'bracket_left', ']': 'bracket_right'}
    U = dict(zip('!@#$%^&*()_+:"<>?~|', '1234567890-=;\',./`\\'))
    for c in a[0].replace('\\n', '\n'):
        up = c.isupper() or c in U; k = U.get(c, c).lower()
        do('send-key', keys=[{'type': 'qcode', 'data': q} for q in (['shift'] if up else []) + [M.get(k, k)]], **{'hold-time': 15}); time.sleep(.04)
elif v == 'off':print(do('system_powerdown'))
elif v == 'click':
    do('input-send-event', events=[{'type': 'abs', 'data': {'axis': n, 'value': int(float(p) * 32767)}} for n, p in zip('xy', a)])
    for d in (True, False):
        time.sleep(.1); print(do('input-send-event', events=[{'type': 'btn', 'data': {'down': d, 'button': 'left'}}]))
