"""What is playing in any program: Spotify, YouTube Music or a video in Brave. Used by the helper.

Programs that play something say so on the session bus, in one common way (MPRIS). This picks the one to show,
tells the desktop about it, and passes play, pause, next and previous on to it.
"""
import asyncio, hashlib, json, os, stat, time
from pathlib import Path
from urllib.parse import unquote, urlsplit
from aiohttp import web

NAME, PLAYER, DBUS = 'org.mpris.MediaPlayer2.', 'org.mpris.MediaPlayer2.Player', 'org.freedesktop.DBus'
PATH = '/org/mpris/MediaPlayer2'
now = {'bus': None, 'all': {}, 'cur': None, 'say': 'null', 'cover': None, 'asked': False}   # cur: the bus name of the one that is shown
some = asyncio.Event()


async def call(to, path, face, member, sig='', *body):
    from dbus_fast import Message, MessageType
    if not now['bus']: raise ValueError('Nothing is playing.')
    try: r = await asyncio.wait_for(now['bus'].call(Message(destination=to, path=path, interface=face, member=member, signature=sig, body=list(body))), 3)
    except asyncio.TimeoutError: raise ValueError('The player did not answer.')
    if r.message_type == MessageType.ERROR: raise ValueError('The player did not do that.')
    return r.body


async def props(name, face): return {k: v.value for k, v in (await call(name, PATH, DBUS + '.Properties', 'GetAll', 's', face))[0].items()}


def words(x): return ', '.join(map(str, x)) if isinstance(x, list) else str(x or '')


async def look(mine):
    """Asks every player how it is doing. mine: the process of the desktop page, whose own songs are not news to it."""
    names = [n for n in (await call(DBUS, '/org/freedesktop/DBus', DBUS, 'ListNames'))[0] if n.startswith(NAME)]
    new = {}
    for n in names:
        old = now['all'].get(n, {})
        try:
            if (pid := old.get('pid')) is None: pid = (await call(DBUS, '/org/freedesktop/DBus', DBUS, 'GetConnectionUnixProcessID', 's', n))[0]
            if pid == mine: continue
            app = old.get('app') or (await props(n, NAME[:-1])).get('Identity') or n[len(NAME):].split('.')[0].title()
            p = await props(n, PLAYER)
        except ValueError: continue   # it just closed, or hangs
        m = {k: v.value for k, v in (p.get('Metadata') or {}).items()}
        on, title = p.get('PlaybackStatus') == 'Playing', words(m.get('xesam:title'))
        if not on and (not title or p.get('PlaybackStatus') == 'Stopped'): continue   # open, but nothing in it
        length = int(m.get('mpris:length') or 0) / 1e6
        new[n] = {'pid': pid, 'app': app, 'on': on, 'n': title or app, 'a': words(m.get('xesam:artist')) or app,
                  'len': length if 0 < length < 172800 else 0, 'pos': max(0, int(p.get('Position') or 0) / 1e6), 'art': words(m.get('mpris:artUrl')),
                  'track': m.get('mpris:trackid'), 'next': p.get('CanGoNext', True), 'prev': p.get('CanGoPrevious', True), 'seek': p.get('CanSeek', False),
                  'since': old['since'] if on and old.get('on') else time.monotonic() if on else 0}
    now['all'] = new
    # The one that started last. When all are silent, the one that was shown stays.
    on = [n for n in new if new[n]['on']]
    now['cur'] = max(on, key=lambda n: new[n]['since']) if on else now['cur'] if now['cur'] in new else next(iter(new), None)
    return new.get(now['cur'])


def cover(url):
    """An address the desktop can show. Spotify gives a web address, a browser gives a file."""
    now['cover'] = None
    u = urlsplit(url)
    if u.scheme == 'https':
        # Spotify sometimes gives an old address that no longer works.
        return url.replace('https://open.spotify.com/image/', 'https://i.scdn.co/image/') if not set(url) & set('"\'\\() \n') else ''
    if u.scheme != 'file': return ''
    p = Path(unquote(u.path))
    try: s = p.stat()
    except (OSError, ValueError): return ''
    if not stat.S_ISREG(s.st_mode): return ''
    now['cover'] = p
    return '/api/cover?' + hashlib.sha256(f'{p}{s.st_mtime_ns}{s.st_size}'.encode()).hexdigest()[:16]


async def tell(pages, was):
    """Says it only when something changed. The desktop counts the seconds by itself in between."""
    o = now['all'].get(now['cur']); t = time.monotonic(); say = None
    if o: say = {'id': now['cur'], **{k: o[k] for k in ('app', 'on', 'n', 'a', 'len')}, 'art': cover(o['art'])}
    pos = o['pos'] if o else 0
    due = was['pos'] + (t - was['t'] if o and o['on'] else 0)
    # After a button the desktop has already shown what it expects, so it always hears what really happened.
    if say == was['say'] and abs(pos - due) < 1.5 and not now['asked']: return
    now['asked'] = False
    was.update(say=say, pos=pos, t=t)
    now['say'] = json.dumps(say and {**say, 'pos': pos})
    for ws in list(pages):
        try: await asyncio.wait_for(ws.send_str('~' + now['say']), 2)
        except (OSError, RuntimeError, asyncio.TimeoutError): pass


