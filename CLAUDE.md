# Selmora OS

A Debian 13 desktop that lives on a USB stick. README.md says what it does and how it is built up. This file is for Claude Code.

**This repository is public.** Never put logins, private paths or personal details in it, this file included.

## Two PCs, one project

The work moves between a Linux PC (the main one) and a Windows PC. GitHub is the link between them. Folders are not copied by hand.

- Start: `git status`, then `git pull --ff-only`. If the two have grown apart, say so and do not force anything.
- Stop: commit and push, so the other PC can go on.
- Git leaves these out, so they are copied from PC to PC once:
  - `OS sample/walls/` and `OS sample/engine/walls.js`: needed to build. Other people's art, never publish it.
  - `OS/out/usbkit.qcow2`: the built system with the owner's files and logins. Never publish or share it.
- Claude Code's own notes stay on one PC. What both must know goes in this file.

## Commands

| | Linux | Windows (PowerShell) |
|---|---|---|
| Build, keeps files and login | `OS/build.sh` | `.\OS\build.ps1` |
| Build, wipes files and login: ask first | `OS/build.sh --fresh` | `.\OS\build.ps1 -Fresh` |
| Start in a virtual machine | `OS/run.sh` | `.\OS\run.ps1` |
| Start, save nothing | `OS/run.sh --throwaway` | `.\OS\run.ps1 -Throwaway` |
| Write a USB stick | not there yet | `OS\Put Selmora on a stick.bat` |

- Both need Docker. Linux also needs `/dev/kvm`.
- `build.sh` and `build.ps1`, `run.sh` and `run.ps1`, `vm/battery.sh` and `vm/battery.ps1` are pairs. A change to one belongs in the other too.
- Do not write a stick from Linux with `dd` or the like: `write-stick.ps1` keeps the owner's files and checks that it has the right drive.

## Where things are

- `OS sample/`: the desktop, in plain HTML, CSS and JavaScript. No framework, no build step. It also opens in a browser.
- `OS/system/`: files that go into the system as they are. `usr/lib/usbkit/helper` is the program behind the desktop, `opt/usbkit/engine/` the parts of the desktop that need it.
- `OS/Dockerfile`: stage `root` is the system, `pack` makes the disk, `vm` the virtual machine, `test` the one for tests.
- `OS/vm/`: runs inside the `vm` container. `start.sh` serves both Windows and Linux, so keep both working.
- `Backup/`: the backup program for Windows.
- `usbkit` in names is the old name of the project. Leave it.

## Tests

They are in `OS/test/`. The top of each file says how to start it. Run the ones that touch what you changed.
Never use `--test`, or a test that opens port 9223, on a disk with a real login: it gives full control of the desktop.

## Style

- Simple English with short sentences, in the interface, comments, README and commits.
- Commit titles say what changes for the person using it, such as "Show open programs on the bar".
- `.ps1` and `.bat` files stay plain ASCII with CRLF line ends. Everything else in `OS/` has LF. `.gitattributes` takes care of the line ends.
