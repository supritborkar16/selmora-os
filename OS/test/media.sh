#!/bin/sh
# Real players for OS/test/media.mjs: Brave with a page that plays like YouTube Music, a stand-in for Spotify, a real sound system
# without a speaker, and the real desktop. Runs inside an image of the "root" stage:
#   docker run -d --name media-page -p 127.0.0.1:9341:9223 -v "$PWD:/src:ro" IMAGE sh -c 'tr -d "\r" < /src/OS/test/media.sh > /tmp/m.sh; sh /tmp/m.sh'
set -e
python3 -c 'import dbus_fast' 2>/dev/null || { apt-get update; apt-get install -y python3-dbus-fast; } >/dev/null 2>&1   # an older image
tr -d '\r' < /src/OS/test/setups.sh | sed '/^cat > \/tmp\/go.sh/,$d' > /tmp/prep.sh; sh -e /tmp/prep.sh
mkdir -p /tmp/site /run/m; chown kit /tmp/site /run/m; chmod 700 /run/t
cat > /tmp/files.py <<'P'
import math, struct, wave, zlib
w = wave.open('/tmp/site/a.wav', 'wb'); w.setparams((1, 2, 48000, 0, 'NONE', ''))
w.writeframes(b''.join(struct.pack('<h', int(12000 * math.sin(2 * math.pi * 1500 * i / 48000))) for i in range(48000 * 120))); w.close()
c = lambda k, d: struct.pack('>I', len(d)) + k + d + struct.pack('>I', zlib.crc32(k + d))
open('/tmp/site/c.png', 'wb').write(b'\x89PNG\r\n\x1a\n' + c(b'IHDR', struct.pack('>IIBBBBB', 256, 256, 8, 2, 0, 0, 0)) + c(b'IDAT', zlib.compress((b'\0' + b'\xff\x20\x90' * 256) * 256)) + c(b'IEND', b''))
open('/tmp/site/index.html', 'w').write('''<title>Player</title><audio src="a.wav" autoplay loop></audio><script>
let n=1;const a=document.querySelector('audio'),s=()=>navigator.mediaSession.metadata=new MediaMetadata({title:'Web song '+n,artist:'Web artist',artwork:[{src:'c.png',sizes:'256x256',type:'image/png'}]});s();
navigator.mediaSession.setActionHandler('nexttrack',()=>{n++;s();a.currentTime=0});navigator.mediaSession.setActionHandler('previoustrack',()=>{n--;s();a.currentTime=0})</script>''')
P
python3 /tmp/files.py; chown -R kit /tmp/site
cat > /tmp/fake.py <<'P'
# Speaks like Spotify does. Commands come in through /run/m/spotify: play, pause, quit.
import asyncio, os
from dbus_fast.aio import MessageBus
from dbus_fast.service import ServiceInterface, method, dbus_property
from dbus_fast import PropertyAccess, Variant
R = PropertyAccess.READ
class Root(ServiceInterface):
    @dbus_property(access=R)
    def Identity(self) -> 's': return 'Spotify'
class Player(ServiceInterface):
    st, n = 'Paused', 1
    def say(self): self.emit_properties_changed({'PlaybackStatus': self.st, 'Metadata': self.Metadata})
    @dbus_property(access=R)
    def PlaybackStatus(self) -> 's': return self.st
    @dbus_property(access=R)
    def Position(self) -> 'x': return 30000000
    @dbus_property(access=R)
    def CanGoNext(self) -> 'b': return True
    @dbus_property(access=R)
    def CanGoPrevious(self) -> 'b': return True
    @dbus_property(access=R)
    def Metadata(self) -> 'a{sv}': return {'mpris:trackid': Variant('s', '/com/spotify/track/x'), 'mpris:length': Variant('t', 200000000), 'xesam:title': Variant('s', f'Spot <b>song</b> {self.n}'), 'xesam:artist': Variant('as', ['One', 'Two']), 'mpris:artUrl': Variant('s', 'https://i.scdn.co/image/none')}
    @method()
    def Play(self): self.st = 'Playing'; self.say()
    @method()
    def Pause(self): self.st = 'Paused'; self.say()
    @method()
    def Next(self): self.n += 1; self.say()
    @method()
    def Previous(self): self.n -= 1; self.say()
async def main():
    bus = await MessageBus().connect(); p = Player('org.mpris.MediaPlayer2.Player')
    bus.export('/org/mpris/MediaPlayer2', Root('org.mpris.MediaPlayer2')); bus.export('/org/mpris/MediaPlayer2', p)
    await bus.request_name('org.mpris.MediaPlayer2.spotify'); os.mkfifo('/run/m/spotify')
    fd = os.open('/run/m/spotify', os.O_RDWR | os.O_NONBLOCK); stop = asyncio.Event()
    def go():
        for w in os.read(fd, 99).decode().split(): {'play': p.Play, 'pause': p.Pause, 'quit': stop.set}[w]()
    asyncio.get_running_loop().add_reader(fd, go); await stop.wait()
asyncio.run(main())
P
cat > /tmp/all.sh <<'X2'
export WLR_BACKENDS=headless WLR_RENDERER=pixman LIBGL_ALWAYS_SOFTWARE=1 HOME=/home/kit XDG_RUNTIME_DIR=/run/t; cd
pipewire & sleep 1; wireplumber & pipewire-pulse & sleep 2
pw-cli create-node adapter '{ factory.name=support.null-audio-sink node.name=speaker media.class=Audio/Sink object.linger=true audio.position=[FL FR] }' >/dev/null
cp /tmp/site/a.wav /home/kit/Music/Mine.wav
labwc & sleep 2; export WAYLAND_DISPLAY=wayland-0
python3 -m http.server -d /tmp/site 8000 >/dev/null 2>&1 &
python3 /tmp/fake.py &
( while :; do rm -f /run/m/brave; mkfifo /run/m/brave; read x < /run/m/brave; [ "$x" = quit ] && pkill -f brave-prof; [ "$x" = open ] && brave-browser --no-sandbox --no-first-run --ozone-platform=wayland --autoplay-policy=no-user-gesture-required --password-store=basic --user-data-dir=/tmp/brave-prof http://localhost:8000/ >/tmp/brave.log 2>&1 & done ) &
exec sh /tmp/go.sh
X2
tr -d '\r' < /src/OS/test/setups.sh | sed "1,/^cat > \/tmp\/go.sh/d;/^X\$/,\$d;s/--headless=new/--headless=new --autoplay-policy=no-user-gesture-required/" > /tmp/go.sh
sed -i 's#^exec chromium#echo $$ > /run/t/desktop.pid; &#' /tmp/go.sh   # so the helper knows which player is the desktop itself
exec su kit -s /bin/sh -c 'dbus-run-session -- sh /tmp/all.sh'
