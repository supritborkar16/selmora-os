#!/bin/bash
# Sends this PC's battery to the virtual machine: "87 1" is 87 percent and plugged in. battery.ps1 does the same on Windows.
# Started by run.sh. Ends when the virtual machine does.
name=${1:-usbkit-vm}; P=${POWER:-/sys/class/power_supply}
now() {
  local d full='' on=0
  for d in "$P"/*; do case $(cat "$d/type" 2>/dev/null) in
    # A mouse or headset has a battery too, and says "Device".
    Battery) [ "$(cat "$d/scope" 2>/dev/null)" = Device ] || [ -n "$full" ] || full=$(cat "$d/capacity" 2>/dev/null) ;;
    Mains|USB*) [ "$(cat "$d/online" 2>/dev/null)" != 1 ] || on=1 ;;
  esac; done
  # A PC without a battery sends nothing, and the desktop then shows no battery.
  [ -z "$full" ] || echo "$full $on"
}
last=; n=0
while [ -n "$(docker ps -q -f "name=^$name\$")" ]; do
  b=$(now)
  # At every change, and now and then again in case the desktop has started anew.
  if [ -n "$b" ] && { [ "$b" != "$last" ] || [ $((n++ % 15)) = 0 ]; }; then echo "$b"; last=$b; fi
  sleep 2
done | docker exec -i "$name" sh -c 'cat > /tmp/battery.in'
