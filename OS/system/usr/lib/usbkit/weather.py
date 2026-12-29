"""Real weather from Open-Meteo, free and without an account. Used by the helper.

Nothing is asked until you choose a city in Settings, and then only while a weather widget is on the screen.
The service gets the place, rounded to about a kilometre, and nothing about you.
"""
import asyncio, json, os, time
from pathlib import Path
from aiohttp import web, ClientSession, ClientTimeout, ClientError

FILE = Path.home() / '.usbkit/weather.json'
FRESH, AGAIN = 1800, 60       # seconds: ask again after half an hour, or a minute after it failed
try: have = json.loads(FILE.read_text())
except (OSError, ValueError): have = {}
if not isinstance(have, dict): have = {}
tried, lock = [0.0], asyncio.Lock()


def keep():
    try:
        FILE.parent.mkdir(exist_ok=True); t = FILE.with_suffix('.new'); t.write_text(json.dumps(have)); os.replace(t, FILE)
    except OSError as e: print('Weather was not saved:', e, flush=True)


async def ask(url, **q):
    try:
        async with ClientSession(timeout=ClientTimeout(total=12)) as s, s.get(url, params=q) as r:
            if r.status == 200: return await r.json()
    except (OSError, ValueError, ClientError, asyncio.TimeoutError): pass
    raise ValueError('The weather service did not answer. Is there internet?')


async def update():
    async with lock:   # several widgets ask at the same time
        p, w = have.get('place'), have.get('now')
        if not p or (w and 0 <= time.time() - w['t'] < FRESH) or (tried[0] and time.monotonic() - tried[0] < AGAIN): return
        tried[0] = time.monotonic()
        try:
            r = await ask('https://api.open-meteo.com/v1/forecast', latitude=p['lat'], longitude=p['lon'], timezone='auto', forecast_days=1,
                          current='temperature_2m,weather_code,is_day', daily='temperature_2m_max,temperature_2m_min')
            c, d = r['current'], r['daily']
            new = {'t': time.time(), 'temp': float(c['temperature_2m']), 'code': int(c['weather_code']), 'day': bool(c['is_day']),
                   'max': float(d['temperature_2m_max'][0]), 'min': float(d['temperature_2m_min'][0])}
        except (ValueError, KeyError, TypeError, IndexError): return   # the old one stays, with its time
        if have.get('place') == p: have['now'] = new; tried[0] = 0; keep()


async def weather(req):
    if req.method == 'POST':
        d = await req.json()
        if 'find' in d:
            n = str(d['find']).strip()[:80]
            if len(n) < 2: raise ValueError('Type at least two letters.')
            r = await ask('https://geocoding-api.open-meteo.com/v1/search', name=n, count=8, language='en')
            return web.json_response({'list': [{'n': x['name'], 'in': ', '.join(y for y in (x.get('admin1'), x.get('country')) if y and y != x['name']),
                                                'lat': round(x['latitude'], 2), 'lon': round(x['longitude'], 2)} for x in r.get('results') or []]})
        p = d['place']
        have.clear(); tried[0] = 0
        if p: have['place'] = {'n': str(p['n'])[:80], 'in': str(p['in'])[:120], 'lat': float(p['lat']), 'lon': float(p['lon'])}
        keep()
    await update()
    return web.json_response({'place': have.get('place'), 'now': have.get('now')})


def routes(): return [web.get('/api/weather', weather), web.post('/api/weather', weather)]
