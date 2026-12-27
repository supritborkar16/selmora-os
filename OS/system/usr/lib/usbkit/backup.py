"""Opens the PC backup made in Windows by Backup/backup.ps1, and brings files back from it.

The backup is only ever read. Its password stays in the memory of the helper until the backup is closed,
the drive is unplugged or the PC is switched off.
"""
import asyncio, json, os, re, shutil
from datetime import datetime
from pathlib import Path
from aiohttp import web

MEDIA, HOME = Path('/run/selmora'), Path.home()
CACHE = Path(os.environ['XDG_RUNTIME_DIR']) / 'backup-cache'   # in memory, gone after a restart
BACK = HOME / 'Restored'
now = {'drive': None, 'pw': '', 'snaps': []}                    # the open backup
job = {'n': 0, 'busy': False, 'name': '', 'err': '', 'to': ''}  # the last thing brought back


def repo(d): return MEDIA / d / 'Selmora backup/repo'


def drives():
    try: return sorted(x for x in os.listdir(MEDIA) if os.path.ismount(MEDIA / x) and (repo(x) / 'config').is_file())
    except OSError: return []


def close():
    now.update(drive=None, pw='', snaps=[]); shutil.rmtree(CACHE, ignore_errors=True)


def cmd(drive, *a):
    # choom: if memory runs out, this ends before the desktop does.
    return ['choom', '-n', '800', '--', 'restic', '-r', str(repo(drive)), '--no-lock', '--quiet', '--cache-dir', str(CACHE), *a]


async def restic(*a, drive=None, pw=None, to=asyncio.subprocess.PIPE):
    # The password goes in through a pipe, never on a command line where other programs could see it.
    p = await asyncio.create_subprocess_exec(*cmd(drive or now['drive'], *a), stdin=asyncio.subprocess.PIPE, stdout=to, stderr=asyncio.subprocess.PIPE)
    out, err = await p.communicate(((pw or now['pw']) + '\n').encode())
    if p.returncode: print('restic', a[0], p.returncode, err.decode(errors='replace')[-500:], flush=True)
    return p.returncode, out


def lines(b):
    return [json.loads(x) for x in b.decode().splitlines() if x[:1] == '{']


def inside(p):
    """C:\\Users\\me as the backup names it: /C/Users/me"""
    return '/' + p[0] + p[2:].replace('\\', '/').rstrip('/') if re.match(r'[A-Za-z]:\\', p) else p


def item(x):
    return {'n': x['name'], 'p': x['path'], 'dir': x['type'] == 'dir', 'size': x.get('size', 0), 't': datetime.fromisoformat(x['mtime']).timestamp()}


def snap(s):
    x = next((x for x in now['snaps'] if x['id'] == s), None)
    if not x: raise ValueError('That backup is not open.')
    return x


def ready():
    if now['drive'] and now['drive'] not in drives(): close()
    if not now['drive']: raise ValueError('The backup is not open. Is the drive still plugged in?')


async def look(req):
    if now['drive'] and now['drive'] not in drives(): close()
    return web.json_response({'drives': drives(), 'open': now['drive'], 'snaps': [{'id': x['id'], 't': x['t']} for x in now['snaps']], 'job': job})


async def ls(req):
    ready(); s, p = snap(req.query['s']), req.query.get('p', '')
    if q := req.query.get('q', '').strip():
        word = re.sub(r'([\\*?\[])', r'\\\1', q)
        r, out = await restic('find', '--json', '--ignore-case', '-s', s['id'], f'*{word}*')
        if r: raise ValueError('The search did not work. Is the drive still plugged in?')
        found = [m for x in json.loads(out or b'[]') for m in x['matches']]
        roots = tuple(s['roots'])
        got = [item({'name': m['path'].rsplit('/', 1)[1]} | m) for m in found if m['path'].startswith(tuple(x + '/' for x in roots)) or m['path'] in roots]
    elif not p:
        return web.json_response({'items': [{'n': x.rsplit('/', 1)[1], 'p': x, 'dir': True, 'size': 0, 't': 0} for x in s['roots']]})
    else:
        r, out = await restic('ls', '--json', s['id'], p)
        if r: raise ValueError('That folder could not be read. Is the drive still plugged in?')
        got = [item(x) for x in lines(out) if x.get('path', '').rpartition('/')[0] == p]
    got.sort(key=lambda x: (not x['dir'], x['n'].lower()))
    return web.json_response({'items': got[:2000], 'more': max(0, len(got) - 2000)})


