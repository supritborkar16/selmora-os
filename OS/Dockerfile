# syntax=docker/dockerfile:1
# Selmora OS: Debian 13 that boots straight into the Selmora desktop.
# Stage "root" IS the system on the stick. Stage "pack" turns it into a bootable disk.

# Claude Code, straight from Anthropic, checked against the key they publish.
FROM debian:trixie-slim AS claude
RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates gnupg \
 && curl -fsSL https://downloads.claude.ai/keys/claude-code.asc -o /etc/apt/keyrings/claude-code.asc \
 && test "$(gpg --show-keys --with-colons /etc/apt/keyrings/claude-code.asc | awk -F: '$1=="fpr"{print $10}')" = 31DDDE24DDFAB679F42D7BD2BAA929FF1A7ECACE \
 && echo 'deb [signed-by=/etc/apt/keyrings/claude-code.asc] https://downloads.claude.ai/claude-code/apt/stable stable main' > /etc/apt/sources.list.d/claude-code.list \
 && apt-get update && cd /tmp && apt-get download claude-code && mv claude-code_*.deb /claude-code.deb

# Brave and Spotify, each straight from its maker and checked against the keys they publish.
FROM debian:trixie-slim AS brave
RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates gnupg \
 && curl -fsSL https://brave-browser-apt-release.s3.brave.com/brave-browser-archive-keyring.gpg -o /etc/apt/keyrings/brave.gpg \
 && test "$(gpg --show-keys --with-colons /etc/apt/keyrings/brave.gpg | awk -F: '$1=="pub"{p=1} $1=="fpr"&&p{print $10;p=0}' | sort | tr '\n' ' ')" = "47D32A74E9A9E013A4B4926C68D513D36A73CD96 B2A3DCA350E67256740DF904DE4EC67BE4B0DCA0 DBF1A116C220B8C7164F98230686B78420038257 " \
 && echo 'deb [arch=amd64 signed-by=/etc/apt/keyrings/brave.gpg] https://brave-browser-apt-release.s3.brave.com stable main' > /etc/apt/sources.list.d/brave.list \
 && apt-get update && cd /tmp && apt-get download brave-browser brave-keyring && mkdir /debs && mv brave-*.deb /debs/

FROM debian:trixie-slim AS spotify
RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates gnupg \
 && curl -fsSL https://download.spotify.com/debian/pubkey_5384CE82BA52C83A.asc -o /etc/apt/keyrings/spotify.asc \
 && test "$(gpg --show-keys --with-colons /etc/apt/keyrings/spotify.asc | awk -F: '$1=="fpr"{print $10}')" = E1096BCBFF6D418796DE78515384CE82BA52C83A \
 && echo 'deb [arch=amd64 signed-by=/etc/apt/keyrings/spotify.asc] https://repository.spotify.com stable non-free' > /etc/apt/sources.list.d/spotify.list \
 && apt-get update && cd /tmp && apt-get download spotify-client && mv spotify-client_*.deb /spotify.deb

# The Claude app, signed with the same key as Claude Code.
FROM debian:trixie-slim AS claudeapp
RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates gnupg \
 && curl -fsSL https://downloads.claude.ai/claude-desktop/key.asc -o /etc/apt/keyrings/claude-desktop.asc \
 && test "$(gpg --show-keys --with-colons /etc/apt/keyrings/claude-desktop.asc | awk -F: '$1=="fpr"{print $10}')" = 31DDDE24DDFAB679F42D7BD2BAA929FF1A7ECACE \
 && echo 'deb [arch=amd64 signed-by=/etc/apt/keyrings/claude-desktop.asc] https://downloads.claude.ai/claude-desktop/apt/stable stable main' > /etc/apt/sources.list.d/claude-desktop.list \
 && apt-get update && cd /tmp && apt-get download claude-desktop && mv claude-desktop_*.deb /claude-desktop.deb

