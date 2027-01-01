<div align="center">

<picture><source media="(prefers-color-scheme: dark)" srcset="logo/logo-for-dark.svg"><img src="logo/logo-for-light.svg" alt="Selmora OS" width="420"></picture>

**A Linux desktop of its own, made to live on a USB stick.**

It starts straight into the desktop, takes its colours from your wallpaper, and lets you change nearly everything you see. Find more desktops on [Selmora Screens](https://github.com/supritborkar16/selmora-screens).

[![Watch the video](https://img.shields.io/badge/watch-the_video-f4b2ab?style=for-the-badge)](https://cdn.jsdelivr.net/gh/supritborkar16/selmora-os@main/docs/demo.mp4)
![Debian 13](https://img.shields.io/badge/built_on-Debian_13-2b5f75?style=for-the-badge)
![Status: early](https://img.shields.io/badge/status-early-f4c84e?style=for-the-badge)

<a href="https://cdn.jsdelivr.net/gh/supritborkar16/selmora-os@main/docs/demo.mp4"><img src="docs/demo.webp" alt="Video of Selmora OS: unlocking, searching, changing the wallpaper, using the terminal, moving a widget and switching layouts" width="100%"></a>

[Layouts](#15-layouts-to-start-from) · [Make it yours](#make-it-yours) · [Shortcuts](#shortcuts) · [What works](#what-works-today) · [Build it](#build-it) · [How it works](#how-it-works)

</div>

## 15 layouts to start from

A layout changes the bars, widgets, shapes, fonts and motion together. Start from one, change what you like, and save it as your own.

<img src="docs/island.webp" alt="Night island layout" width="100%">

**Night island**: glass cards, rain, and a small bar on the side.

<table>
<tr>
<td width="50%"><img src="docs/blossom.webp" alt="Blossom layout"><br><b>Blossom</b>: a tall clock, soft cards and falling petals. It starts with this one</td>
<td width="50%"><img src="docs/angular.webp" alt="Angular layout"><br><b>Angular</b>: slanted bars, sharp corners and strong colour</td>
</tr>
<tr>
<td><img src="docs/paper.webp" alt="Paper layout"><br><b>Paper</b>: ink on white, with the time in words</td>
<td><img src="docs/mist.webp" alt="Mist layout"><br><b>Mist</b>: round shapes, a flower clock and springy motion</td>
</tr>
<tr>
<td><img src="docs/terminal.webp" alt="Terminal layout"><br><b>Terminal</b>: one font, thin borders, no wasted space</td>
<td><img src="docs/zen.webp" alt="Zen layout"><br><b>Zen</b>: snow, one thin clock and nothing else</td>
</tr>
</table>

### Layouts after other desktops

Eight more, after desktops that other people made.

<table>
<tr>
<td width="50%"><img src="docs/nightroad.webp" alt="Night road layout"><br><b>Night road</b>: a tiled taskbar with a maze for your desktops</td>
<td width="50%"><img src="docs/halfbar.webp" alt="Half bar layout"><br><b>Half bar</b>: a short bar flowing out of the top edge, and a dock below</td>
</tr>
<tr>
<td><img src="docs/picframe.webp" alt="Picture frame layout"><br><b>Picture frame</b>: a frame round the whole screen</td>
<td><img src="docs/control.webp" alt="Control room layout"><br><b>Control room</b>: a globe, a working terminal and a keyboard that lights up</td>
</tr>
<tr>
<td><img src="docs/embers.webp" alt="Orange grid layout"><br><b>Orange grid</b>: the control room in burning orange</td>
<td><img src="docs/impulse.webp" alt="Impulse layout"><br><b>Impulse</b>: a bar that hugs the screen, with switches always open</td>
</tr>
<tr>
<td><img src="docs/leafrail.webp" alt="Leaf rail layout"><br><b>Leaf rail</b>: everything on one side, with a cookie clock</td>
<td><img src="docs/waffle.webp" alt="Waffle layout"><br><b>Waffle</b>: a familiar taskbar with a centred dock</td>
</tr>
</table>

Night road, Half bar and Picture frame are after [Serpantinum](https://github.com/ilyamiro/serpantinum) by ilyamiro. Control room and Orange grid are after [eDEX-UI](https://github.com/GitSquared/edex-ui) by GitSquared. Impulse, Leaf rail and Waffle are after [dots-hyprland](https://github.com/end-4/dots-hyprland) by end-4. Only the look is shared. The code here was written from scratch.

### More from Selmora Screens

[Selmora Screens](https://supritborkar16.github.io/selmora-screens/) has more setups and hundreds of parts to try in your browser. Copy a setup code there and paste it in **Settings, Layouts**. You try it first, then keep it or put yours back. Parts that this version does not have yet are left out.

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

Pick the **lock screen** you like in Settings. Any key opens it.

## Shortcuts

| Key | Does | Key | Does |
| :---: | --- | :---: | --- |
| <kbd>Space</kbd> | Search | <kbd>1</kbd> to <kbd>5</kbd> | Switch desktop |
| <kbd>Enter</kbd> | Terminal, on an empty desktop | <kbd>Tab</kbd> | See all desktops |
| <kbd>C</kbd> | Claude Code | <kbd>F</kbd> | Window full screen |
| <kbd>W</kbd> | Wallpapers | <kbd>V</kbd> | Float a window |
| <kbd>E</kbd> | Edit the desktop | <kbd>Q</kbd> | Close a window |
| <kbd>P</kbd> | Next layout | <kbd>D</kbd> | Light or dark |
| <kbd>R</kbd> | Surprise me | <kbd>Ctrl</kbd> + <kbd>Z</kbd> | Undo |
| <kbd>S</kbd> | Side panel | <kbd>L</kbd> | Lock |

Every one of these except the number keys can be changed in Settings. While you type in the terminal, <kbd>Ctrl</kbd> + <kbd>Space</kbd> opens search.

Brave, Spotify and the Claude Code app open in windows of their own. In search, **Claude Code** opens in the terminal and **Claude Code app** opens the app. <kbd>Alt</kbd> + <kbd>Tab</kbd> moves between them and the windows of the desktop, and the <kbd>Windows</kbd> key puts them away and shows the desktop.

The single letters work on the desktop itself. These work everywhere, also inside Brave, Spotify and the terminal:

| Key | Does | Key | Does |
|---|---|---|---|
| <kbd>Windows</kbd> + <kbd>Space</kbd> | Search | <kbd>Windows</kbd> + <kbd>Q</kbd> | Close the window |
| <kbd>Windows</kbd> + <kbd>T</kbd> or <kbd>Enter</kbd> | New terminal | <kbd>Windows</kbd> + <kbd>B</kbd> | Brave |
| <kbd>Windows</kbd> + <kbd>E</kbd> | Files | <kbd>Windows</kbd> + <kbd>C</kbd> | Claude Code |
| <kbd>Windows</kbd> + <kbd>I</kbd> | Settings | <kbd>Windows</kbd> + <kbd>W</kbd> | Wallpapers |
| <kbd>Windows</kbd> + <kbd>F</kbd> | Full size | <kbd>Windows</kbd> + <kbd>1</kbd> to <kbd>5</kbd> | Go to a desktop |
| <kbd>Windows</kbd> + <kbd>Tab</kbd> | See all desktops | <kbd>Windows</kbd> + <kbd>D</kbd> | Show the desktop |
| <kbd>Windows</kbd> + <kbd>L</kbd> | Lock | <kbd>Windows</kbd> + <kbd>K</kbd> | Keyboard light |
| <kbd>Windows</kbd> + <kbd>Shift</kbd> + <kbd>S</kbd> | Screenshot of a part | <kbd>Print</kbd> | Screenshot of everything |
| <kbd>Windows</kbd> + <kbd>←</kbd> <kbd>→</kbd> <kbd>↑</kbd> <kbd>↓</kbd> | Window to a side, full size, or back | <kbd>Alt</kbd> + <kbd>F4</kbd> | Close the window |
| <kbd>Windows</kbd> + <kbd>V</kbd> | What you copied | <kbd>Alt</kbd> + <kbd>Tab</kbd> | Switch windows |
| <kbd>Windows</kbd> + <kbd>.</kbd> | Emoji | <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>Esc</kbd> | Task Manager |
| <kbd>Windows</kbd> + <kbd>A</kbd> | Quick settings | <kbd>Windows</kbd> + <kbd>N</kbd> | Notifications and calendar |
| <kbd>Windows</kbd> + <kbd>R</kbd> | Run something | <kbd>Windows</kbd> + <kbd>X</kbd> | Quick menu |
| <kbd>Windows</kbd> + <kbd>P</kbd> | Second screen | <kbd>Ctrl</kbd> + <kbd>Alt</kbd> + <kbd>Delete</kbd> | Lock, Task Manager, shut down |
| <kbd>Windows</kbd> + <kbd>M</kbd> | Put all programs away | <kbd>Windows</kbd> + <kbd>+</kbd> | Magnify, and <kbd>-</kbd> to go back |
| <kbd>Windows</kbd> + <kbd>Ctrl</kbd> + <kbd>→</kbd> | Next desktop, <kbd>←</kbd> the one before | <kbd>Windows</kbd> + <kbd>Ctrl</kbd> + <kbd>D</kbd> | An empty desktop, <kbd>F4</kbd> closes it |

What you copied is only kept in memory: it is gone when you switch off, and never written to the stick.

Screenshots go to Pictures, Screenshots, and are ready to paste. **Claude Code** can also look at the screen and use the mouse and keyboard, after asking you: tell it "test Selmora" and it writes what it found to Documents.

The laptop's own keys for sound, screen brightness and keyboard light work too, if Linux knows them on that laptop. The keyboard light starts on, and stays how you left it.

Settings starts with this computer: Wi-Fi, Bluetooth, sound, screen and light. Wi-Fi also says when it is connected but there is no internet.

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
| Claude Code, in the terminal | ✅ Works up to the sign-in page, not tested past it |
| Claude Code app | ✅ Opens to its welcome page. Signing in is not tested yet. Its Cowork part is left out |
| Brave and Spotify | ✅ They open. Signing in is not tested yet |
| Files and settings kept after a restart or rebuild | ✅ Works |
| PC backup: made in Windows, opened in Selmora | ✅ Works with sample files, not tried on a real PC |
| Songs from your Music folder | ✅ Works |
| Keyboard light and laptop keys | ⏳ Tested on a pretend light, not on a real laptop yet |
| Wi-Fi: on, off and joining a network | ⏳ Works with simulated networks, not tried on a PC with Wi-Fi |
| Sound level and battery on the bar | ✅ In the virtual machine the battery is the one of the PC around it |
| Weather | 🎨 Example only |
| Opening your documents from the stick in Windows, Mac or Linux | ⏳ Works in a virtual machine, not tried on a real stick yet |
| Going back to the version before, when a new one does not start | ⏳ Works in a virtual machine, not tried on a real stick yet |
| Putting it on a USB stick | ⏳ Worked on one real stick. The new layout is not tried on a real one yet |
| Starting a real PC from a USB stick | ✅ Started on one real laptop. Other PCs are not tried yet |

## Put it on a USB stick

> [!WARNING]
> **Everything on the stick is erased**, unless it already has Selmora and you choose `UPDATE`. Copy what you want to keep off it first. Back up your PC too, before you start it from a stick for the first time.

1. Plug in a USB stick of 8 GB or more, and start Docker Desktop.
2. Double-click `Put Selmora on a stick.bat` in the [`OS`](OS) folder. The first time it builds the system for real PCs, which takes several minutes.
3. Choose the stick, look at what is on it, and type `ERASE`. Windows asks for permission, then it writes and checks every byte.
4. When Windows offers to format a drive, choose **Cancel**.

- The first start sets up the rest of the stick, right after the desktop opens. Then your documents show up as a drive called `SELMORA`.
- It only takes drives in a USB port. The disk Windows is on is refused, and so is a drive with your PC backup on it.
- The stick starts empty: your files and logins from the virtual machine are not copied to it.
- Writing it again erases the files and logins you saved in it.
- Nothing on it is locked. Anyone who finds the stick can read your files and use the Claude, Brave and Spotify logins on it.

### Your documents on any PC

Plug the stick into a PC that is already running, and open the drive called **SELMORA**. Your Documents, Pictures, Music, Videos and Downloads are in it. Change them there or add your own: they are in Selmora the next time you start it. What you put next to those folders is in **SELMORA** in your files.

- Shut Selmora down before you unplug the stick, and use "eject" or "safely remove" on other PCs.
- Everything else, such as settings, logins and `Projects`, stays in a private space that Windows cannot open.
- Some things do not exist on such a drive: links, and names with `? : * " < > |` in them. When Selmora finds those while moving your files, it keeps them in **Only in Selmora**.

| Stick | Private space | Room for a second version | SELMORA |
| --- | --- | --- | --- |
| 8 GB | 2 GB | no | about 4 GB |
| 16 GB | 3 GB | yes | about 8 GB |
| 32 GB | 7 GB | yes | about 20 GB |
| 64 GB | 15 GB | yes | about 44 GB |
| 128 GB | 17 GB | yes | about 106 GB |
### Update a stick

After changing the code, shut Selmora down, plug the stick into Windows, and run `.\OS\write-stick.ps1 -Rebuild`. Choose the stick and type `UPDATE`. It replaces only the system. Your files, settings and logins stay.

The new version is written next to the one you have. If the update stops halfway, or the new version does not reach the desktop twice, the one you had starts again. You can also choose it yourself: tap <kbd>F4</kbd> while it starts.

A stick with no room for two versions is updated in place. If that stops halfway, it does not start until you run the update again. Your files are still there.

**A stick from before January 2027** gets the new layout at its first update. Your files are copied to this PC, the copy is checked, and then they are put back. This needs Docker Desktop. If the writing stops halfway, run it again and type `PUT BACK`. Afterwards, start Selmora once, then delete the `.keep` file in `OS\out\stick`: it holds your logins.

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
| The power goes, or the stick is pulled out | Brave can lose its last 10 minutes of history, tabs and logins. The rest is safe |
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
    D --> H["Brave, Spotify, Claude app<br/>windows above it"]
    D <--> E["Helper<br/>terminal, files, power"]
    E --> F[("SELMORA<br/>your documents, on any PC")]
    E --> G[("Private space<br/>settings and logins, no password")]
```

- **The system is read-only.** Your settings and logins have their own part of the disk, and your documents have one that every PC can open.
- **Brave runs from memory.** It saves many small things, and a slow stick makes the whole desktop wait for each one. Changes go to the stick every 10 minutes, when Brave closes, and at shut down.
- **The Claude, Brave and Spotify logins need no password.** They stay on the stick, so keep it safe.
- **The desktop is plain HTML, CSS and JavaScript,** with no framework and no build step.

| Folder | Holds |
| --- | --- |
| [`Backup/`](Backup) | The backup program for Windows |
| [`OS/`](OS) | The system, and the scripts that build and run it |
| [`OS sample/`](OS%20sample) | The desktop itself, which the build copies in |
| [`logo/`](logo) | The logo, for dark and light backgrounds, and the mark alone |
| [`docs/`](docs) | The pictures and the video on this page |

Some names inside still say `usbkit`, from before the project was called Selmora.

---

<div align="center">
<sub>The layout pictures come from Selmora Screens. The video and the other pictures show the real desktop and its terminal, opened in a browser, with sample files and example weather. The wallpapers belong to their artists and are not in this repository.</sub>
</div>
