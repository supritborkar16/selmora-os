"""Settings of the computer itself: is the internet really there, Bluetooth, sound devices, screen light. Used by the helper."""
import asyncio, json, os, platform, socket, struct, time
from pathlib import Path
from aiohttp import web, ClientSession, ClientTimeout

HOME = Path.home()
NOTE = HOME / '.usbkit/network.txt'      # what was wrong the last times, so a fault can be looked at later in Windows
CHECK = 'network-test.debian.org'        # Debian's own page for this. It answers one fixed sentence.
NET = {'net': 'off', 'fixed': False}     # off, look, full, page (a sign-in page), names (addresses are not found), none


async def run(*a):
    p = await asyncio.create_subprocess_exec(*a, stdin=asyncio.subprocess.DEVNULL, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.DEVNULL)
    try: out, _ = await asyncio.wait_for(p.communicate(), 15)
    except asyncio.TimeoutError:
        p.kill(); await p.wait(); return 1, ''
    return p.returncode, out.decode(errors='replace')


# ---------- Internet. "Connected" only says that the Wi-Fi box was reached, so this looks further.
def text(p):
    try: return Path(p).read_text()
    except OSError: return ''


def routes_out():
    """The ways out of this PC. Empty: not connected. It changes with every new connection."""
    four = [' '.join(x[:3]) for x in map(str.split, text('/proc/net/route').split('\n')[1:]) if len(x) > 7 and x[1] == '00000000' and x[7] == '00000000']
    six = [x[9] + ' ' + x[4] for x in map(str.split, text('/proc/net/ipv6_route').split('\n')) if len(x) > 9 and x[0] == '0' * 32 and x[1] == '00' and x[9] != 'lo']
    return four + six


async def reach(host, port):
    try:
        _, w = await asyncio.wait_for(asyncio.open_connection(host, port), 4); w.close(); return True
    except (OSError, asyncio.TimeoutError): return False


async def look():
    try: await asyncio.wait_for(asyncio.get_running_loop().getaddrinfo(CHECK, 80), 8)
    except (OSError, asyncio.TimeoutError):
        return 'names' if any(await asyncio.gather(reach('1.1.1.1', 443), reach('8.8.8.8', 443))) else 'none'
    try:
        async with ClientSession(timeout=ClientTimeout(total=8)) as s, s.get(f'http://{CHECK}/nm', allow_redirects=False) as r:
            return 'full' if r.status == 200 and b'NetworkManager is online' in await r.content.read(200) else 'page'
    except (OSError, asyncio.TimeoutError, ValueError): pass
    except Exception as e: print('Network check:', e, flush=True)
    return 'full' if any(await asyncio.gather(reach('1.1.1.1', 443), reach('8.8.8.8', 443), reach('deb.debian.org', 443))) else 'none'


async def other_names():
    """The Wi-Fi gives a name server that does not answer: use public ones, until the next connection."""
    done = False
    for x in (await run('nmcli', '-t', '-f', 'DEVICE,TYPE,STATE', 'device'))[1].split('\n'):
        x = x.split(':')
        if len(x) == 3 and x[1] in ('wifi', 'ethernet') and x[2] == 'connected':
            done |= not (await run('nmcli', 'device', 'modify', x[0], 'ipv4.ignore-auto-dns', 'yes', 'ipv4.dns', '1.1.1.1 8.8.8.8', 'ipv6.ignore-auto-dns', 'yes'))[0]
    return done


async def note(state):
    show = (await run('nmcli', '-f', 'GENERAL.TYPE,GENERAL.STATE,IP4,IP6', 'device', 'show'))[1]
    old = text(NOTE)[-20000:]
    try:
        NOTE.parent.mkdir(exist_ok=True)
        NOTE.write_text(f"{old}\n== {time.strftime('%Y-%m-%d %H:%M:%S')} {state}\n{show}\n{text('/etc/resolv.conf')}")
    except OSError: pass


async def watch_net():
    was, wait, tried = None, 0, 0
    while True:
        try:
            now = routes_out() and [routes_out(), text('/etc/resolv.conf')]   # another way out, or other name servers
            if not now: NET.update(net='off', fixed=False); was = None
            else:
                if now != was: NET.update(net='look', fixed=False); was, wait, tried = now, 0, 0
                if wait <= 0:
                    s = await look(); tried += 1
                    # Right after connecting, the first look can come too early. Only the second one counts.
                    if s == 'names' and tried > 1 and not NET['fixed'] and await other_names():
                        await note(s); await asyncio.sleep(2); s = await look(); NET['fixed'] = True; was = [routes_out(), text('/etc/resolv.conf')]
                    if s != 'full' and tried == 1: wait = 2
                    else:
                        if s not in ('full', NET['net']): await note(s)
                        NET['net'] = s; wait = 120 if s == 'full' else 10
        except Exception as e: print('Network check:', repr(e), flush=True)
        await asyncio.sleep(2); wait -= 2


