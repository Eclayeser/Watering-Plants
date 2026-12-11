# Plant Watering

A small website that runs on your own Windows PC and tells you **which flower pots need water, when, and how much**.
Open it, see what is due, water your plants and tick them off.

![The watering list that opens when you start the app](docs/due-window.png)

## What it does

- **Watering list on every start.** Each time you open the app, a window lists the pots that need water today or are late, with how much water each one needs. The most overdue pot is at the top and highlighted.
- **Tick off as you go.** Press **Watered** for each pot, or **Water all** for all of them at once. Pressed the wrong one? Press **Undo**.
- **"Not today".** If the soil is still wet, skip a pot and it will be asked about again tomorrow.
- **Your pots.** Each pot has a photo, a name, how often to water it (every N days), how much water (ml), when it was last watered, and notes. You can add, change and delete pots at any time.
- **Feed.** Below your pots you can post notes, photos and videos, for example a picture of a new leaf. The newest posts are shown first. Press **Show older posts** to see more.
- **Private and offline.** Everything stays on your PC. No account and no internet are needed, and nothing is uploaded anywhere.

---

## Install (once)

You don't need a GitHub account, git, or to install anything yourself. Choose **one** of these two ways.

### Way 1: paste one command

1. Click **Start**, type **PowerShell** and press **Enter**. A blue or black window opens.
2. Copy the line below, paste it into that window (right-click pastes) and press **Enter**:

   ```powershell
   irm https://raw.githubusercontent.com/Eclayeser/Watering-Plants/main/install.ps1 | iex
   ```

### Way 2: double-click a file

1. Get the file **`Install Plant Watering.bat`**:
   - someone can send it to you, or
   - download it [from this page](https://github.com/Eclayeser/Watering-Plants/blob/main/Install%20Plant%20Watering.bat) by clicking the **Download raw file** button (the arrow pointing down, top right).
2. Double-click it.

   If Windows shows a blue "Windows protected your PC" box, click **More info**, then **Run anyway**.
   Windows shows this for any file downloaded from the internet.

### What the installer does

1. It downloads Plant Watering into a folder called **Plant Watering** in your user folder (`C:\Users\<your name>\Plant Watering`).
2. If this PC doesn't have **Node.js** yet, it downloads it from nodejs.org. Node.js is the free program that runs the app. It is checked against nodejs.org's official checksum and stored inside the Plant Watering folder. Nothing else on your PC changes, and no administrator password is needed.
3. It puts a **Plant Watering** icon on your desktop and starts the app.

**To update** later, run the same command or file again. Your plants, photos and posts are kept.

**To uninstall**, back up your `data` folder if you want to keep it (see below). Then delete the Plant Watering folder and the desktop icon.

---

## Use it

1. Double-click the **Plant Watering** icon on your desktop.
2. A black window opens: that is the app running. Your browser then opens on your plants.
3. When you are finished, **close the black window**. That stops the app.

If the browser doesn't open by itself, type **`localhost:8765`** into your browser's address bar.

---

## Your data and backups

Everything you enter (pots, photos, videos and feed posts) is saved in the **`data`** folder inside the Plant Watering folder.
If you used the installer, that is `C:\Users\<your name>\Plant Watering\data`.
The app also shows the location at the bottom of the page.

- **Back up:** close the app, then copy the whole `data` folder to a USB stick, an external drive or a cloud folder.
- **Restore:** close the app, then put the copied `data` folder back into the Plant Watering folder.
- **Updating:** run the installer again. It replaces the app's files and never touches the `data` folder.
- **New PC:** run the installer on the new PC, close the app, then copy your `data` folder into its Plant Watering folder.

The `data` folder is never uploaded to GitHub. The `.gitignore` file excludes it.

> **If you use git:** `git pull` keeps your data, but `git clean -x` would delete it, because ignored files count as "untracked".
> Make a backup before any clean-up.

You can keep the data somewhere else by setting the `PLANT_DATA_DIR` environment variable to another folder.

---

## Good to know

- **Photos:** JPG, PNG, WebP, GIF. iPhone **HEIC** photos can't be shown by browsers on Windows. Change your iPhone to save photos as "Most Compatible" (Settings › Camera › Formats), or convert them first.
- **Videos:** MP4, WebM, MOV. Some iPhone videos (HEVC) may not play in the browser; MP4 files from most phones work.
- **Late plants are counted correctly even if the app was closed for days.** The app works it out from the date each pot was last watered.
- **Leave the page open overnight?** It notices the new day by itself and shows the new watering list.
- **Only your PC can open the app.** It is not visible to other devices on your network.

## Troubleshooting

| What you see | What to do |
| --- | --- |
| The installer says it "did not finish" | Read the red message. Usually the PC was offline: connect to the internet and run the installer again. |
| The browser says the page can't be reached | The black window was closed. Start the app again from the desktop icon. |
| "Port 8765 is used by another program" | Another program uses the same port. Close it, or set the `PORT` environment variable to e.g. `8766`. |
| The desktop icon stopped working | You probably moved the Plant Watering folder. In that folder, double-click `Create desktop shortcut`. |

---

## For developers

- No dependencies and no build step: Node.js 18 or newer runs `server.js` directly.
- Start with `npm start` (add `-- --no-open` to skip opening the browser), or double-click `Start Plant Watering.bat`.
  The `.bat` uses `runtime\node\node.exe` if present, then a system Node.js 18+. Otherwise it runs `scripts/get-node.ps1` to fetch a portable Node.js LTS from nodejs.org.
- `install.ps1`: the installer. It downloads `<repo>/archive/refs/heads/main.zip`, copies it into `%USERPROFILE%\Plant Watering` and keeps `data\` and `runtime\`. Then it fetches Node.js if needed and creates the shortcut.
  `Install Plant Watering.bat` runs the `install.ps1` next to it if there is one, otherwise it downloads the online version.
  For testing, these environment variables override the defaults: `PLANT_WATERING_DIR`, `PLANT_WATERING_SOURCE` (a URL or a local `.zip`) and `PLANT_WATERING_NO_START=1`.
- `server.js`: a small HTTP server with a JSON API, file uploads streamed to `data/media/`, and the saved data in `data/plants-data.json`. Each save writes a temporary file and then swaps it in, keeping the previous version as `plants-data.backup.json`.
- `public/`: the page (`index.html`, `styles.css`, `app.js`) and the bundled fonts (Fraunces and Inter, SIL Open Font License).
- `scripts/make-icon.js` draws `assets/plant-watering.ico`; `scripts/create-shortcut.ps1` makes the desktop shortcut.
