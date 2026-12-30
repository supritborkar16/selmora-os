#!/bin/sh
# The real window system, desktop, overlay and Brave without a screen, for OS/test/keys.mjs. Runs inside an image of the "root" stage:
#   docker run -d --name keys-page -p 127.0.0.1:9351:9223 -v "$PWD:/src:ro" IMAGE sh -c 'tr -d "\r" < /src/OS/test/keys.sh > /tmp/k.sh; sh /tmp/k.sh'
set -e
tr -d '\r' < /src/OS/test/setups.sh | sed '/^cat > \/tmp\/go.sh/,$d' > /tmp/prep.sh; sh -e /tmp/prep.sh
for f in /usr/lib/usbkit/* /src/OS/system/etc/xdg/labwc/rc.xml; do [ -f $f ] && tr -d '\r' < $f > /tmp/x && if [ "${f##*/}" = rc.xml ]; then cp /tmp/x /etc/xdg/labwc/rc.xml; else cat /tmp/x > $f; fi; done
mkdir -p /etc/gtk-3.0; tr -d '\r' < /src/OS/system/etc/gtk-3.0/settings.ini > /etc/gtk-3.0/settings.ini
sed -i 's#/usr/bin/brave-browser#/usr/bin/brave-browser --no-sandbox#' /usr/lib/usbkit/open
chmod 700 /run/t; mkdir -p /tmp/site; echo '<title>Paper</title><body style="background:#cde"><textarea autofocus style="width:90%;height:300px;font-size:30px"></textarea><script>const t=document.querySelector("textarea");onfocus=()=>t.focus();t.oninput=()=>fetch("/said?"+encodeURIComponent(t.value))</script>' > /tmp/site/index.html
sed -n '/^python3 -c "/,/^asyncio.run/p' /src/OS/test/setups.sh | tr -d '\r' > /tmp/fwd.sh
cat > /tmp/all.sh <<'X'
export WLR_BACKENDS=headless WLR_LIBINPUT_NO_DEVICES=1 WLR_RENDERER=pixman LIBGL_ALWAYS_SOFTWARE=1 HOME=/home/kit XDG_RUNTIME_DIR=/run/t USBKIT_KEY=test; cd
echo "$DBUS_SESSION_BUS_ADDRESS" > /run/t/bus
( while :; do /usr/lib/usbkit/helper; sleep 1; done ) >> /tmp/helper.log 2>&1 &
# Two window systems: the outer one is the PC's screen and keyboard, so labwc inside it gets real key codes. See press.py.
mkdir -p /run/t/out /tmp/plain; echo '<labwc_config><keyboard><keybind key="W-F12"><action name="None"/></keybind></keyboard><windowRules><windowRule identifier="*" serverDecoration="no"><action name="ToggleFullscreen"/></windowRule></windowRules></labwc_config>' > /tmp/plain/rc.xml
chmod 700 /run/t/out; XDG_RUNTIME_DIR=/run/t/out labwc -C /tmp/plain > /tmp/outer.log 2>&1 &
for i in $(seq 80); do [ -S /run/t/out/wayland-0 ] && break; sleep .1; done; sleep .3
XDG_RUNTIME_DIR=/run/t/out WAYLAND_DISPLAY=wayland-0 wlr-randr --output HEADLESS-1 --custom-mode 1600x900
# OUTS=2: two screens and no real keys, for Windows+P. Screens that are windows themselves stand still when hidden.
if [ "$OUTS" = 2 ]; then WLR_HEADLESS_OUTPUTS=2 labwc > /tmp/labwc.log 2>&1 &
else WLR_BACKENDS=wayland WAYLAND_DISPLAY=/run/t/out/wayland-0 labwc > /tmp/labwc.log 2>&1 & fi
for i in $(seq 80); do [ -S /run/t/wayland-0 ] && break; sleep .1; done; export WAYLAND_DISPLAY=wayland-0
python3 -m http.server -d /tmp/site 8000 > /tmp/site.log 2>&1 &
( while sleep 1; do wlrctl toplevel find state:focused || wlrctl toplevel focus app_id:chrome-127.0.0.1__-Default; done ) >/dev/null 2>&1 &
sh /tmp/fwd.sh &
exec chromium --kiosk --app='http://127.0.0.1:7070/?k=test' --ozone-platform=wayland --no-sandbox --no-first-run --password-store=basic --user-data-dir=/tmp/prof --force-dark-mode \
  --remote-debugging-port=9222 --remote-allow-origins='*' > /tmp/page.log 2>&1
X
exec su kit -s /bin/sh -c 'dbus-run-session -- sh /tmp/all.sh'