def current():
    """For a desktop page that just opened: how far the song is by now, not when it was last said."""
    d = json.loads(now['say']); o = now['all'].get(now['cur'])
    if d and o: d['pos'] = o['pos']
    return '~' + json.dumps(d)


async def watch(pages, desktop):
    from dbus_fast import Message, MessageType
    from dbus_fast.aio import MessageBus
    was = {'say': None, 'pos': 0, 't': 0}

    def heard(m):
        if m.message_type != MessageType.SIGNAL: return
        if m.path == PATH or (m.member == 'NameOwnerChanged' and m.body[0].startswith(NAME)): some.set()
    while True:
        try:
            bus = now['bus'] = await MessageBus(bus_address=os.environ.get('DBUS_SESSION_BUS_ADDRESS') or f"unix:path={os.environ['XDG_RUNTIME_DIR']}/bus").connect()
            bus.add_message_handler(heard)
            for r in (f"type='signal',path='{PATH}'", f"type='signal',sender='{DBUS}',member='NameOwnerChanged',arg0namespace='{NAME[:-1]}'"):
                await call(DBUS, '/org/freedesktop/DBus', DBUS, 'AddMatch', 's', r)
            while bus.connected:
                some.clear(); await look(desktop()); await tell(pages, was)
                # Now and then without being told, because not every program says when you jump to another place in a song.
                try: await asyncio.wait_for(some.wait(), 5 if any(o['on'] for o in now['all'].values()) else 60)
                except asyncio.TimeoutError: pass
                await asyncio.sleep(.12)   # changes come in bunches
        except Exception as e: print('Music:', repr(e), flush=True)
        if now['bus']: now['bus'].disconnect()
        now.update(bus=None, all={}, cur=None); await tell(pages, was)
        await asyncio.sleep(5)


async def media(req):
    d = await req.json(); op = d['op']
    if op == 'hush':   # a song of the desktop itself starts
        # All of them, also those that look silent: one may have started a moment ago.
        await asyncio.gather(*(call(n, PATH, PLAYER, 'Pause') for n in now['all']), return_exceptions=True)
        now['asked'] = True; some.set()
        return web.json_response({})
    n = d['id']; o = now['all'].get(n)
    if not o: raise ValueError('That player was closed.')
    if op == 'next' and not o['next']: raise ValueError(f"{o['app']} has nothing to play next.")
    if op == 'prev' and not o['prev']:
        if not o['seek']: raise ValueError(f"{o['app']} has nothing before this.")
        await call(n, PATH, PLAYER, 'SetPosition', 'ox', o['track'], 0)   # back to its start
    else: await call(n, PATH, PLAYER, {'play': 'Play', 'pause': 'Pause', 'next': 'Next', 'prev': 'Previous'}[op])
    now['asked'] = True; some.set()
    return web.json_response({})


async def art(req):
    p = now['cover']
    if not p: raise ValueError('There is no picture.')
    with open(p, 'rb') as f: b = f.read(8 << 20)
    kind = next((t for s, t in ((b'\x89PNG', 'image/png'), (b'\xff\xd8\xff', 'image/jpeg'), (b'GIF8', 'image/gif'), (b'RIFF', 'image/webp')) if b.startswith(s)), None)
    if not kind: raise ValueError('That is not a picture.')
    return web.Response(body=b, content_type=kind, headers={'Cache-Control': 'max-age=3600'})


async def hear(req):
    """The sound that goes to the speaker, for the moving bars. It runs only while the bars are on the screen."""
    ws = web.WebSocketResponse(); await ws.prepare(req)
    p = await asyncio.create_subprocess_exec('pw-record', '-P', '{ stream.capture.sink=true node.name=selmora-bars }', '--rate', '48000', '--channels', '1',
        '--format', 's16', '--latency', '30ms', '--raw', '-', stdin=asyncio.subprocess.DEVNULL, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.DEVNULL)

    async def pump():
        try:
            while True: await ws.send_bytes(await p.stdout.readexactly(3200))
        except (asyncio.IncompleteReadError, OSError, RuntimeError): pass
        await ws.close()
    job = asyncio.create_task(pump())
    try:
        async for _ in ws: pass
    finally:
        job.cancel()
        if p.returncode is None: p.kill()
        await p.wait()
    return ws


def routes(): return [web.post('/api/media', media), web.get('/api/cover', art), web.get('/api/hear', hear)]
