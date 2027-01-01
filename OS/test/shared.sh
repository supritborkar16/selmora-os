#!/bin/bash
# Tests /usr/lib/usbkit/shared and the sizes in "grow", with a pretend SELMORA in a file. From the project folder:
#   docker run --rm --privileged -v /dev:/dev -v "$PWD/OS:/t:ro" IMAGE_OF_THE_ROOT_STAGE bash /t/test/shared.sh
set -u; bad=0; ok() { if eval "$2"; then echo "ok   $1"; else echo "BAD  $1"; bad=1; fi; }
export SHARED_HOME=/h SHARED_AT=/s; L=/t/system/usr/lib/usbkit; H=/h; S=/s; mkdir -p /h /s
truncate -s 300M /x; mkfs.exfat -q -L SELMORA /x >/dev/null; truncate -s 300M /e; mkfs.ext4 -q /e; mount /e /h
mount -t exfat -o loop,rw,noatime,uid=1000,gid=1000,umask=077 /x /s || exit 1
mkdir -p $H/Documents/school $H/Music $H/Pictures; cd $H/Documents
echo one > essay.txt; head -c 9000000 /dev/urandom > school/big; echo x > 'what?.txt'; ln -s essay.txt link; echo a > Same.txt; echo b > same.TXT; mkdir proj; ln -s ../essay.txt proj/l; echo 'ü' > 'ü ß.txt'; touch -d 2020-02-02 school
chown -R 1000:1000 $H; want=$(sha256sum < school/big); cd /
python3 $L/shared early; ok 'early: an empty folder is shared at once' 'mountpoint -q $H/Music && mountpoint -q $H/SELMORA'
ok 'early: a folder with files waits, and still shows them' '! mountpoint -q $H/Documents && [ "$(cat $H/Documents/essay.txt)" = one ]'
python3 $L/shared late > /log; cat /log
ok 'late: it is shared' 'mountpoint -q $H/Documents && [ "$(cat $S/Documents/essay.txt)" = one ] && [ "$(sha256sum < $H/Documents/school/big)" = "$want" ]'
ok 'names with accents' '[ "$(cat "$S/Documents/ü ß.txt")" = ü ]'
O="$H/Only in Selmora/Documents"; ok 'what it cannot hold is kept beside it' '[ -e "$O/what?.txt" ] && [ -L "$O/link" ] && [ -L "$O/proj/l" ] && [ "$(cat "$O"/[sS]ame* "$S"/Documents/[sS]ame* | sort | tr -d "\n")" = ab ]'
ok 'files belong to you' '[ "$(stat -c %u $S/Documents/essay.txt "$O" | sort -u)" = 1000 ]'; ok 'no leftovers' '[ ! -e $S/.moving ]'
umount $H/Documents; ok 'the old place is empty' '[ -z "$(ls -A $H/Documents)" ]'
# Switched off halfway: a half copy, and one that was copied but not yet removed.
mkdir -p $S/.moving; echo ha > $S/.moving/half.txt; echo one > $H/Documents/essay.txt; echo other > $H/Documents/half.txt; echo new > $H/Documents/SCHOOL; chown -R 1000:1000 $H/Documents
python3 $L/shared late; ok 'goes on after being stopped, without doubles' '[ "$(ls $S/Documents | grep -c essay)" = 1 ] && [ "$(cat $H/Documents/half.txt)" = other ]'
ok 'the same name keeps both' '[ -d $S/Documents/school ] && [ "$(cat "$S/Documents/SCHOOL 2")" = new ]'
# No room.
umount $H/Documents; head -c 100000000 /dev/zero > $H/Documents/huge; fallocate -l 150M $S/fill; python3 $L/shared late
ok 'no room: nothing is lost' '! mountpoint -q $H/Documents && [ $(stat -c %s $H/Documents/huge) = 100000000 ] && [ ! -e $S/.moving ]'
python3 $L/shared off; ok 'everything closes' '! mountpoint -q $S && ! mountpoint -q $H/Music'
fsck.exfat -n /x >/dev/null; ok 'the format is still whole' '[ $? = 0 ]'
python3 - <<P && echo 'ok   sizes for sticks from 4 to 512 GB' || { echo 'BAD  sizes'; bad=1; }
import importlib.machinery as m, importlib.util as u
def load(n): l=m.SourceFileLoader(n,'$L/'+n); k=u.module_from_spec(u.spec_from_loader(n,l)); l.exec_module(k); return k
import sys; sys.dont_write_bytecode=True; g=load('grow'); M,G=1<<20,1<<30
for gb in (4,8,16,32,64,128,512):
    size=int(gb*1e9)//512*512; sy=2600*M; st=50*M+sy
    if size < st+G: continue
    a,b,c=g.plan(size,st,G,sy); print(f'     {gb} GB: settings {a/G:.1f}, second system {b/G:.1f}, SELMORA {c/G:.1f}')
    assert a>=G and a%M==b%M==c%M==0 and st+a+b+c<=size-M and (c==0 or c>=G)
a,b,c=g.plan(int(64e9),2650*M,30*G,2600*M); assert a==30*G and c>0   # many files brought along from an older stick
k=load('good'); e=b'# GRUB Environment Block\nselmora=1\ntried=7\n'.ljust(1024,b'#'); n=k.change(e,good='9'); assert len(n)==1024 and b'\ntried=7\ngood=9\n#' in n and k.change(n,good='9')==n
P
exit $bad