async def bring(s, p, free):
    """Copies one file or folder into Restored. It gets its name only when it is whole."""
    part = BACK / '.coming-back'
    try:
        r, out = await restic('ls', '--json', '--recursive', s, p)
        L = [x for x in lines(out) if x.get('path')]; me = next((x for x in L if x['path'] == p), None)
        if r or not me: raise ValueError('It could not be read from the backup.')
        need = sum(x.get('size', 0) for x in L if x['type'] == 'file'); v = os.statvfs(HOME)
        if need + (50 << 20) > v.f_bavail * v.f_frsize: raise ValueError('There is not enough room on the stick for it.')
        BACK.mkdir(exist_ok=True)
        if part.exists(): await asyncio.to_thread(shutil.rmtree, part)
        part.mkdir(); to = part / me['name']
        if me['type'] == 'dir':
            r, _ = await restic('restore', f'{s}:{p}', '--verify', '--target', str(to))
            def mine():   # Windows rules about who may open a file mean nothing here
                for d, _, F in os.walk(to):
                    os.chmod(d, 0o755)
                    for f in F:
                        if not os.path.islink(os.path.join(d, f)): os.chmod(os.path.join(d, f), 0o644)
            to.mkdir(exist_ok=True); await asyncio.to_thread(mine)
        else:
            with open(to, 'wb') as f:
                r, _ = await restic('dump', s, p, to=f); f.flush(); await asyncio.to_thread(os.fsync, f.fileno())
            t = item(me)['t']; os.utime(to, (t, t))
            if not r and to.stat().st_size != me['size']: r = 1
        if r: raise ValueError('It did not come back whole, so nothing was kept. Is the drive still plugged in?')
        await asyncio.to_thread(os.sync)
        end = free(BACK / me['name']); to.rename(end); job['to'] = end.name
    except (OSError, ValueError, KeyError) as e:
        job['err'] = getattr(e, 'strerror', None) or str(e)
    finally:
        await asyncio.to_thread(shutil.rmtree, part, True); job['busy'] = False


def routes(free):
    async def act(req):
        d = await req.json(); op = d['op']
        if op == 'close':
            if job['busy']: raise ValueError('Wait until your files are back.')
            close()
        elif op == 'open':
            if d['drive'] not in drives(): raise ValueError('That drive is gone. Plug it in again.')
            if not d['pw'] or '\n' in d['pw'] or '\r' in d['pw']: raise ValueError('That password is not right.')
            if job['busy']: raise ValueError('Wait until your files are back.')
            r, out = await restic('snapshots', '--json', drive=d['drive'], pw=d['pw'])
            if r == 12: raise ValueError('That password is not right.')
            if r: raise ValueError('The backup did not open. Check it in Windows.')
            S = []
            for x in json.loads(out) or []:
                S.append({'id': x['id'], 't': datetime.fromisoformat(x['time']).timestamp(), 'roots': [inside(p) for p in x['paths']]})
            now.update(drive=d['drive'], pw=d['pw'], snaps=sorted(S, key=lambda x: -x['t']))
        elif op == 'bring':
            ready(); s, p = snap(d['s']), d['p']
            if not any(p == x or p.startswith(x + '/') for x in s['roots']): raise ValueError('That is not in this backup.')
            if job['busy']: raise ValueError('One thing at a time. Wait until the last one is back.')
            job.update(n=job['n'] + 1, busy=True, name=p.rsplit('/', 1)[1], err='', to='')
            job_task.append(asyncio.create_task(bring(s['id'], p, free))); del job_task[:-1]
        else: raise ValueError('Unknown action.')
        return await look(req)
    return [web.get('/api/backup', look), web.get('/api/backup/ls', ls), web.post('/api/backup', act)]


job_task = []   # keeps the running job from being thrown away
