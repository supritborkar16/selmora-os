#!/bin/bash
# Starts the system on Linux in a virtual machine, full screen in its own window. The same as run.ps1 on Windows.
# Nothing on this PC is touched: it only sees its own disk file.
# Ctrl+Alt+F switches between full screen and a small window. Shut down with the power icon in the dock.
#   --browser     shows it in a web page instead (slow)     --no-browser  shows nothing, only gives the address
#   --throwaway   saves nothing                             --old-pc      starts it like a PC without UEFI
#   --no-gpu      draws with the processor, for when the window stays black
#   --test        opens a door for automatic tests. Never use it with a real login inside.
set -uo pipefail
here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); BROWSER=0; OPEN=1; SNAP=0; BIOS=0; GPU=1; TEST=0
for a in "$@"; do case $a in
  --browser) BROWSER=1 ;; --no-browser) BROWSER=1; OPEN=0 ;; --throwaway) SNAP=1 ;; --old-pc) BIOS=1 ;; --no-gpu) GPU=0 ;; --test) TEST=1 ;;
  *) echo "Unknown option: $a. The options are at the top of OS/run.sh."; exit 2 ;;
esac; done
docker info >/dev/null 2>&1 || { echo 'Docker does not answer. Start it, and check that you may use it without sudo: docker info'; exit 1; }
[ -e /dev/kvm ] || { echo 'There is no /dev/kvm. Turn on virtualization (VT-x or SVM) in the BIOS, then: sudo modprobe kvm_intel (or kvm_amd)'; exit 1; }
[ -f "$here/out/usbkit.qcow2" ] || { echo 'There is no system yet. Build it first: OS/build.sh'; exit 1; }
docker build -q -f "$here/Dockerfile" --target vm -t usbkit-vm "$(dirname "$here")" || exit 1
docker exec usbkit-vm python3 /qmp.py off >/dev/null 2>&1; docker wait usbkit-vm >/dev/null 2>&1
docker rm -f usbkit-vm >/dev/null 2>&1
# RTC: like a real Windows PC, whose clock holds the local time.
# label=disable: without it, Fedora and others do not let the container see the folder and the screen.
opt=(--device /dev/kvm --security-opt label=disable -e "BIOS=$BIOS" -e "SNAP=$SNAP" -e "RTC=$(date +%FT%T)" -v "$here/out:/disk")
[ $TEST = 0 ] || opt+=(-e TEST=1 -p 127.0.0.1:9223:9223)
run=${XDG_RUNTIME_DIR:-/run/user/$(id -u)}
if [ $BROWSER = 0 ]; then
  way=${WAYLAND_DISPLAY:-}; case $way in ''|/*) ;; *) way=$run/$way ;; esac
  if [ -S "$way" ]; then
    opt+=(-e WINDOW=1 -e XDG_RUNTIME_DIR=/tmp -e WAYLAND_DISPLAY=/tmp/wayland-host -v "$way:/tmp/wayland-host")
  elif [ -n "${DISPLAY:-}" ] && [ -d /tmp/.X11-unix ]; then
    # The key to an X screen is filed under the name of the PC, so the container takes the same name.
    opt+=(-e WINDOW=1 -e "DISPLAY=$DISPLAY" --hostname "$(uname -n)" -v /tmp/.X11-unix:/tmp/.X11-unix)
    x=${XAUTHORITY:-$HOME/.Xauthority}; [ ! -f "$x" ] || opt+=(-e XAUTHORITY=/tmp/xauth -v "$x:/tmp/xauth:ro")
  else echo 'No window possible here, using the browser page.'; BROWSER=1; fi
fi
gpu=()
if [ $BROWSER = 1 ]; then
  # A new password for the screen each time, so other programs and web pages cannot look in.
  SCREENPW=$(LC_ALL=C tr -dc a-hjkmnp-z2-9 < /dev/urandom | head -c 8); export SCREENPW
  opt+=(-e SCREENPW -p 127.0.0.1:6080:6080)
else
  # start.sh looks for the sound of the PC in this place, which is where Windows has it.
  [ ! -S "$run/pulse/native" ] || opt+=(-v "$run/pulse/native:/mnt/wslg/PulseServer")
  c=${XDG_CONFIG_HOME:-$HOME/.config}/pulse/cookie; [ ! -f "$c" ] || opt+=(-e PULSE_COOKIE=/tmp/pulse-cookie -v "$c:/tmp/pulse-cookie:ro")
  # Draw with the graphics card. NVIDIA's own driver does not work inside the container, so such a card is left out.
  [ $GPU = 0 ] || for d in /sys/class/drm/renderD*; do
    [ -e "$d" ] && [ "$(basename "$(readlink -f "$d/device/driver")")" != nvidia ] && gpu+=(--device "/dev/dri/${d##*/}")
  done
fi
up() { docker run -d --name usbkit-vm "${opt[@]}" "$@" usbkit-vm && sleep 3 && [ -n "$(docker ps -q -f name=^usbkit-vm$)" ]; }
if ! up ${gpu[@]+"${gpu[@]}"}; then
  echo 'It did not start:'; docker logs usbkit-vm; [ ${#gpu[@]} -gt 0 ] || exit 1
  echo 'Trying again without the graphics card.'; docker rm -f usbkit-vm >/dev/null 2>&1
  up || { echo 'It did not start:'; docker logs usbkit-vm; exit 1; }
fi
# Tells the desktop how full this PC's battery is. It ends by itself when the virtual machine does.
setsid bash "$here/vm/battery.sh" </dev/null >/dev/null 2>&1 &
if [ $BROWSER = 1 ]; then
  url="http://127.0.0.1:6080/vnc.html#autoconnect=true&resize=scale&password=$SCREENPW"; echo "$url"
  [ $OPEN = 0 ] || xdg-open "$url" >/dev/null 2>&1 || true
fi
