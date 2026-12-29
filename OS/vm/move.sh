#!/bin/bash
# For write-stick.ps1, when a new system is too big for the room on an older stick. Takes the files that were copied from that stick
# (KEEP, made by Stick.Rescue) and the new system (selmora.img), and makes one image with both: moved.img. The stick is not needed here.
# Everything is compared before and after. Any doubt stops it, and then the stick still has everything.
set -euo pipefail
cd /tmp; say() { echo "$*"; }; no() { echo "STOP: $*"; exit 1; }
say 'Unpacking your files...'
cp "/o/$KEEP" keep; [ "$(sha256sum keep | cut -c1-64)" = "${SUM,,}" ] || no 'the copy of your files came into Docker damaged. Try again.'
python3 - keep d.img <<'P'
import struct, sys
with open(sys.argv[1], 'rb') as f, open(sys.argv[2], 'wb') as d:
    assert f.read(8) == b'SELMORA1', 'not a copy of a stick'
    d.truncate(struct.unpack('<q', f.read(8))[0])
    while True:
        at, n = struct.unpack('<qq', f.read(16))
        if at < 0: break
        d.seek(at)
        while n:
            b = f.read(min(n, 4 << 20)); assert b, 'the copy ends too early'
            d.write(b); n -= len(b)
P
# Finishes what the system was still writing when it was switched off. 0: nothing to do, 1: done.
r=0; e2fsck -fy d.img > fsck 2>&1 || r=$?
if [ $r -gt 1 ]; then tail -5 fsck; no 'the files on the stick are damaged.'; fi
if [ $r = 1 ] && grep -qiE 'lost\+found|multiply-claimed|illegal|corrupt|checksum' fsck; then tail -15 fsck; no 'the files on the stick are damaged. Start Selmora from the stick, shut it down properly, and try again.'; fi
# Names, sizes, dates, owners and contents of every file, as one number.
mkdir -p m; all() { mount -o ro,noatime,loop "$1" m; tar -C m --sort=name --numeric-owner --xattrs --acls -cf - . | sha256sum; find m -type f | wc -l; [ -s m/persistence.conf ] && [ -d m/home/kit ]; umount m; }
say 'Reading every file...'
before=$(all d.img) || no 'this does not look like the files of Selmora.'
say 'Making the space they take smaller...'
min=$(( $(resize2fs -P d.img 2>/dev/null | grep -o '[0-9]*$') / 256 + 256 )); MB=$(( min > 1024 ? min : 1024 ))
resize2fs d.img ${MB}M >/dev/null 2>&1 || no 'making it smaller did not work.'
truncate -s ${MB}M d.img; e2fsck -fn d.img >/dev/null 2>&1 || no 'the smaller copy is not right.'
[ "$(all d.img)" = "$before" ] || no 'the smaller copy is not the same.'
say 'Putting them behind the new system...'
cp /o/selmora.img s.img; [ "$(sha256sum s.img | cut -c1-64)" = "$(tr -d ' \r\n' < /o/selmora.img.sha256)" ] || no 'the new system is damaged.'
at=$(sfdisk -J s.img | python3 -c 'import json,sys;p=json.load(sys.stdin)["partitiontable"]["partitions"];assert len(p)==3 and p[2]["name"]=="selmora-data" and p[2]["start"]%2048==0;print(p[2]["start"]//2048)')
head -c 440 s.img > boot
truncate -s $((at))M s.img; truncate -s $((at + MB + 1))M s.img
sfdisk -q --force --relocate gpt-bak-std s.img 2>/dev/null;   # says the spare table is gone, which is why this is done
echo "size=${MB}MiB" | sfdisk -q --force -N 3 s.img
dd if=d.img of=s.img bs=1M seek=$at conv=notrunc,sparse status=none
cmp boot <(head -c 440 s.img) && sfdisk -q --verify s.img >/dev/null || no 'the new layout is not right.'
cmp -n $((MB << 20)) d.img <(tail -c +$(( (at << 20) + 1 )) s.img) || no 'your files did not arrive whole.'
sha256sum s.img | cut -c1-64 > /o/moved.new.sha256; cp --sparse=never s.img /o/moved.new
say "Ready: $(echo "$before" | tail -1) files, the same before and after."
