#!/bin/bash
# Runs inside Docker. Turns /rootfs into one disk that starts on new (UEFI, Secure Boot) and old (BIOS) PCs.
#   1  tiny area for the old-PC starter   2  selmora-boot: chooses which system starts, see grub.cfg
#   3  selmora-a: the read-only system    4  selmora-data: your settings and logins
# The first start on a real stick adds the rest, see /usr/lib/usbkit/grow:
#   5  selmora-b: room for the next system    6  SELMORA: your documents, which Windows and other PCs can open too
set -euo pipefail
mkdir -p /work /out; cd /work
echo usbkit > /rootfs/etc/hostname
printf '127.0.0.1 localhost\n127.0.1.1 usbkit\n::1 localhost\n' > /rootfs/etc/hosts
ln -sf /run/NetworkManager/resolv.conf /rootfs/etc/resolv.conf
: > /rootfs/etc/machine-id

mkdir -p esp/live boot/EFI/BOOT boot/EFI/debian
cp /rootfs/boot/vmlinuz-* esp/live/vmlinuz
cp /rootfs/boot/initrd.img-* esp/live/initrd.img
# first.txt lists what every start reads. It goes at the front of the system, so a slow stick can read it in one go.
Z=(-comp zstd -Xcompression-level "${ZLEVEL:-15}" -b 256K -noappend -no-progress -quiet)
( cd /rootfs; while read -r p; do case $p in ''|'#'*) ;; *) compgen -G "$p" || true ;; esac; done < /first.txt ) | sort -u > first
[ "$(wc -l < first)" -gt 200 ]   # an empty list would only make it slow again, and nobody would notice
sed 's/[\\ ]/\\&/g; s/$/ 100/' first > order
tar -C /rootfs --no-recursion -cf - -T first | tar -xf - --one-top-level=only
mksquashfs only only.sq "${Z[@]}"; FIRST=$(( $(stat -c %s only.sq) / 1048576 + 8 )); rm -rf only only.sq
mksquashfs /rootfs esp/live/filesystem.squashfs "${Z[@]}" -sort order \
  -wildcards -e 'boot/initrd.img-*' 'boot/vmlinuz-*' 'usr/share/doc/*' 'usr/share/man/*' 'usr/share/info/*' \
  'usr/share/lintian/*' 'var/log/*' 'tmp/*' 'usr/sbin/policy-rc.d' 'var/lib/dbus/machine-id' '.dockerenv'
# How many MB that is, and where the list of all files starts.
python3 -c "import struct;print($FIRST, struct.unpack_from('<Q', open('esp/live/filesystem.squashfs','rb').read(96), 64)[0] >> 20)" | tee esp/live/first
cp /usr/lib/shim/shimx64.efi.signed boot/EFI/BOOT/BOOTX64.EFI
cp /usr/lib/grub/x86_64-efi-signed/grubx64.efi.signed boot/EFI/BOOT/grubx64.efi
cp /grub.cfg boot/EFI/debian/grub.cfg
# Which system is newer: minutes since 1970. It is also the serial number of its file system, where write-stick.ps1 reads it.
VER=$(( $(date +%s) / 60 )); echo "set ver=$VER" > esp/live/version.cfg
# What the starter remembers. Always 1024 bytes in one place: it is only ever changed in place.
python3 -c "import sys;b=b'# GRUB Environment Block\nselmora=1\n';sys.stdout.buffer.write(b.ljust(1024,b'#'))" > boot/selmora.env

# The system fills only a part of its room: a later, bigger one must still fit when a stick is updated.
FS_MB=$(( $(du -sm esp | cut -f1) + 16 )); SYS_MB=$(( FS_MB + 512 )); BOOT_MB=48; A=$(( 2 + BOOT_MB )); D=$(( A + SYS_MB ))
truncate -s $(( D + DATA_MB + 1 ))M disk.img
# The attributes ask Windows to give these no drive letter. SELMORA is the only one that people should see.
sfdisk -q disk.img <<S
label: gpt
start=1MiB, size=1MiB, type=21686148-6449-6E6F-744E-656564454649
start=2MiB, size=${BOOT_MB}MiB, type=uefi, name=selmora-boot
start=${A}MiB, size=${SYS_MB}MiB, type=linux, name=selmora-a, attrs="GUID:62,63"
start=${D}MiB, size=${DATA_MB}MiB, type=linux, name=selmora-data, attrs="GUID:62,63"
S
truncate -s ${BOOT_MB}M boot.img; mkfs.vfat -F32 -s 1 -n SELMORABOOT boot.img >/dev/null; mcopy -s -i boot.img boot/* ::
truncate -s ${FS_MB}M esp.img; mkfs.vfat -F32 -i "$(printf %08x $VER)" -n USBKIT esp.img >/dev/null; mcopy -s -i esp.img esp/* ::
mkdir -p data; printf '/home/kit bind\n/etc/NetworkManager/system-connections bind\n/var/lib/bluetooth bind\n' > data/persistence.conf
truncate -s ${DATA_MB}M data.img; mkfs.ext4 -q -L persistence -m 0 -d data data.img
dd if=boot.img of=disk.img bs=1M seek=2 conv=notrunc,sparse status=none
dd if=esp.img of=disk.img bs=1M seek=$A conv=notrunc,sparse status=none
dd if=data.img of=disk.img bs=1M seek=$D conv=notrunc,sparse status=none

# Old-PC starter: what grub-bios-setup does, without needing a real drive.
printf 'search --no-floppy --label SELMORABOOT --set=root\nset prefix=($root)/EFI/debian\nconfigfile $prefix/grub.cfg\n' > early.cfg
grub-mkimage -O i386-pc -o core.img -c early.cfg -p /EFI/debian biosdisk part_gpt fat search search_label normal linux configfile echo test keystatus loadenv regexp
python3 - <<'P'
import struct
g=open('/usr/lib/grub/i386-pc/boot.img','rb').read(); c=bytearray(open('core.img','rb').read()); lba=2048
struct.pack_into('<Q',c,500,lba+1)
with open('disk.img','r+b') as d:
    old=d.read(512); b=bytearray(g[:512]); b[440:512]=old[440:512]
    struct.pack_into('<Q',b,0x5c,lba); b[0x66:0x68]=b'\x90\x90'
    d.seek(0); d.write(b); assert len(c)<=1<<20; d.seek(lba*512); d.write(c)
P
qemu-img convert -O qcow2 disk.img /out/usbkit.qcow2
( cd /out; sha256sum usbkit.qcow2 > usbkit.sha256 )   # keep.sh checks this: copying out of Docker has gone wrong before
{ du -h --apparent-size esp/live/*; ls -lh /out/usbkit.qcow2; } > /out/sizes.txt
