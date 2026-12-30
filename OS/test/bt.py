"""Bluetooth pairing against a made-up BlueZ, which asks and stalls like a real one. Inside an image of the "root" stage, takes seconds:
  docker run --rm -v "$PWD:/src:ro" IMAGE dbus-run-session -- python3 /src/OS/test/bt.py"""
import asyncio, os, sys
os.environ['DBUS_SYSTEM_BUS_ADDRESS'] = os.environ['DBUS_SESSION_BUS_ADDRESS']
sys.path.insert(0, '/src/OS/system/usr/lib/usbkit')
import system
from dbus_fast import Message, MessageType, Variant
from dbus_fast.aio import MessageBus

A, bad = '/org/bluez/hci0', 0
def ok(n, v):
    global bad
    print('ok  ' if v else 'BAD ', n); bad += not v
def dev(n, icon, uuids=()): return {'org.bluez.Device1': {k: Variant('b' if isinstance(v, bool) else 'as' if isinstance(v, list) else 'n' if isinstance(v, int) else 's', v) for k, v in
    {'Name': n, 'Alias': n, 'Address': '00', 'Icon': icon, 'Paired': False, 'Connected': False, 'RSSI': -40, 'UUIDs': list(uuids)}.items() if v != ''}}
objs = {A: {'org.bluez.Adapter1': {'Powered': Variant('b', True), 'Discovering': Variant('b', False)}},
        A + '/buds': dev('Buds', 'audio-headset'), A + '/plain': dev('Plain', '', ['0000110b-0000-1000-8000-00805f9b34fb']), A + '/phone': dev('Phone', 'phone'), A + '/off': dev('Off', 'audio-headset')}
mode, calls, agent = {'stall': False, 'empty': False}, [], [None]

async def main():
    bus = await MessageBus().connect(); await bus.request_name('org.bluez')
    async def serve(m):
        calls.append(m.member); out = Message.new_method_return(m)
        if m.member == 'GetManagedObjects':
            if mode['stall']: return
            out = Message.new_method_return(m, 'a{oa{sa{sv}}}', [{} if mode['empty'] else objs])
        elif m.member == 'RegisterAgent': agent[0] = m.sender
        elif m.member == 'Pair':
            if m.path.endswith('/off'): out = Message.new_error(m, 'org.bluez.Error.AuthenticationFailed', 'no')
            else:
                r = await bus.call(Message(destination=agent[0], path='/selmora/agent', interface='org.bluez.Agent1', member='RequestConfirmation', signature='ou', body=[m.path, 723004]))
                if r.message_type == MessageType.ERROR: out = Message.new_error(m, 'org.bluez.Error.AuthenticationCanceled', 'no')
                else: objs[m.path]['org.bluez.Device1']['Paired'] = Variant('b', True)
        await bus.send(out)
    def hear(m):
        if m.message_type == MessageType.METHOD_CALL and m.interface.startswith('org.bluez') or m.member == 'GetManagedObjects' and m.message_type == MessageType.METHOD_CALL or m.interface == 'org.freedesktop.DBus.Properties' and m.message_type == MessageType.METHOD_CALL:
            asyncio.get_running_loop().create_task(serve(m)); return True
    bus.add_message_handler(hear)
    b = system.Blue(); here = [False]; system.adapter = lambda: here[0]
    ok('no adapter: there is no Bluetooth', (await b.show())['has'] is False)
    here[0] = True; s = await b.show(); ok('the list', s['has'] and s['on'] and len(s['list']) == 4 and s['wait'] == 0)
    for n in ('buds', 'plain'):
        asked = []
        async def watch():
            while True: asked.append(b.ask); await asyncio.sleep(.01)
        w = asyncio.create_task(watch()); await asyncio.wait_for(b.do({'do': 'join', 'id': f'{A}/{n}'}), 5); w.cancel()
        ok(f'{n}: pairs without a question', not any(asked) and objs[f'{A}/{n}']['org.bluez.Device1']['Paired'].value)
    t = asyncio.create_task(b.do({'do': 'join', 'id': A + '/phone'})); await asyncio.sleep(.3)
    ok('a phone is still asked for the same number', b.ask == {'same': '723004'}); mode['stall'] = True
    old = system.Blue.call
    async def quick(self, *a, wait=20, **k): return await old(self, *a, wait=min(wait, .5), **k) if a[2] == 'GetManagedObjects' else await old(self, *a, wait=wait, **k)
    system.Blue.call = quick
    s = await b.show(); await asyncio.sleep(.2); s = await b.show()
    ok('busy: the list stays, and it is not called missing', s['has'] and s['on'] and len(s['list']) == 4 and s['wait'] > 0 and s['ask'] == {'same': '723004'})
    here[0] = False; s = await b.show(); ok('the adapter starts again: still there', s['has'] and len(s['list']) == 4); here[0] = True
    mode['stall'] = False; mode['empty'] = True; ok('BlueZ just started: still there', (await b.show())['has']); mode['empty'] = False
    await b.do({'answer': True}); await asyncio.wait_for(t, 5); ok('yes pairs the phone', objs[A + '/phone']['org.bluez.Device1']['Paired'].value)
    ok('not busy any more', (await b.show())['wait'] == 0)
    try: await b.do({'do': 'join', 'id': A + '/off'}); e = ''
    except ValueError as x: e = str(x)
    ok('a failure says what to do with earbuds: ' + e[:60], 'Off did not pair' in e and 'case' in e and b.busy == '')
    calls.clear(); await b.do({'search': 1}); await b.show(True); ok('search again starts over', calls.index('StopDiscovery') < calls.index('StartDiscovery'))
    here[0] = False; b.there = -99; ok('taken out: there is no Bluetooth', (await b.show())['has'] is False)
    print(f'{bad} BAD' if bad else 'all good'); sys.stdout.flush(); os._exit(bool(bad))
asyncio.run(asyncio.wait_for(main(), 50))
