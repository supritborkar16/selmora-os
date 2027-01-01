#!/bin/bash
# After a rebuild: puts the new system in place but carries your files, settings and login over.
set -euo pipefail
cd /disk
( cd new; sha256sum --quiet -c usbkit.sha256 ) || { echo "The new disk was damaged on its way out of Docker. Nothing was replaced. Build again."; exit 1; }
rm new/usbkit.sha256
if [ -f usbkit.qcow2 ] && [ "${FRESH:-0}" != 1 ]; then
  qemu-img convert -O raw usbkit.qcow2 /tmp/old.img; qemu-img convert -O raw new/usbkit.qcow2 /tmp/new.img
  part() { sfdisk -J "$1" | python3 -c 'import json,sys;p=json.load(sys.stdin)["partitiontable"]["partitions"];p=next(x for x in p if x.get("name") in ("persistence","selmora-data"));print(p["start"],p["size"])'; }
  read -r os oz < <(part /tmp/old.img); read -r ns nz < <(part /tmp/new.img)
  [ "$oz" = "$nz" ] || { echo "The space for your files changed size. Nothing was replaced."; exit 1; }
  # Clear the new, empty area first, so no leftovers mix with your data.
  fallocate --punch-hole --offset $((ns*512)) --length $((nz*512)) /tmp/new.img
  dd if=/tmp/old.img of=/tmp/new.img bs=1M iflag=skip_bytes,count_bytes oflag=seek_bytes skip=$((os*512)) seek=$((ns*512)) count=$((oz*512)) conv=notrunc,sparse status=none
  qemu-img convert -O qcow2 /tmp/new.img new/usbkit.qcow2; echo "Your files and settings were kept."
fi
# The one before stays, in case the new one turns out bad.
[ ! -f usbkit.qcow2 ] || mv -f usbkit.qcow2 usbkit-before.qcow2
mv new/usbkit.qcow2 usbkit.qcow2; mv new/sizes.txt sizes.txt
