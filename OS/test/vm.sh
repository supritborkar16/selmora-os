#!/bin/bash
# Inside the test container: starts a throwaway copy of the system, with two "disks of the PC" that must not change.
# DISK is never written: all changes go to a temporary layer.
set -e
cd /tmp
mkdir -p d; printf '/home/kit bind\n' > d/persistence.conf; echo 'do not touch' > d/mine
truncate -s 64M p1 p2; mkfs.ext4 -q -L persistence -d d p1; mkfs.ext4 -q -L linuxroot -d d p2
# As if that PC had been switched off without warning: just looking at it can then write to it.
for p in p1 p2; do debugfs -w -R 'feature needs_recovery' $p 2>/dev/null; done
truncate -s 140M pc.img; printf 'label: gpt\nstart=2048,size=131072,name=persistence\nstart=133120,size=131072\n' | sfdisk -q pc.img
dd if=p1 of=pc.img bs=1M seek=1 conv=notrunc status=none; dd if=p2 of=pc.img bs=1M seek=65 conv=notrunc status=none
sha256sum pc.img | cut -c1-16 > before
# SIZE=57G: a stick bigger than the system, so the space has to grow. SLOW=1: as slow as a cheap USB stick.
[ -e run.qcow2 ] || qemu-img create -q -f qcow2 -b "$DISK" -F "${FMT:-qcow2}" run.qcow2 $SIZE
S=; [ "${SLOW:-0}" = 1 ] && S=,throttling.bps-read=14000000,throttling.iops-read=900,throttling.bps-write=5000000,throttling.iops-write=${WIOPS:-12}
cp /usr/share/OVMF/OVMF_VARS_4M.fd vars.fd
FW=(-drive if=pflash,format=raw,readonly=on,file=/usr/share/OVMF/OVMF_CODE_4M.fd -drive if=pflash,format=raw,file=vars.fd)
[ "${BIOS:-0}" = 1 ] && FW=()
T=(); T0=(); N=
# USB: more drives in the USB ports, given as files. They are not written to either.
i=0; for u in $USB; do T0+=(-drive file=$u,format=raw,if=none,id=u$i,snapshot=on -device usb-storage,drive=u$i,id=stick$i); i=$((i+1)); done
[ "${DOOR:-1}" = 1 ] && N=,hostfwd=tcp:${PORT:+127.0.0.1}:${PORT:-9223}-:9223 && T=(-device virtio-serial -chardev file,id=t,path=/tmp/report.txt -device virtserialport,chardev=t,name=usbkit.test)
qemu-system-x86_64 -machine q35,accel=kvm -cpu host -smp 4 -m "${RAM:-1500}" "${FW[@]}" \
  -drive file=run.qcow2,if=none,id=d,cache=writeback"$S" -device qemu-xhci -device usb-storage,drive=d,bootindex=1 \
  -drive file=pc.img,format=raw,if=none,id=pc -device nvme,drive=pc,serial=pc \
  "${T0[@]}" -device usb-tablet -device usb-kbd -device virtio-vga,xres=1280,yres=720 -display none \
  -nic user,model=virtio-net-pci"$N" "${T[@]}" -qmp unix:/tmp/qmp,server=on,wait=off -monitor none -serial none &
echo $! > pid; wait $! || true
[ -z "$PORT" ] || exit 0   # started without a container
sleep infinity
