<div align="center">

# Selmora OS

**A Linux desktop of its own, made to live on a USB stick.**

It starts straight into the desktop, takes its colours from your wallpaper, and lets you change nearly everything you see.

![Debian 13](https://img.shields.io/badge/Debian-13-A81D33?style=for-the-badge&logo=debian&logoColor=white)
![Runs in a virtual machine](https://img.shields.io/badge/runs_in-a_virtual_machine-2b5f75?style=for-the-badge&logo=qemu&logoColor=white)
![Status: early](https://img.shields.io/badge/status-early-f4c84e?style=for-the-badge)

<img src="docs/hero.webp" alt="The Selmora desktop: a large clock, calendar, music and weather over a night city with a passing train" width="100%">

[Layouts](#one-desktop-fifteen-layouts) · [Shortcuts](#shortcuts) · [What works](#what-works-today) · [Build it](#build-it) · [How it works](#how-it-works)

</div>

## One desktop, fifteen layouts

A layout changes the bars, widgets, shapes, fonts and motion together. Start from one, change what you like, and save it as your own.

<table>
<tr>
<td width="50%"><img src="docs/island.webp" alt="Night island layout"><br><b>Night island</b>: glass cards, rain, and a small bar on the side</td>
<td width="50%"><img src="docs/angular.webp" alt="Angular layout"><br><b>Angular</b>: slanted bars and strong colour</td>
</tr>
<tr>
<td><img src="docs/mist.webp" alt="Mist layout"><br><b>Mist</b>: soft shapes, a flower clock, springy motion</td>
<td><img src="docs/paper.webp" alt="Paper layout"><br><b>Paper</b>: light, square, and the time in words</td>
</tr>
<tr>
<td><img src="docs/terminal.webp" alt="Terminal layout"><br><b>Terminal</b>: one font, thin borders, no wasted space</td>
<td><img src="docs/hero.webp" alt="Blossom layout"><br><b>Blossom</b>: the one it starts with</td>
</tr>
</table>

The seventh is **Zen**: light, with snow and a single thin clock.

## Make it yours

<table>
<tr>
<td width="50%"><img src="docs/settings.webp" alt="Settings window showing the layouts"><br><b>Settings</b> for colours, shapes, bars, windows, motion, fonts, the lock screen and shortcuts. You can add your own CSS too.</td>
<td width="50%"><img src="docs/transition.webp" alt="A new wallpaper opening as a circle over the old one"><br><b>Wallpapers</b> open over the old one in a circle, wipe, slant or curtain, and the colours follow.</td>
</tr>
<tr>
<td><img src="docs/windows.webp" alt="Files, terminal and music windows side by side"><br><b>Windows</b> arrange themselves: spiral, columns, grid, stack or floating.</td>
<td><img src="docs/search.webp" alt="The search window"><br><b>Search</b> finds apps, settings and wallpapers.</td>
</tr>
</table>

<img src="docs/lock.webp" alt="The lock screen" width="100%">

## Shortcuts

| Key | Does | Key | Does |
| :---: | --- | :---: | --- |
| <kbd>Space</kbd> | Search | <kbd>1</kbd> to <kbd>5</kbd> | Switch desktop |
| <kbd>Enter</kbd> | Terminal, on an empty desktop | <kbd>Tab</kbd> | See all desktops |
| <kbd>C</kbd> | Claude | <kbd>F</kbd> | Window full screen |
| <kbd>W</kbd> | Wallpapers | <kbd>V</kbd> | Float a window |
| <kbd>E</kbd> | Edit the desktop | <kbd>Q</kbd> | Close a window |
| <kbd>P</kbd> | Next layout | <kbd>D</kbd> | Light or dark |
| <kbd>R</kbd> | Surprise me | <kbd>Ctrl</kbd> + <kbd>Z</kbd> | Undo |
| <kbd>S</kbd> | Side panel | <kbd>L</kbd> | Lock |

Every one of these except the number keys can be changed in Settings. While you type in the terminal, <kbd>Ctrl</kbd> + <kbd>Space</kbd> opens search.

Brave and Spotify open in windows of their own. <kbd>Alt</kbd> + <kbd>Tab</kbd> moves between them, and the <kbd>Windows</kbd> key puts them away and shows the desktop.

The terminal can change the desktop too:

```bash
kit layout paper      # switch layout
kit colour "#8fb08a"  # build the colours from one of your own
kit shuffle           # a random new look
kit fetch             # about this system
```

## What works today

| Part | State |
| --- | --- |
| Desktop, layouts, widgets, lock screen | ✅ Works |
| Pasting a setup from [Selmora Screens](https://supritborkar16.github.io/selmora-screens/), in Settings, Layouts | ✅ Works. You try it first, then keep it or put yours back |
| Terminal, files, system numbers, shut down | ✅ Works |
| Claude Code, with its login locked by your password | ✅ Works up to the sign-in page, not tested past it |
| Brave and Spotify, with their logins locked by the same password | ✅ They open. Signing in is not tested yet |
| Files and settings kept after a restart or rebuild | ✅ Works |
| PC backup: made in Windows, opened in Selmora | ✅ Works with sample files, not tried on a real PC |
| Songs from your Music folder | ✅ Works |
| Wi-Fi: on, off and joining a network | ⏳ Works with simulated networks, not tried on a PC with Wi-Fi |
| Sound level and battery on the bar | ✅ In the virtual machine the battery is the one of the PC around it |
| Weather | 🎨 Example only |
| Putting it on a USB stick | ⏳ The tool is tested on files, not on a real stick yet |
| Starting a real PC from a USB stick | ⏳ Not tried yet |

## Put it on a USB stick

> [!WARNING]
> **Everything on the stick is erased.** Copy what you want to keep off it first. Back up your PC too, before you start it from a stick for the first time.

1. Plug in a USB stick of 4 GB or more, and start Docker Desktop.
2. Double-click `Put Selmora on a stick.bat` in the [`OS`](OS) folder. The first time it builds the system for real PCs, which takes several minutes.
3. Choose the stick, look at what is on it, and type `ERASE`. Windows asks for permission, then it writes and checks every byte.
4. When Windows offers to format a drive, choose **Cancel**.

- It only takes drives in a USB port. The disk Windows is on is refused, and so is a drive with your PC backup on it.
- The stick starts empty: your files and logins from the virtual machine are not copied to it. The first start makes your space as big as the stick.
- Writing it again erases the files and logins you saved in it.
- Nothing on it is locked. Anyone who finds the stick can read your files and use the Claude, Brave and Spotify logins on it.

After changing the code, run `.\OS\write-stick.ps1 -Rebuild` for a new version.

## Back up your PC

You make the backup in Windows and open it in Selmora, or on any other Windows PC.

1. Plug in a USB drive that is **not** your Selmora stick.
2. Double-click `Back up this PC.bat` in the [`Backup`](Backup) folder, choose **1**, and pick the drive.
3. The first time, make a password. **Without it nobody can open the backup, and it cannot be recovered.**

- It copies Desktop, Documents, Pictures, Videos, Music and Downloads. Change the list in `Backup/my-folders.txt`.
- After the first time only new and changed files are copied. Older versions stay, so the drive slowly fills up.
- Every run checks the backup and compares ten files with the ones on your PC. The first run reads all of it again.
- Files that are only online in OneDrive are not copied, and it tells you about files it could not read.

To bring files back in Selmora, plug the drive in and open **Backup**. They go to `Restored` in your files. In Windows, choose **2**.

[restic](https://restic.net) does the copying and the encryption. It is downloaded once, and used only if it is the real one.

## When something goes wrong

| Problem | What happens |
| --- | --- |
| The desktop crashes or freezes | It opens again by itself, with your windows and running terminals |
| It fails three times in a row | Safe mode: a plain look, with your own settings left alone |
| Your own CSS hides everything | <kbd>Ctrl</kbd> + <kbd>Alt</kbd> + <kbd>0</kbd> turns it off |
| It does not start properly | Tap <kbd>F4</kbd> while it starts, and choose safe mode |

The PC's own disks are locked against writing from the moment Selmora starts.

## Build it

You need Windows with Docker Desktop running, and a PC that lets Docker use KVM.

> [!IMPORTANT]
> **A fresh copy of this repository does not build yet.** The wallpapers are other people's art, so they are not included. Add your own first, as shown below.

<details>
<summary><b>Add your wallpapers</b></summary>

<br>

1. Put your pictures in `OS sample/walls/`.
2. Create `OS sample/engine/walls.js` with one entry for each picture:

```js
const WALLS = [
  { id: "w16", n: "My picture", src: "walls/my-picture.jpg", th: "walls/my-picture.jpg" },
];
```

`n` is the name people see. `th` is a small preview, and the full picture works there too.

Keep one entry called `w16`, because the desktop falls back to it. The other layouts look for `w1`, `w2`, `w5`, `w13`, `w17` and `w24`, so give those to pictures as well.

</details>

| To do this | Run in PowerShell |
| --- | --- |
| Build the system | `.\OS\build.ps1` |
| Start it, full screen | `.\OS\run.ps1` |
| Start it without saving anything | `.\OS\run.ps1 -Throwaway` |
| Build again and wipe your files and login | `.\OS\build.ps1 -Fresh` |

A normal rebuild keeps your files and login. <kbd>Ctrl</kbd> + <kbd>Alt</kbd> + <kbd>F</kbd> leaves full screen.

> [!WARNING]
> The finished disk, `OS/out/usbkit.qcow2`, holds your files and login. Git ignores it. Do not share it.

## How it works

```mermaid
flowchart TD
    A["USB disk<br/>new and old PCs"] --> B["Debian 13<br/>read-only system"]
    B --> C["labwc + Chromium<br/>one full screen"]
    C --> D["Selmora desktop"]
    D --> H["Brave, Spotify<br/>windows above it"]
    D <--> E["Helper<br/>terminal, files, power"]
    E --> F[("Your space<br/>files and settings")]
    E --> G[("Your logins<br/>no password")]
```

- **The system is read-only.** Your files and settings have their own part of the disk.
- **The Claude, Brave and Spotify logins need no password.** They stay on the stick, so keep it safe.
- **The desktop is plain HTML, CSS and JavaScript,** with no framework and no build step.

| Folder | Holds |
| --- | --- |
| [`Backup/`](Backup) | The backup program for Windows |
| [`OS/`](OS) | The system, and the scripts that build and run it |
| [`OS sample/`](OS%20sample) | The desktop itself, which the build copies in |
| [`docs/`](docs) | The pictures on this page |

Some names inside still say `usbkit`, from before the project was called Selmora.

---

<div align="center">
<sub>Screenshots show the desktop page in a browser with example data. The wallpapers in them are painted by this project's own code.</sub>
</div>