# ---------- Bluetooth, through BlueZ
# What to do on the device, for each kind that BlueZ knows.
QUIET = ('audio-', 'input-mouse', 'input-gaming')   # these have no screen and no keys, so they cannot be asked for a number
SOUND = ('0000110b', '0000111e', '00001108')        # what they offer, for those that do not say what kind they are
def tip(kind):
    if kind.startswith('audio-'): return 'Earbuds: put both in the case, open the lid and hold the button until the light flashes. Headphones or a speaker: hold the Bluetooth or power button until the light flashes. If they join your phone instead, switch off Bluetooth on the phone.'
    if kind.startswith('input-'): return 'Hold its Bluetooth or Connect button until the light flashes.'
    if kind in ('phone', 'computer'): return 'Open the Bluetooth settings on it, keep them open, and say yes to the question it shows.'
    return 'Put it in pairing mode. On most devices you hold a button until a light flashes.'


def adapter():
    """Is there Bluetooth in this PC? The kernel knows, also while BlueZ is too busy to answer."""
    return any(Path('/sys/class/bluetooth').glob('hci*'))


class Blue:
    def __init__(self): self.bus = None; self.objs = {}; self.ask = None; self.reply = None; self.seen = 0; self.busy = ''; self.lock = asyncio.Lock(); self.known = self.at = None; self.there = -99; self.late = 0

    async def call(self, path, face, member, sig='', body=(), wait=20):
        from dbus_fast import Message, MessageType
        try: r = await asyncio.wait_for(self.bus.call(Message(destination='org.bluez', path=path, interface=face, member=member, signature=sig, body=list(body))), wait)
        except asyncio.TimeoutError: raise ValueError('The device did not answer.')
        if r.message_type == MessageType.ERROR: raise ValueError(f'{r.error_name.split(".")[-1]}: {r.body[0] if r.body else ""}')
        return r.body

    async def start(self):
        async with self.lock:
            if self.bus and self.bus.connected: return
            from dbus_fast import BusType
            from dbus_fast.aio import MessageBus
            self.bus = await MessageBus(bus_type=BusType.SYSTEM).connect()
            self.bus.add_message_handler(self.agent); self.known = None

    async def look(self):
        """Everything BlueZ knows now. None when there is no Bluetooth, or no answer yet: then "late" says since when."""
        now = time.monotonic()
        if adapter(): self.there = now
        elif now - self.there > 20: self.objs = {}; self.at = None; self.late = 0; return None   # it is away for a moment when it starts again
        try:
            await self.start()
            objs = (await self.call('/', 'org.freedesktop.DBus.ObjectManager', 'GetManagedObjects', wait=5))[0]
            if not any('org.bluez.Adapter1' in x for x in objs.values()): raise ValueError('BlueZ has no adapter yet.')
        except (OSError, ValueError, EOFError) as e:   # busy with pairing, or starting: what was known stays
            if not self.late: self.late = now; print('Bluetooth is busy:', repr(e), flush=True)
            return self.at
        self.late = 0
        self.objs = {p: {f: {k: v.value for k, v in d.items()} for f, d in x.items()} for p, x in objs.items()}
        if self.known != self.bus.unique_name:   # say who answers questions while pairing
            try:
                await self.call('/org/bluez', 'org.bluez.AgentManager1', 'RegisterAgent', 'os', ['/selmora/agent', 'KeyboardDisplay'])
                await self.call('/org/bluez', 'org.bluez.AgentManager1', 'RequestDefaultAgent', 'o', ['/selmora/agent'])
            except ValueError as e: print('Bluetooth agent:', e, flush=True)
            self.known = self.bus.unique_name
        self.at = next(p for p in sorted(self.objs) if 'org.bluez.Adapter1' in self.objs[p]); return self.at

    def agent(self, m):
        """Questions from a device that is being paired. Only a device you clicked may ask."""
        from dbus_fast import Message, MessageType
        if m.message_type != MessageType.METHOD_CALL or m.path != '/selmora/agent' or m.interface != 'org.bluez.Agent1': return None
        k, b = m.member, m.body
        if k in ('Release', 'Cancel'):
            self.ask = None
            if self.reply and not self.reply.done(): self.reply.set_result(False)
            return Message.new_method_return(m)
        no = Message.new_error(m, 'org.bluez.Error.Rejected', 'No')
        if not b or b[0] != self.busy:
            # A device that is already paired may use its own services again.
            if k == 'AuthorizeService' and self.objs.get(b[0], {}).get('org.bluez.Device1', {}).get('Paired'): return Message.new_method_return(m)
            return no
        if k == 'AuthorizeService': return Message.new_method_return(m)
        # You clicked Pair, and earbuds have nothing to show. Asking you would only take longer than they wait.
        if k in ('RequestConfirmation', 'RequestAuthorization') and self.quiet(b[0]): return Message.new_method_return(m)
        if k in ('DisplayPasskey', 'DisplayPinCode'):
            self.ask = {'show': f'{b[1]:06d}' if isinstance(b[1], int) else b[1]}; return Message.new_method_return(m)
        if k in ('RequestConfirmation', 'RequestAuthorization', 'RequestPinCode', 'RequestPasskey'):
            asyncio.get_running_loop().create_task(self.question(m)); return True
        return no

    def quiet(self, p):
        d = self.objs.get(p, {}).get('org.bluez.Device1', {}); kind = d.get('Icon', '')
        return kind.startswith(QUIET) or not kind and any(u.lower().startswith(SOUND) for u in d.get('UUIDs', []))

    async def question(self, m):
        from dbus_fast import Message
        k, b = m.member, m.body
        self.ask = {'same': f'{b[1]:06d}'} if k == 'RequestConfirmation' else {'allow': True} if k == 'RequestAuthorization' else {'type': k == 'RequestPasskey'}
        self.reply = asyncio.get_running_loop().create_future()
        try: a = await asyncio.wait_for(self.reply, 60)
        except asyncio.TimeoutError: a = False
        self.ask = None; out = None
        if k == 'RequestPinCode' and isinstance(a, str) and 0 < len(a) <= 16: out = Message.new_method_return(m, 's', [a])
        elif k == 'RequestPasskey' and isinstance(a, str) and a.isdigit() and len(a) <= 6: out = Message.new_method_return(m, 'u', [int(a)])
        elif k in ('RequestConfirmation', 'RequestAuthorization') and a is True: out = Message.new_method_return(m)
        self.bus.send(out or Message.new_error(m, 'org.bluez.Error.Rejected', 'No'))

    async def put(self, path, face, k, sig, v):
        from dbus_fast import Variant
        await self.call(path, 'org.freedesktop.DBus.Properties', 'Set', 'ssv', [face, k, Variant(sig, v)])

    async def show(self, scan=False):
        a = await self.look()
        wait = round(time.monotonic() - self.late, 1) if self.late else 0
        if not a: return {'has': bool(self.late), 'on': False, 'list': [], 'ask': None, 'busy': '', 'wait': wait}
        A = self.objs[a]['org.bluez.Adapter1']
        if scan and A['Powered'] and not self.late:
            self.seen = time.monotonic()
            if not A['Discovering'] and not self.busy:
                try: await self.call(a, 'org.bluez.Adapter1', 'StartDiscovery'); asyncio.get_running_loop().create_task(self.stop(a))
                except ValueError: pass   # it is already looking
        out = []
        for p, x in self.objs.items():
            d = x.get('org.bluez.Device1')
            if not d or not p.startswith(a + '/'): continue
            # Things without a name are other people's beacons. They would only fill the list.
            if not d.get('Name') and not d['Paired']: continue
            if not d['Paired'] and not d['Connected'] and 'RSSI' not in d and p != self.busy: continue
            out.append({'id': p, 'n': d.get('Alias') or d['Address'], 'kind': d.get('Icon', ''), 'paired': d['Paired'], 'on': d['Connected'],
                        'bat': x.get('org.bluez.Battery1', {}).get('Percentage')})
        out.sort(key=lambda d: (not d['on'], not d['paired'], d['n'].lower()))
        return {'has': True, 'on': A['Powered'], 'list': out[:40], 'ask': self.ask, 'busy': self.busy, 'wait': wait}

    async def stop(self, a):
        """Looking for devices costs power and disturbs music, so it ends when nobody looks at the list."""
        while time.monotonic() - self.seen < 12 and not self.busy: await asyncio.sleep(2)
        try: await self.call(a, 'org.bluez.Adapter1', 'StopDiscovery')
        except ValueError: pass

    async def do(self, d):
        a = await self.look()
        if not a: raise ValueError('Bluetooth is busy. Try again in a moment.' if self.late else 'Selmora found no Bluetooth in this PC.')
        if 'search' in d:   # from the start, so a device that only just began to call is heard sooner
            if not self.busy:
                try: await self.call(a, 'org.bluez.Adapter1', 'StopDiscovery')
                except ValueError: pass
            return
        if 'on' in d:
            if d['on']:
                try:   # it can be switched off one level lower, like in flight mode
                    with open('/dev/rfkill', 'wb', buffering=0) as f: f.write(struct.pack('IBBBB', 0, 2, 3, 0, 0))
                    await asyncio.sleep(.5)
                except OSError: pass
            await self.put(a, 'org.bluez.Adapter1', 'Powered', 'b', bool(d['on'])); return
        if 'answer' in d:
            if self.reply and not self.reply.done(): self.reply.set_result(d['answer'])
            return
        p = d['id']; D = self.objs.get(p, {}).get('org.bluez.Device1')
        if not D: raise ValueError('That device is gone. Switch it on and wait until it is in the list.')
        if d['do'] == 'forget': await self.call(a, 'org.bluez.Adapter1', 'RemoveDevice', 'o', [p]); return
        if d['do'] == 'leave': await self.call(p, 'org.bluez.Device1', 'Disconnect'); return
        if d['do'] != 'join': raise ValueError('That is not possible.')
        if self.busy: raise ValueError('Another device is being connected. Wait a moment.')
        self.busy = p
        try:
            if not D['Paired']:
                try: await self.call(p, 'org.bluez.Device1', 'Pair', wait=75)
                except ValueError as e:
                    print('Bluetooth pairing:', e, flush=True)
                    raise ValueError(f"{D.get('Alias') or 'It'} did not pair. {tip(D.get('Icon', '') or ('audio-' if self.quiet(p) else ''))} Then press Pair again.")
                await self.put(p, 'org.bluez.Device1', 'Trusted', 'b', True)   # so it comes back by itself
            try: await self.call(p, 'org.bluez.Device1', 'Connect', wait=40)
            except ValueError as e:
                print('Bluetooth connection:', e, flush=True)
                raise ValueError('It is paired, but did not connect. Switch it on and try again.')
        finally: self.busy = ''; self.ask = None


