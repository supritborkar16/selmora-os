#!/bin/bash
# Tests /usr/lib/usbkit/keep with the real Brave, in a container of the "root" stage. From the project folder:
#   docker run --rm --shm-size=1g --tmpfs /run/keep:mode=1777,exec -v "$PWD/OS:/t:ro" IMAGE bash /t/test/keep.sh [files|brave]
# The two halves do not need each other, so they can run at the same time.
[ "$(id -u)" = 0 ] && { tr -d '\r' < /t/system/usr/lib/usbkit/keep > /tmp/keep; chmod 755 /tmp/keep; exec runuser -u kit -- bash "$0" "$@"; }
export HOME=/home/kit KEEP_RAM=/run/keep KEEP_EVERY=15; cd; K=/run/keep; P=$HOME/.private/config/BraveSoftware; S=$P/Brave-Browser; bad=0
ok() { if eval "$2"; then echo "ok   $1"; else echo "BAD  $1"; bad=1; fi; }
up() { python3 -u /tmp/keep >> /tmp/log 2>&1 & D=$!; for i in $(seq 100); do [ -s $K/state ] && break; sleep .1; done; }
down() { kill $D; wait $D; }
off() { rm -rf ${K:?}/*; }     # memory after the power went away
web() { /usr/bin/brave-browser --user-data-dir=$K/brave --headless=new --no-sandbox --disable-gpu --no-first-run --password-store=basic "$@" about:blank >/tmp/brave.log 2>&1 & }
if [ "${1:-files}" = files ]; then
mkdir -p "$S/Default/Extensions/abc/Cache" "$S/Default/Code Cache"; echo '{}' > "$S/Local State"; echo old > "$S/Default/a"; echo x > "$S/Default/gone"
echo ext > "$S/Default/Extensions/abc/Cache/f"; echo c > "$S/Default/Code Cache/c"
up; ok 'kept in memory' '[ "$(cat $K/state)" = ram ]'; ok 'folders of add-ons come along' '[ -e $K/brave/Default/Extensions/abc/Cache/f ]'; ok 'caches do not' '[ ! -e "$K/brave/Default/Code Cache" ]'
echo new > $K/brave/Default/a; rm $K/brave/Default/gone; mkdir $K/brave/n; echo n > "$K/brave/n/ü b"; down
ok 'saved when switched off' '[ "$(cat $S/Default/a)$(cat "$S/n/ü b")" = newn ] && [ ! -e $S/Default/gone ] && [ ! -e $P/Brave-Browser.next ]'
off; mkdir -p $P/Brave-Browser.next/new/Default; echo torn > $P/Brave-Browser.next/new/Default/a; up
ok 'power lost while writing: the old files stay' '[ "$(cat $S/Default/a)" = new ] && [ ! -e $P/Brave-Browser.next ]'; down
off; mkdir -p $P/Brave-Browser.next/new/Default; echo whole > $P/Brave-Browser.next/new/Default/a; echo '["n/ü b"]' > $P/Brave-Browser.next/done; up
ok 'power lost just after writing: the new files win' '[ "$(cat $S/Default/a)" = whole ] && [ "$(cat $K/brave/Default/a)" = whole ] && [ ! -e "$S/n/ü b" ]'
echo later > $K/brave/Default/a; kill -9 $D; wait $D 2>/dev/null; up; sleep 1; down; ok 'keep itself crashed: memory is not thrown away' '[ "$(cat $S/Default/a)" = later ]'
off; up; rm -rf $K/brave/*; down 2>/dev/null; ok 'memory emptied: the stick is not' '[ -e "$S/Local State" ]'
off; mv $S $P/x; ln -s $P/x $S; up; ok 'a folder moved by hand is left alone' '[ "$(cat $K/state)" = stick ]'; wait $D; rm $S; off
fi; if [ "${1:-brave}" = brave ]; then
# The real Brave, from nothing.
up; web; sleep 12; find $S -type f 2>/dev/null | sort > /tmp/w1
ok 'Brave runs' 'pgrep -f "user-data-dir=$K/brave" >/dev/null'; ok 'nothing reaches the stick yet' '[ ! -s /tmp/w1 ]'
sleep 14; ok 'saved while it runs' '[ -s "$S/Local State" ]'; ok 'and it goes on running' '! ps -eo stat,args | grep "[b]rave.com/brave/brave" | grep -q ^T'
T=$(date +%s%N); down; echo "     switching off took $(( ($(date +%s%N) - T) / 1000000 )) ms"
ok 'Brave was closed first' '! pgrep -f "user-data-dir=$K/brave" >/dev/null'
all() { ( cd "$1"; find . -type f ! -path './*Cache/*' ! -path './Default/*Cache/*' ! -path './Crash*' ! -path './*BrowserMetrics/*' -exec md5sum {} + | sort -k2 ); }
ok 'stick and memory are the same' '[ -s "$S/Local State" ] && diff <(all $K/brave) <(all $S)'
ok 'its databases are whole' 'python3 - "$S/Default/History" "$S/Default/Cookies" "$S/Default/Web Data" <<P
import sqlite3,sys,os
for f in sys.argv[1:]:
    if os.path.exists(f): assert sqlite3.connect(f).execute("pragma integrity_check").fetchone()[0]=="ok",f
    else: print("     not there:",f)
P'
off; up; web; sleep 8; ok 'Brave opens again from it' 'pgrep -f "user-data-dir=$K/brave" >/dev/null'; pkill -f "^/opt/brave.com/brave/brave --user-data-dir=$K/brave"; sleep 7; ok 'saved when it closes' 'tail -1 /tmp/log | grep -q Saved'; down
fi
sed 's/^/     /' /tmp/log; [ $bad = 0 ] && echo 'all good'; exit $bad
