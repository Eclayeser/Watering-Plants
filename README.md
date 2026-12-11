# Plant Watering

A small website that runs on your own computer (Windows, Mac or Linux) and tells you **which flower pots need water, when, and how much**.
Open it, see what is due, water your plants and tick them off.

![My plants](docs/dashboard.png)
![The watering list](docs/due-window.png)

## What it does

- **Watering list on every start.** Each time you open the app, a window lists the pots that need water today or are late, with how much water each one needs. The most overdue pot is at the top and highlighted.
- **Tick off as you go.** Press **Watered** for each pot, or **Water all** for all of them at once. Pressed the wrong one? Press **Undo**.
- **"Not today".** If the soil is still wet, skip a pot and it will be asked about again tomorrow.
- **Your pots.** Each pot has a photo, a name, how often to water it (every N days), how much water (ml), when it was last watered, and notes. You can add, change and delete pots at any time.
- **Feed.** Below your pots you can post notes, photos and videos, for example a picture of a new leaf. The newest posts are shown first. Press **Show older posts** to see more.
- **Private and offline.** Everything stays on your computer. No account and no internet are needed, and nothing is uploaded anywhere.

---

## Install (once)

You don't need a GitHub account, git, or to install anything yourself.

### On Windows

Choose **one** of these two ways.

**Way 1: paste one command**

1. Click **Start**, type **PowerShell** and press **Enter**. A blue or black window opens.
2. Copy the line below, paste it into that window (right-click pastes) and press **Enter**:

   ```powershell
   irm https://raw.githubusercontent.com/Eclayeser/Watering-Plants/main/install.ps1 | iex
   ```

**Way 2: double-click a file**