blue = Blue()


async def bluetooth(req):
    if req.method == 'POST': await blue.do(await req.json())
    return web.json_response(await blue.show('scan' in req.query))


# ---------- Sound devices, light and what this PC is
async def devices():
    r, out = await run('pw-dump')
    outs, ins, first = [], [], {}
    try: all = json.loads(out) if not r else []
    except ValueError: all = []
    for x in all:
        for m in x.get('metadata') or []:
            if m.get('key', '').startswith('default.audio.') and isinstance(m.get('value'), dict): first[m['key'][14:]] = m['value'].get('name')
    for x in all:
        p = (x.get('info') or {}).get('props') or {}; k = p.get('media.class')
        if k in ('Audio/Sink', 'Audio/Source'):
            (outs if k == 'Audio/Sink' else ins).append({'id': x['id'], 'n': p.get('node.description') or p.get('node.name', '?'), 'on': p.get('node.name') == first.get('sink' if k == 'Audio/Sink' else 'source')})
    return outs, ins


def room():
    """Free and total room for your files: the private space, and SELMORA when it is there."""
    all = {os.stat(p).st_dev: os.statvfs(p) for p in (HOME, HOME / 'Documents') if os.path.isdir(p)}.values()
    return sum(v.f_bavail * v.f_frsize for v in all), sum(v.f_blocks * v.f_frsize for v in all)


