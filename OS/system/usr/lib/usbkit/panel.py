"""Runs "overlay", the part that draws above every program, and knows which programs are using this PC. Used by the helper."""
import asyncio, json, os, signal, time
from pathlib import Path
from aiohttp import web

# These words from "key" open something in the overlay. PAGE ones are for the desktop; those in STAY leave the programs where they are.
WORDS = {'tab', 'tabback', 'clip', 'emoji', 'run', 'quick', 'notes', 'menu', 'cad', 'project', 'desk', 'mini', 'snapleft', 'snapright', 'shot', 'shothint', 'shothide'}
STAY = {'left', 'right', 'up', 'down'}
PAGE = {'taskman', 'deskprev', 'desknext', 'desknew', 'deskclose'} | STAY
now = {'p': None, 'page': None, 'open': '%[]'}   # open: the programs' windows, for the bar


def tell(d):
    p = now['p']
    if p and p.returncode is None: p.stdin.write(d + b'\n')


def key(k): tell(json.dumps({'key': k}).encode())


def page(s):
    now['page'] = b'{"page":' + json.dumps(json.loads(s)).encode() + b'}'; tell(now['page'])


async def watch(secret, pages, hide):
    """Keeps the overlay running, and passes on what it wants from the desktop."""
    env = {'WAYLAND_DISPLAY': 'wayland-0'} | os.environ | {'USBKIT_KEY': secret, 'GDK_BACKEND': 'wayland', 'NO_AT_BRIDGE': '1', 'GTK_THEME': 'Adwaita:dark'}
    while True:
        # With "locked" set it stays shut until the desktop has said how it looks.
        while now['page'] is None or not (Path(env['XDG_RUNTIME_DIR']) / env['WAYLAND_DISPLAY']).exists(): await asyncio.sleep(.5)
        p = now['p'] = await asyncio.create_subprocess_exec('/usr/lib/usbkit/overlay', env=env, stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE, limit=1 << 20)
        try:
            tell(now['page'])
            async for x in p.stdout:
                try:
                    d = json.loads(x)
                    if 'open' in d:
                        now['open'] = '%' + json.dumps(d['open'])
                        for ws in list(pages): await asyncio.wait_for(ws.send_str(now['open']), 2)
                        continue
                    if d.get('hide'): await hide()
                    for ws in list(pages): await asyncio.wait_for(ws.send_str('!' + d['page']), 2)
                except (OSError, RuntimeError, ValueError, KeyError, asyncio.TimeoutError) as e: print('Overlay:', repr(e), flush=True)
        finally:
            if p.returncode is None: p.kill()
            await p.wait()
        print('The overlay stopped. Starting it again.', flush=True); await asyncio.sleep(2)


# ---------- Task Manager
KNOWN = {'brave': 'Brave', 'spotify': 'Spotify', 'claude-desktop': 'Claude Code app', 'claude': 'Claude Code'}
TICK, SIZE, seen = os.sysconf('SC_CLK_TCK'), os.sysconf('SC_PAGE_SIZE'), {}


def processes():
    """{name: {pids, time, mem}}. Programs of yours by name, everything Selmora needs to run as one."""
    out, me = {}, os.getuid()
    for d in Path('/proc').iterdir():
        if not d.name.isdigit(): continue
        try:
            uid = d.stat().st_uid; s = (d / 'stat').read_text(); comm = s[s.index('(') + 1:s.rindex(')')]; f = s[s.rindex(')') + 2:].split()
            args = (d / 'cmdline').read_bytes().split(b'\0')[0].decode(errors='replace')
            tty = int(f[4]) >> 8 & 0xfff; k = None
            if uid == me:
                k = next((v for q, v in KNOWN.items() if args.rsplit('/', 1)[-1] == q or f'/{q}/' in args), None)
                if not k and 136 <= tty <= 143: k = 'Terminal' if comm == 'bash' else comm     # started in a terminal
            g = out.setdefault(k or 'Selmora', {'pids': [], 't': 0, 'mem': 0, 'own': bool(k)}); g['pids'].append(int(d.name)); g['t'] += int(f[11]) + int(f[12])
            try: g['mem'] += next(int(x.split()[1]) for x in (d / 'smaps_rollup').read_text().split('\n') if x.startswith('Pss:')) * 1024
            except (OSError, StopIteration): g['mem'] += int(f[21]) * SIZE if uid else 0
        except (OSError, ValueError, IndexError): pass    # it ended meanwhile
    return out


async def tasks(req):
    if req.method == 'POST':
        n = (await req.json())['end']; g = (await asyncio.to_thread(processes)).get(n)
        if not g: raise ValueError('It has already ended.')
        if not g['own']: raise ValueError('Selmora needs this to run.')
        for sig in (signal.SIGTERM, signal.SIGKILL):
            for p in g['pids']:
                try: os.kill(p, sig)
                except ProcessLookupError: pass
            for _ in range(15):
                await asyncio.sleep(.2); left = (await asyncio.to_thread(processes)).get(n, {'pids': []})['pids']; g['pids'] = [p for p in g['pids'] if p in left]
                if not g['pids']: return web.json_response({})
        raise ValueError('It does not want to end.')
    P = await asyncio.to_thread(processes); t = time.monotonic(); L = []; cores = os.cpu_count() or 1
    for n, g in P.items():
        t0, c0 = seen.get(n, (t, g['t'])); L.append({'n': n, 'own': g['own'], 'mem': g['mem'], 'cpu': round(max(0, g['t'] - c0) / TICK / (t - t0) * 100 / cores, 1) if t > t0 else 0})
    seen.clear(); seen.update({n: (t, g['t']) for n, g in P.items()})
    return web.json_response({'list': sorted(L, key=lambda x: (not x['own'], -x['mem']))})


def routes(): return [web.get('/api/tasks', tasks), web.post('/api/tasks', tasks)]