FROM debian:trixie-slim AS root
ENV DEBIAN_FRONTEND=noninteractive
RUN printf 'Acquire::Languages "none";\nAPT::Install-Recommends "false";\n' > /etc/apt/apt.conf.d/90small \
 && apt-get update && apt-get install -y \
    systemd systemd-sysv systemd-timesyncd libpam-systemd dbus dbus-user-session polkitd udev kmod \
    initramfs-tools live-boot live-boot-initramfs-tools zstd linux-image-amd64 \
    chromium libgl1-mesa-dri libegl1 libgles2 fontconfig dmz-cursor-theme \
    network-manager wpasupplicant ca-certificates curl iproute2 tzdata \
    fonts-noto-core fonts-noto-color-emoji fonts-cascadia-code fonts-wqy-microhei \
 && apt-get distclean
# Real PCs need firmware for Wi-Fi and graphics. A virtual machine does not.
ARG FIRMWARE=0
RUN if [ "$FIRMWARE" = 1 ]; then \
      sed -i 's/^Components: main$/Components: main non-free-firmware/' /etc/apt/sources.list.d/debian.sources \
      && apt-get update && apt-get install -y firmware-iwlwifi firmware-realtek firmware-atheros firmware-mediatek \
         firmware-brcm80211 firmware-amd-graphics firmware-intel-graphics firmware-misc-nonfree firmware-nvidia-graphics firmware-sof-signed amd64-microcode intel-microcode \
      && apt-get distclean; fi
# For the terminal and files. node-xterm is only two script files, so it is unpacked, not installed.
RUN apt-get update && apt-get install -y python3 python3-aiohttp procps nano less bash-completion \
 && cd /tmp && apt-get download node-xterm && dpkg -x node-xterm_*.deb xterm && mkdir -p /opt/usbkit/engine \
 && cp xterm/usr/share/nodejs/xterm/lib/xterm.js xterm/usr/share/nodejs/xterm/css/xterm.css \
       xterm/usr/share/nodejs/xterm-addon-fit/lib/xterm-addon-fit.js /opt/usbkit/engine/ && apt-get distclean
