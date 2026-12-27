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

FROM debian:trixie-slim AS root
ENV DEBIAN_FRONTEND=noninteractive
RUN printf 'Acquire::Languages "none";\nAPT::Install-Recommends "false";\n' > /etc/apt/apt.conf.d/90small \
 && apt-get update && apt-get install -y \
    systemd systemd-sysv systemd-timesyncd libpam-systemd dbus dbus-user-session polkitd udev kmod \
    initramfs-tools live-boot live-boot-initramfs-tools zstd linux-image-amd64 \
    cage chromium libgl1-mesa-dri libegl1 libgles2 fontconfig dmz-cursor-theme \
    network-manager wpasupplicant ca-certificates curl iproute2 tzdata \
    fonts-noto-core fonts-noto-color-emoji fonts-cascadia-code \
 && apt-get distclean
# Real PCs need firmware for Wi-Fi and graphics. A virtual machine does not.
ARG FIRMWARE=0
RUN if [ "$FIRMWARE" = 1 ]; then \
      sed -i 's/^Components: main$/Components: main non-free-firmware/' /etc/apt/sources.list.d/debian.sources \
      && apt-get update && apt-get install -y firmware-iwlwifi firmware-realtek firmware-atheros firmware-mediatek \
         firmware-brcm80211 firmware-amd-graphics firmware-intel-graphics firmware-misc-nonfree amd64-microcode intel-microcode \
      && apt-get distclean; fi
# For the terminal and files. node-xterm is only two script files, so it is unpacked, not installed.
RUN apt-get update && apt-get install -y python3 python3-aiohttp procps nano less bash-completion \
 && cd /tmp && apt-get download node-xterm && dpkg -x node-xterm_*.deb xterm && mkdir -p /opt/usbkit/engine \
 && cp xterm/usr/share/nodejs/xterm/lib/xterm.js xterm/usr/share/nodejs/xterm/css/xterm.css \
       xterm/usr/share/nodejs/xterm-addon-fit/lib/xterm-addon-fit.js /opt/usbkit/engine/ && apt-get distclean
# gocryptfs locks the login with a password; fuse3 lets it do that without administrator rights.
RUN apt-get update && apt-get install -y gocryptfs fuse3 git && apt-get distclean
RUN --mount=from=claude,source=/claude-code.deb,target=/tmp/claude-code.deb dpkg -i /tmp/claude-code.deb && test -x /usr/bin/claude
COPY OS/fonts/*.ttf /usr/share/fonts/truetype/usbkit/
COPY OS/system/ /
RUN chmod -x /etc/systemd/system/*.service /etc/fonts/local.conf /etc/chromium/policies/managed/* /etc/skel/.bashrc /opt/usbkit/engine/* \
 && chmod 755 /usr/lib/usbkit/* /usr/local/bin/* \
 && mkdir -p /etc/skel/Documents /etc/skel/Pictures /etc/skel/Music /etc/skel/Projects \
 && useradd -m -u 1000 -s /bin/bash -G video,audio,input,render kit && passwd -l kit && passwd -l root \
 && systemctl set-default graphical.target \
 && systemctl enable kiosk.service usbkit-test.service NetworkManager systemd-timesyncd \
 && systemctl disable NetworkManager-wait-online.service \
 && systemctl mask getty@tty1.service systemd-firstboot.service ldconfig.service apt-daily.timer apt-daily-upgrade.timer \
      dpkg-db-backup.timer e2scrub_all.timer e2scrub_reap.service \
 && echo LANG=C.UTF-8 > /etc/default/locale && fc-cache -f \
 && echo 'COMPRESS=zstd' > /etc/initramfs-tools/conf.d/usbkit && update-initramfs -u -k all
ARG TZ=UTC
# Windows still uses some old time zone names; tzdata-legacy knows them.
RUN apt-get update && apt-get install -y tzdata-legacy && apt-get distclean \
 && test -e "/usr/share/zoneinfo/$TZ" && ln -sf "/usr/share/zoneinfo/$TZ" /etc/localtime && echo "$TZ" > /etc/timezone
COPY ["OS sample/desktop.html", "/opt/usbkit/"]
COPY ["OS sample/engine", "/opt/usbkit/engine/"]
COPY ["OS sample/walls", "/opt/usbkit/walls/"]
# The sample stays as it is; the real parts are slipped in just before its last script.
RUN cd /opt/usbkit && sed -i 's|<script src="engine/shell.js">|<link rel="stylesheet" href="engine/xterm.css"><script src="engine/xterm.js"></script><script src="engine/xterm-addon-fit.js"></script><script src="engine/real.js"></script>&|' desktop.html \
 && grep -q 'real.js' desktop.html

FROM debian:trixie-slim AS pack
RUN apt-get update && apt-get install -y --no-install-recommends squashfs-tools dosfstools mtools e2fsprogs fdisk \
    python3-minimal qemu-utils grub-pc-bin grub-common grub-efi-amd64-signed shim-signed && apt-get distclean
COPY --from=root / /rootfs
COPY OS/pack.sh OS/grub.cfg /
ARG DATA_MB=1024
RUN DATA_MB=$DATA_MB bash /pack.sh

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
