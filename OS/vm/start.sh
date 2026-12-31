#!/bin/bash
# Runs the disk in a virtual machine; its screen is a window, or a web page on port 6080.
set -e
FW=()
if [ "${BIOS:-0}" != 1 ]; then cp /usr/share/OVMF/OVMF_VARS_4M.fd /tmp/vars.fd
  FW=(-drive if=pflash,format=raw,readonly=on,file=/usr/share/OVMF/OVMF_CODE_4M.fd -drive if=pflash,format=raw,file=/tmp/vars.fd); fi
# The test port gives full control of the desktop, so it is only there when asked for (run.ps1 -Test, run.sh --test).
T=(-device virtio-serial); N=
if [ "${TEST:-0}" = 1 ]; then N=,hostfwd=tcp::9223-:9223
  T+=(-chardev file,id=t,path=/disk/report.txt -device virtserialport,chardev=t,name=usbkit.test); fi
# The battery of the PC outside: battery.ps1 or battery.sh writes it into this pipe, the desktop reads it.
rm -f /tmp/battery.in /tmp/battery.out; mkfifo /tmp/battery.in /tmp/battery.out
T+=(-chardev pipe,id=bat,path=/tmp/battery -device virtserialport,chardev=bat,name=selmora.battery)
# WINDOW=1: a real window on the desktop of the PC, drawn by the graphics card when there is one: /dev/dxg in Windows (WSLg), /dev/dri in Linux.
# Otherwise the screen is a web page, which works anywhere but is slow.
# The X of the window is off: it would cut the power while files are being saved. Shut down from the desktop.
if [ "${WINDOW:-0}" = 1 ]; then
  GPU="virtio-vga"; GL=off
  if [ "${GL3D:-1}" = 1 ] && { [ -e /dev/dxg ] || [ -d /dev/dri ]; }; then GPU="virtio-vga-gl"; GL=on; fi
  SCREEN=(-device "$GPU,xres=${W:-1920},yres=${H:-1080}" -display "${UI:-gtk},gl=$GL${UIOPT-,show-menubar=off,zoom-to-fit=on,full-screen=on,window-close=off}")
else
  printf %s "$SCREENPW" > /tmp/pw
  SCREEN=(-device "virtio-vga,xres=${W:-1920},yres=${H:-1080}" -object secret,id=pw,file=/tmp/pw -vnc 127.0.0.1:0,password-secret=pw)
fi
# Sound goes to the PC when it can: through WSLg in Windows, and run.sh puts the sound of Linux in the same place.
A=none,id=snd; if [ -S /mnt/wslg/PulseServer ]; then A=pa,id=snd,server=unix:/mnt/wslg/PulseServer; fi
T+=(-audiodev "$A" -device intel-hda -device hda-output,audiodev=snd)
[ "${SNAP:-0}" = 1 ] && T+=(-snapshot)   # throwaway: nothing is saved
[ "${WINDOW:-0}" = 1 ] || websockify --web /usr/share/novnc 6080 127.0.0.1:5900 >/tmp/novnc.log 2>&1 &
exec env LD_PRELOAD=/cursor.so qemu-system-x86_64 -name "Selmora OS" -machine q35,accel=kvm -cpu host -smp "${CPUS:-6}" -m "${RAM:-2560}" "${FW[@]}" \
  -drive file=/disk/usbkit.qcow2,if=none,id=d -device qemu-xhci -device usb-storage,drive=d,bootindex=1,removable=on \
  -device usb-tablet -device usb-kbd "${SCREEN[@]}" \
  -nic user,model=virtio-net-pci"$N" -rtc base="${RTC:-utc}" \
  "${T[@]}" \
  -qmp unix:/tmp/qmp,server=on,wait=off -monitor none -serial none