1. Get the file **`Install Plant Watering.bat`**:
   - someone can send it to you, or
   - download it [from this page](https://github.com/Eclayeser/Watering-Plants/blob/main/Install%20Plant%20Watering.bat) by clicking the **Download raw file** button (the arrow pointing down, top right).
2. Double-click it.

   If Windows shows a blue "Windows protected your PC" box, click **More info**, then **Run anyway**.
   Windows shows this for any file downloaded from the internet.

### On a Mac or on Linux

1. Open **Terminal**:
   - **Mac:** press **Cmd+Space**, type **Terminal** and press **Enter**.
   - **Linux:** open **Terminal** from your apps menu (on Ubuntu, press **Ctrl+Alt+T**).
2. Copy the line below, paste it into Terminal and press **Enter**:

   ```bash
   curl -fsSL https://raw.githubusercontent.com/Eclayeser/Watering-Plants/main/install.sh | bash
   ```

### What the installer does

1. It downloads Plant Watering into a folder called **Plant Watering** in your home folder:
   - Windows: `C:\Users\<your name>\Plant Watering`
   - Mac: `/Users/<your name>/Plant Watering`
   - Linux: `/home/<your name>/Plant Watering`
2. If your computer doesn't have **Node.js** yet, it downloads it from nodejs.org. Node.js is the free program that runs the app. It is checked against nodejs.org's official checksum and stored inside the Plant Watering folder. Nothing else on your computer changes, and no administrator password is needed.
3. It gives you a way to open the app, then starts it:
   - **Windows:** a **Plant Watering** icon on your desktop.
   - **Mac:** a **Plant Watering** app, which you can open from Launchpad or Spotlight.
   - **Linux:** **Plant Watering** in your apps menu, plus an icon on your desktop if you have one.

**To update** later, run the same command or file again. Your plants, photos and posts are kept.

**To uninstall**, back up your `data` folder if you want to keep it (see below). Then delete:
- the Plant Watering folder
- on Windows, the desktop icon
- on a Mac, the Plant Watering app in the Applications folder inside your home folder
- on Linux, `plant-watering.desktop` in `~/.local/share/applications` and on your desktop

---

## Use it

1. Open Plant Watering:
   - **Windows:** double-click the **Plant Watering** icon on your desktop.
   - **Mac:** open **Plant Watering** from Launchpad, or press **Cmd+Space** and type **Plant Watering**.
   - **Linux:** open **Plant Watering** from your apps menu.
2. A small text window opens: that is the app running. Your browser then opens on your plants.
3. When you are finished, **close that window**. That stops the app.

If the browser doesn't open by itself, type **`localhost:8765`** into your browser's address bar.

---

## Your data and backups

Everything you enter (pots, photos, videos and feed posts) is saved in the **`data`** folder inside the Plant Watering folder.
If you used the installer, that is `Plant Watering/data` in your home folder (on Windows, `C:\Users\<your name>\Plant Watering\data`).
The app also shows the location at the bottom of the page.

- **Back up:** close the app, then copy the whole `data` folder to a USB stick, an external drive or a cloud folder.
- **Restore:** close the app, then put the copied `data` folder back into the Plant Watering folder.
- **Updating:** run the installer again. It replaces the app's files and never touches the `data` folder.
- **New computer:** run the installer on the new computer, close the app, then copy your `data` folder into its Plant Watering folder. This works between Windows, Mac and Linux too.

The `data` folder is never uploaded to GitHub. The `.gitignore` file excludes it.

> **If you use git:** `git pull` keeps your data, but `git clean -x` would delete it, because ignored files count as "untracked".
> Make a backup before any clean-up.

You can keep the data somewhere else by setting the `PLANT_DATA_DIR` environment variable to another folder.

---

## Good to know

- **Photos:** JPG, PNG, WebP, GIF. iPhone **HEIC** photos can't be shown by most browsers. Change your iPhone to save photos as "Most Compatible" (Settings › Camera › Formats), or convert them first.
- **Videos:** MP4, WebM, MOV. Some iPhone videos (HEVC) may not play in the browser; MP4 files from most phones work.
  On some Linux systems (Fedora, for example), Firefox can only play MP4 videos after you install the extra video codecs your system offers.
- **Late plants are counted correctly even if the app was closed for days.** The app works it out from the date each pot was last watered.
- **Leave the page open overnight?** It notices the new day by itself and shows the new watering list.
- **Only your computer can open the app.** It is not visible to other devices on your network.

## Troubleshooting

| What you see | What to do |
| --- | --- |
| The installer says it "did not finish" | Read the red message. Usually the computer was offline: connect to the internet and run the installer again. |
| The browser says the page can't be reached | The app's window was closed. Start the app again. |
| "Port 8765 is used by another program" | Another program uses the same port. Close it, or set the `PORT` environment variable to e.g. `8766`. |
| The Windows desktop icon stopped working | You probably moved the Plant Watering folder. In that folder, double-click `Create desktop shortcut`. |
| Mac or Linux: the icon stopped working | You probably moved or renamed the Plant Watering folder. Move it back to your home folder and name it exactly `Plant Watering`. Don't run the install command before that: it would create a second, empty copy. |
| Linux: the desktop icon only shows text or asks before opening | Right-click it and choose **Allow Launching**. Or open the app from the apps menu. |

---

## For developers

- No dependencies and no build step: Node.js 18 or newer runs `server.js` directly.
- **Starting the app:**
  - `npm start` (add `-- --no-open` to skip opening the browser)
  - Windows: `Start Plant Watering.bat`
  - Mac/Linux: `sh start.sh`; on a Mac you can also double-click `Start Plant Watering.command`

  Each launcher uses `runtime/node` if it is present, then a system Node.js 18+. Otherwise it fetches a portable Node.js LTS from nodejs.org with `scripts/get-node.ps1` (Windows) or `scripts/get-node.sh` (Mac/Linux).
  On Linux, `get-node.sh` falls back to the previous LTS line if the newest one can't run (Node.js 26 needs `libatomic`, which minimal installs lack).
- **Installers:**
  - `install.ps1` (Windows) downloads `<repo>/archive/refs/heads/main.zip` and creates the desktop shortcut. `Install Plant Watering.bat` runs the `install.ps1` next to it if there is one, otherwise it downloads the online version.
  - `install.sh` (Mac/Linux) downloads `<repo>/archive/refs/heads/main.tar.gz` and creates the Mac app bundle or the Linux `.desktop` entry.
  - Both copy the app into `Plant Watering` in the home folder, keep `data/` and `runtime/`, fetch Node.js if needed, and close a running copy before updating. `install.sh` does that through `POST /api/shutdown`; `install.ps1` stops the process that listens on the app's port.
  - Environment variables override the defaults: `PLANT_WATERING_DIR`, `PLANT_WATERING_SOURCE` (a URL or a local archive) and `PLANT_WATERING_NO_START=1`. For `install.sh` there are also `PLANT_WATERING_NO_SHORTCUT=1` and `PLANT_WATERING_FORCE_NODE=1`.
- **Tests:** `tests/install-test.sh` and `tests/install-test.ps1` install, update and run the app in a temporary folder. GitHub Actions runs them on Ubuntu, macOS and Windows after every push (`.github/workflows/installers.yml`).
- `server.js`: a small HTTP server with a JSON API, file uploads streamed to `data/media/`, and the saved data in `data/plants-data.json`.
  - Each save writes a temporary file and then swaps it in, keeping the previous version as `plants-data.backup.json`.
  - It only listens on 127.0.0.1. It refuses requests addressed to any other host name, and JSON requests without an `application/json` content type, so other websites can't use your browser to change your data.
- `public/`: the page (`index.html`, `styles.css`, `app.js`) and the bundled fonts (Fraunces and Inter, SIL Open Font License).
- `scripts/make-icon.js` draws the icons in `assets/` (`.ico` for Windows, `.icns` for Mac, `.png` for Linux). `scripts/create-shortcut.ps1` makes the Windows desktop shortcut.