def about():
    dmi = lambda n: text('/sys/class/dmi/id/' + n).strip()
    cpu = next((x.split(':', 1)[1].strip() for x in text('/proc/cpuinfo').split('\n') if x.startswith('model name')), '')
    mem = int(next((x.split()[1] for x in text('/proc/meminfo').split('\n') if x.startswith('MemTotal')), 0)) * 1024
    free, size = room()
    return {'pc': dmi('product_name'), 'cpu': cpu, 'mem': mem, 'linux': platform.release(), 'free': free, 'size': size}


def address():
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        try: s.connect(('1.1.1.1', 53)); return s.getsockname()[0]   # sends nothing, only asks which address would be used
        except OSError: return ''


def routes(lights, level):
    async def pc(req):
        if req.method == 'POST':
            d = await req.json()
            if 'dev' in d:
                if (await run('wpctl', 'set-default', str(int(d['dev']))))[0]: raise ValueError('That sound device did not work.')
            for k, low in (('screen', .02), ('kbd', 0)):
                if k in d:
                    for p in lights(k):
                        top = level(p)[1]; (p / 'brightness').write_text(str(round(top * max(low, min(1, float(d[k]) / 100)) + (.49 if low else 0))))
            if 'mic' in d: await run('wpctl', 'set-mute', '@DEFAULT_AUDIO_SOURCE@', '0' if d['mic'] else '1')
            if set(d) <= {'screen', 'kbd'}: return web.json_response({})
        outs, ins = await devices()
        light = {k: round(100 * level(q[0])[0] / level(q[0])[1]) if (q := lights(k)) else None for k in ('screen', 'kbd')}
        mic = 'MUTED' not in (await run('wpctl', 'get-volume', '@DEFAULT_AUDIO_SOURCE@'))[1]
        return web.json_response({**light, 'outs': outs, 'ins': ins, 'mic': mic, 'about': {**about(), 'ip': address()}})
    return [web.get('/api/pc', pc), web.post('/api/pc', pc), web.get('/api/bt', bluetooth), web.post('/api/bt', bluetooth)]
