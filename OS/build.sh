#!/bin/bash
# Builds Selmora OS on Linux: OS/out/usbkit.qcow2. The same as build.ps1 on Windows. Needs Docker.
# Your files and login inside it are kept. --fresh starts empty instead.
# --firmware adds the Wi-Fi and graphics files that real PCs need.
set -euo pipefail
here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd); top=$(dirname "$here"); FIRMWARE=0; FRESH=0
for a in "$@"; do case $a in
  --firmware) FIRMWARE=1 ;; --fresh) FRESH=1 ;;
  *) echo "Unknown option: $a. Use --firmware or --fresh."; exit 2 ;;
esac; done
docker info >/dev/null 2>&1 || { echo 'Docker does not answer. Start it, and check that you may use it without sudo: docker info'; exit 1; }
docker buildx version >/dev/null 2>&1 || { echo 'Docker needs its "buildx" part. The package is called docker-buildx or docker-buildx-plugin.'; exit 1; }
# Git leaves these two out, so a fresh copy of the project does not have them.
for f in walls engine/walls.js; do
  [ -e "$top/OS sample/$f" ] || { echo "Missing: OS sample/$f. Copy it from your other PC, or see \"Add your wallpapers\" in README.md."; exit 1; }
done
TZ_NAME=$(timedatectl show -p Timezone --value 2>/dev/null || true)
[ -n "$TZ_NAME" ] || TZ_NAME=$(readlink -f /etc/localtime | sed -n 's#.*/zoneinfo/##p')
base=https://raw.githubusercontent.com/google/fonts/main/ofl
fonts=(barlow/Barlow-{Regular,Medium,SemiBold,Bold} barlowcondensed/BarlowCondensed-{Regular,Medium,SemiBold,Bold}
  'gelasio/Gelasio[wght]' anton/Anton-Regular patrickhand/PatrickHand-Regular 'caveat/Caveat[wght]' cormorantupright/CormorantUpright-{Medium,Bold})
mkdir -p "$here/fonts" "$here/out"
for f in "${fonts[@]}"; do
  to=$here/fonts/$(basename "$f" | tr '[]' '__').ttf; url=${f//\[/%5B}; url=${url//\]/%5D}
  # Under another name first, so a download that stops halfway is not taken for a font.
  [ -f "$to" ] || { curl -fsSL --retry 3 -o "$to.part" "$base/$url.ttf"; mv "$to.part" "$to"; }
done
docker build -f "$here/Dockerfile" --target image --build-arg "TZ=${TZ_NAME:-UTC}" --build-arg "FIRMWARE=$FIRMWARE" \
  --output "type=local,dest=$here/out/new" --progress plain "$top" || { echo 'The build stopped. The reason is above.'; exit 1; }
docker build -q -f "$here/Dockerfile" --target vm -t usbkit-vm "$top" >/dev/null
# Shut the running one down properly before its disk is replaced.
docker exec usbkit-vm python3 /qmp.py off >/dev/null 2>&1 || true; docker wait usbkit-vm >/dev/null 2>&1 || true
# label=disable: without it, Fedora and others do not let the container see the folder.
docker run --rm --security-opt label=disable --entrypoint bash -e "FRESH=$FRESH" -v "$here/out:/disk" usbkit-vm /keep.sh ||
  { echo 'The new system was built, but not put in place. The old one is unchanged.'; exit 1; }
cat "$here/out/sizes.txt"
