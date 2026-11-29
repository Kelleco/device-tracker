# Device Tracker

A phone web app for logging pest control device locations while you tour a site. Each location gets a number (Location 001, 002, …) with a level, map, grid reference, notes and any number of devices with quantities. It shows a table and totals and exports CSV. Data syncs to a Google Sheet.

- **Works offline.** Once opened, the app loads with no signal. Entries are saved on the phone first and sync to the Sheet when signal returns.
- **Installs like an app.** Add it to your home screen for a full-screen app with its own icon.
- **No accounts.** Anyone with the link and the sync key can use it.

```
index.html             the app (one file)
sw.js                  offline support (service worker)
manifest.webmanifest   home-screen app settings
icons/                 app icons
apps-script/Code.gs    the Google Sheet sync script
```

---

## 1. Put the app on GitHub Pages

1. Create a new repository on GitHub, for example `device-tracker`. Public is required for free GitHub Pages on a personal account.
2. Upload every file in this folder, keeping the `icons/` and `apps-script/` folders. You can drag them in with **Add file → Upload files**.
3. In the repository, go to **Settings → Pages**.
4. Under **Build and deployment**, set **Source** to **Deploy from a branch**, choose **main** and **/ (root)**, then **Save**.
5. After a minute or two the page shows your link, for example `https://<your-username>.github.io/device-tracker/`.

The app works on its own straight away, saving on the phone only. Set up the Sheet next so data syncs and backs up.

> **Note:** the repository is public, so anyone can read the app's code. Your data is not in the repository. It lives in your Google Sheet, protected by the sync key. Never commit the sync key to the repository.

## 2. Set up the Google Sheet sync

1. Create a new Google Sheet, for example "Device Tracker data".
2. Open **Extensions → Apps Script**.
3. Delete the starter code, paste in the whole of `apps-script/Code.gs`, and click **Save**.
4. Set the sync key:
   - Click **Project Settings** (the gear on the left).
   - Under **Script properties**, click **Add script property**.
   - Set **Property** to `TOKEN` and **Value** to a long random phrase only you know, for example `harbour-ladder-71-quartz`.
   - Click **Save script properties**.
5. Deploy it:
   - Click **Deploy → New deployment**, then the gear next to "Select type", then **Web app**.
   - Set **Execute as** to **Me** and **Who has access** to **Anyone**.
   - Click **Deploy**, then **Authorize access** and allow it. Google warns that the app isn't verified. Choose **Advanced → Go to (project name)**, because this is your own script.
   - Copy the **Web app URL**. It ends in `/exec`.

"Anyone" means the URL can be reached without a Google login, which phones need. Every request still has to carry your sync key, or the script refuses it.

## 3. Connect each phone

1. Open your GitHub Pages link on the phone.
2. Go to **Options → Google Sheet sync**.
3. Paste the **Web app URL** and type the **sync key**, then tap **Save and connect**.
4. The status should read "Connected". The Sheet gains these tabs:
   - **Locations:** one row per location. This is what the app reads and writes.
   - **Devices:** one row per device line, rebuilt on every save. Good for pivot tables and reports.
   - **Options:** the Levels, Map and Devices dropdown choices.
   - **Deleted:** a copy of every location removed in the app, with the time it was removed.

Anything entered before connecting is sent to the Sheet when you connect. If two phones both used the same location number before connecting, the last one to connect wins that number.

## 4. Add it to the home screen

- **iPhone (Safari):** open the link, tap **Share**, then **Add to Home Screen**.
- **Android (Chrome):** open the link, tap **⋮**, then **Install app** or **Add to Home screen**.

Open it once with signal after installing, so the offline copy is saved.

---

## Using it

- **Entry:** pick Level and Map, then tap **Grid coordinates** to set the letter and number with the dials and press **Set**. Add notes, then choose devices and how many. Use **+ Add another device** for more device types at the same spot. **Next location** moves on, and the dropdowns start on your last choices.
- **Table:** shows every location with its devices and quantities. Tap a row to edit it. **Export CSV** gives one row per device line.
- **Totals:** shows locations recorded, total devices, a count for each device type, and devices by level.
- **Options:** add, edit, reorder or remove dropdown choices. Editing a choice renames it on every location that uses it.

The status line under the heading shows where your data is, for example "Synced with Google Sheet" or "No signal: 3 changes saved on this phone, will sync automatically". The app retries on its own and also syncs when you switch back to it. It checks the Sheet for other phones' changes every 30 seconds while open.

## Things to know

- **Edit in the app, not the Sheet.** The app owns the **Locations** tab and rewrites rows when they change. Editing other tabs, or adding your own tabs and formulas, is fine.
- **Sharing with a colleague:** give them the Pages link, the Web app URL and the sync key. You all work in the same list.
- **Changing the sync key:** update `TOKEN` in Script properties, then re-enter the new key on each phone.
- **Updating the app:** after you change `index.html`, bump `VERSION` in `sw.js` (for example to `v2`), so installed phones pick up the new version the next time they open with signal.
- **Updating the script:** after editing `Code.gs`, go to **Deploy → Manage deployments**, edit the deployment, choose **New version**, and deploy. The URL stays the same.
- **Starting a new site:** **Table → Start a new site** removes all locations from the app and the Sheet. Removed rows are copied to the **Deleted** tab first. Making a copy of the Sheet keeps a full record.