# gocryptfs locks the login with a password; fuse3 lets it do that without administrator rights.
RUN apt-get update && apt-get install -y gocryptfs fuse3 git && apt-get distclean
RUN --mount=from=claude,source=/claude-code.deb,target=/tmp/claude-code.deb dpkg -i /tmp/claude-code.deb && test -x /usr/bin/claude
# labwc puts app windows above the desktop, wlrctl brings them forward, pipewire is the sound.
RUN apt-get update && apt-get install -y labwc wlrctl swaybg pipewire pipewire-pulse pipewire-alsa wireplumber alsa-ucm-conf alsa-topology-conf && apt-get distclean
# The system is read-only, so the update sources and jobs these packages add have no use here.
RUN --mount=from=brave,source=/debs,target=/tmp/brave --mount=from=spotify,source=/spotify.deb,target=/tmp/spotify.deb \
    apt-get update && apt-get install -y /tmp/brave/*.deb /tmp/spotify.deb && apt-get distclean \
 && rm -f /etc/apt/sources.list.d/brave* /etc/apt/sources.list.d/spotify* /etc/cron.daily/brave* \
 && test -x /usr/bin/brave-browser && test -x /usr/bin/spotify
# Staying up: memory that squeezes itself, and an early stop for a program that eats all of it.
RUN apt-get update && apt-get install -y systemd-zram-generator earlyoom && apt-get distclean
# Opens the PC backup that Backup/backup.ps1 makes in Windows.
RUN apt-get update && apt-get install -y restic && apt-get distclean
# For using the whole stick, see /usr/lib/usbkit/grow. exfatprogs makes and repairs the drive that Windows can open too.
RUN apt-get update && apt-get install -y fdisk e2fsprogs exfatprogs && apt-get distclean
# Bluetooth, and which Wi-Fi channels each country allows.
RUN apt-get update && apt-get install -y bluez libspa-0.2-bluetooth python3-dbus-fast wireless-regdb pipewire-bin && apt-get distclean
# For finding out what is wrong: is there a network, what is this file.
# Pictures of the screen: slurp marks a part, grim takes it, wl-clipboard makes it ready to paste.
RUN apt-get update && apt-get install -y iputils-ping file grim slurp wl-clipboard && apt-get distclean
# What opens above every program, such as Alt+Tab and the clipboard, see "overlay". wlr-randr and wl-mirror are for a second screen, wtype presses keys, eatmydata is for Spotify, see "open".
RUN apt-get update && apt-get install -y python3-gi python3-gi-cairo gir1.2-gtk-3.0 gir1.2-gtklayershell-0.1 librsvg2-common wlr-randr wl-mirror wtype eatmydata && apt-get distclean
# The Claude app. gnome-keyring is where it keeps its sign-in. Its Cowork part needs a virtual machine program, left out to save space.
RUN --mount=from=claudeapp,source=/claude-desktop.deb,target=/tmp/claude-desktop.deb \
    echo 'CLAUDE_DESKTOP_ADD_REPO="false"' > /etc/default/claude-desktop \
 && apt-get update && apt-get install -y /tmp/claude-desktop.deb gnome-keyring && apt-get distclean && test -x /usr/bin/claude-desktop
COPY OS/fonts/*.ttf /usr/share/fonts/truetype/usbkit/
COPY OS/system/ /
RUN chmod -x /etc/systemd/system/*.service /etc/systemd/system/*.mount /etc/fonts/local.conf /etc/chromium/policies/managed/* /etc/brave/policies/managed/* /etc/xdg/labwc/* /etc/udev/rules.d/* /etc/xdg/mimeapps.list /usr/share/applications/usbkit-spotify.desktop /etc/skel/.bashrc /opt/usbkit/engine/* \
 && chmod -x /etc/adjtime /etc/NetworkManager/conf.d/* /etc/modprobe.d/selmora.conf /etc/systemd/logind.conf.d/* /etc/sysctl.d/* /etc/systemd/zram-generator.conf /etc/default/earlyoom \
 && chmod -x /etc/gtk-3.0/settings.ini /usr/share/glib-2.0/schemas/*.override && /usr/lib/x86_64-linux-gnu/glib-2.0/glib-compile-schemas --strict /usr/share/glib-2.0/schemas \
 && chmod 755 /usr/lib/usbkit/* /usr/local/bin/* /etc/initramfs-tools/hooks/selmora /etc/initramfs-tools/scripts/*/selmora \
 && sed -i -E 's#^Exec=/usr/bin/brave-browser-stable( --incognito)?#Exec=/usr/lib/usbkit/open#' /usr/share/applications/*rave*.desktop \
 && sed -i 's#^Exec=claude-desktop#Exec=/usr/lib/usbkit/open claudeapp#' /usr/share/applications/com.anthropic.Claude.desktop && grep -q '^Exec=/usr/lib/usbkit/open claudeapp' /usr/share/applications/com.anthropic.Claude.desktop \
 && mkdir -p /etc/skel/Documents /etc/skel/Pictures /etc/skel/Music /etc/skel/Videos /etc/skel/Downloads /etc/skel/Projects \
 && useradd -m -u 1000 -s /bin/bash -G video,audio,render,netdev,bluetooth,systemd-journal kit && passwd -l kit && passwd -l root \
 && systemctl set-default graphical.target \
 && systemctl enable kiosk.service usbkit-test.service selmora-shared.service selmora-grow.service selmora-good.service selmora-keep.service NetworkManager bluetooth systemd-timesyncd earlyoom \
 && systemctl disable NetworkManager-wait-online.service \
 && systemctl --global mask gnome-keyring-daemon.service gnome-keyring-daemon.socket \
 && systemctl mask getty@tty1.service systemd-firstboot.service ldconfig.service apt-daily.timer apt-daily-upgrade.timer \
      dpkg-db-backup.timer e2scrub_all.timer e2scrub_reap.service \
 && echo LANG=C.UTF-8 > /etc/default/locale \
 && find /usr/share/fonts -exec touch -d 2026-01-01 {} + && fc-cache -f \
 && echo 'COMPRESS=zstd' > /etc/initramfs-tools/conf.d/usbkit && update-initramfs -u -k all
ARG TZ=UTC
# Windows still uses some old time zone names; tzdata-legacy knows them.
RUN apt-get update && apt-get install -y tzdata-legacy && apt-get distclean \
 && test -e "/usr/share/zoneinfo/$TZ" && ln -sf "/usr/share/zoneinfo/$TZ" /etc/localtime && echo "$TZ" > /etc/timezone
COPY ["OS sample/desktop.html", "/opt/usbkit/"]
COPY ["OS sample/engine", "/opt/usbkit/engine/"]
COPY ["OS sample/walls", "/opt/usbkit/walls/"]
# The sample stays as it is; the real parts are slipped in just before its last script.
RUN cd /opt/usbkit && sed -i 's|<script src="engine/shell.js">|<link rel="stylesheet" href="engine/xterm.css"><script src="engine/xterm.js"></script><script src="engine/xterm-addon-fit.js"></script><script src="engine/real.js"></script><script src="engine/media.js"></script><script src="engine/weather.js"></script><script src="engine/keys.js"></script>&|' desktop.html \
 && grep -q 'real.js' desktop.html
# The processor and memory numbers are real here, so they are not called an example.
RUN cd /opt/usbkit/engine && sed -i -E "s/ \((example|EXAMPLE)\)//g; s/'(EXAMPLE|Example)'/''/g" more.js shells.js

FROM debian:trixie-slim AS pack
RUN apt-get update && apt-get install -y --no-install-recommends squashfs-tools dosfstools mtools e2fsprogs fdisk \
    python3-minimal qemu-utils grub-pc-bin grub-common grub-efi-amd64-signed shim-signed && apt-get distclean
COPY --from=root / /rootfs
COPY OS/pack.sh OS/grub.cfg OS/first.txt /
ARG DATA_MB=1024
# A test build can pack lightly, which is much faster: --build-arg ZLEVEL=1
ARG ZLEVEL=15
RUN DATA_MB=$DATA_MB ZLEVEL=$ZLEVEL bash /pack.sh

FROM scratch AS image
COPY --from=pack /out/ /

# Turns the mouse pointer the right way up, see cursor.c.
FROM debian:trixie-slim AS cursor
RUN apt-get update && apt-get install -y --no-install-recommends gcc libc6-dev && apt-get distclean
COPY OS/vm/cursor.c /
RUN gcc -O2 -Wall -Werror -shared -fPIC -o /cursor.so /cursor.c

FROM debian:trixie-slim AS vm
RUN apt-get update && apt-get install -y --no-install-recommends qemu-system-x86 qemu-utils fdisk ovmf novnc websockify python3-minimal && apt-get distclean
# For a real window on the Windows desktop, drawn by the graphics card.
RUN apt-get -o Acquire::Retries=5 update && apt-get -o Acquire::Retries=5 install -y --no-install-recommends qemu-system-gui qemu-system-modules-opengl libgl1-mesa-dri libegl1 mesa-utils && apt-get distclean
COPY --from=cursor /cursor.so /
COPY OS/vm/ /
ENTRYPOINT ["bash", "/start.sh"]

# For write-stick.ps1: gives an older stick a new layout with your files kept.
FROM debian:trixie-slim AS move
RUN apt-get update && apt-get install -y --no-install-recommends e2fsprogs fdisk python3-minimal && apt-get distclean
COPY OS/vm/move.sh /
ENTRYPOINT ["bash", "/move.sh"]

# For OS/test: a throwaway machine that is broken on purpose.
FROM vm AS test
RUN apt-get update && apt-get install -y --no-install-recommends e2fsprogs && apt-get distclean
COPY OS/test/vm.sh /
ENTRYPOINT ["bash", "/vm.sh"]
