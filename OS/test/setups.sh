#!/bin/sh
# The real desktop and helper without a virtual machine, for OS/test/setups.mjs. Runs inside an image of the "root" stage.
# It puts today's files in place the way the Dockerfile does.
set -e
cp -r "/src/OS sample/desktop.html" "/src/OS sample/engine" "/src/OS sample/walls" /opt/usbkit/
cp /src/OS/system/opt/usbkit/engine/*.js /opt/usbkit/engine/; install -m755 /src/OS/system/usr/lib/usbkit/* /usr/lib/usbkit/; install -m755 /src/OS/system/usr/local/bin/* /usr/local/bin/
tr -d '\r' < /src/OS/Dockerfile | sed -n '/^COPY \["OS sample\/walls/,/^FROM/{/^COPY\|^FROM\|^#/d;s/^RUN //;p}' > /tmp/build.sh; sh -e /tmp/build.sh
printf '#!/bin/sh\necho "$@" >> /tmp/systemctl\n' > /usr/local/bin/systemctl; chmod +x /usr/local/bin/systemctl
chmod -R a+rX /opt/usbkit; mkdir -p /run/t; chown kit /run/t
cat > /tmp/go.sh <<'X'
export HOME=/home/kit XDG_RUNTIME_DIR=/run/t USBKIT_KEY=test; cd
/usr/lib/usbkit/helper & sleep 2
python3 -c "
import asyncio
async def p(r,w):
    try:
        while d:=await r.read(65536): w.write(d); await w.drain()
    except OSError: pass
    w.close()
async def c(r,w):
    a,b=await asyncio.open_connection('127.0.0.1',9222); await asyncio.gather(p(r,b),p(a,w))
async def m():
    s=await asyncio.start_server(c,'0.0.0.0',9223); await s.serve_forever()
asyncio.run(m())" &
exec chromium --headless=new --no-sandbox --remote-debugging-port=9222 --remote-allow-origins='*' --window-size=1920,1080 --user-data-dir=/tmp/prof 'http://127.0.0.1:7070/?k=test'
X
exec su kit -s /bin/sh -c 'sh /tmp/go.sh'
