# pfHealth

A single-page React + TypeScript PWA designed to be installed from a Raspberry Pi
and then used offline. A dark, yellow-accented character tracker is optimized for
touch on mobile screens in either orientation.

## Tracking hit points

- Scroll horizontally through the party in landscape or vertically in portrait.
  Use the **+** tile after the characters to add a name and a positive
  whole-number max HP; new characters start at full HP.
- The name and **current/max** HP share one compact row, with current HP larger.
- Use the up/down arrows in the **10**, **5**, and **1** columns to increase
  or decrease the pending signed adjustment by that step size. It starts at
  zero; up adds and down subtracts, including across zero.
- Tap the yellow button displaying the signed adjustment to submit it. There is
  no separate number input. Zero disables submission; HP stays between 0 and max
  HP. After a successful submission, the adjustment resets to zero; if saving
  fails, it remains available to retry.
- The **BM** checkbox to the left of submit toggles a red X independently for
  each character. It saves immediately, survives reloads, and syncs across tabs.
  It has no effect on HP or submissions. Existing characters without a saved BM
  flag start unchecked.
- Hold a character's name or max HP for 450 ms to edit it. Keyboard and
  assistive-technology users can activate those buttons with Enter/Space.
  Reducing max HP also caps current HP at the new maximum.
- Click or tap outside any character dialog, or press Escape, to cancel without
  saving changes. Only the submit button saves an added or edited character.
- To remove a character, hold their **name**, then hold the **X** icon beside
  **Name** for 700 ms. There is no confirmation dialog. Releasing early,
  moving away, or closing the editor cancels the hold. Keyboard users can focus
  the X and hold Enter or Space for the same duration; a tap does not remove.
  The icon is labeled **Remove character** for assistive technology. Removals
  save on this device, work offline, and cannot be undone.

Character names, max HP, current HP, and BM flags are saved on this device after
every change; the top-right indicator shows the save status. Saved changes synchronize
between tabs at the same origin in the same browser profile. There are no accounts
or synchronization between devices. Pending adjustment selections are
temporary and reset when the page reopens.

## Settings

The gear beside the save indicator opens `/settings`; click it again, or click
the **pfHealth** logo, to return to the tracker. Counter increments are
configurable independently, from left to right,
and default to **10, 5, 1**. Increments must be positive whole numbers; matching
increments are allowed.

The 9px-tall HP progress bar uses absolute point distances, not percentages,
for its color rules.
Current HP turns red only when the bar is red; otherwise it stays white.
Maximum HP always stays white:

- **Red:** current HP is within **15** points of zero by default.
- **Orange:** current HP is within **25** points of zero by default.
- **Yellow:** above the orange range and below `max HP - Z`, where Z defaults
  to **20** points from maximum.
- **Green:** from `max HP - Z` through full HP, inclusive, unless red or orange
  applies.

Red and orange boundaries are inclusive. Red wins overlapping danger ranges,
then orange; the remaining range is yellow below the green-zone cutoff. Thresholds
must be nonnegative whole numbers, with orange at least red. For example, with
100 max HP the defaults give red at 0-15, orange at 16-25, yellow at 26-79, and
green at 80-100. Smaller max HP values may have overlapping ranges.

Valid settings changes apply and save on this device immediately as you type;
there is no save button. Invalid or incomplete entries show an error and remain
unsaved, preserving the last valid settings. Failed writes are reported in the
header and leave saved values unchanged.
The settings route, including direct reloads, works offline after the app shell
has been cached. Settings, character dialogs, and tracker controls fit landscape
screens as short as 320 CSS pixels at widths of 480 pixels or more, without vertical scrolling
(excluding the on-screen keyboard or expanded error messages).

## Development

Use Node.js 22.12+ (or 20.19+) and npm.

```sh
npm ci
npm run dev
```

```sh
npm run lint
npm run build
npx playwright install chromium
npm test
```

The build type-checks TypeScript and creates a static site in `dist`. Tests build
the production app and verify its install metadata, offline reload, and offline
reopening, character and settings persistence, color thresholds, editing, HP
bounds, and touch layout. The
service worker is intentionally enabled only in production builds;
`npm run dev` does not provide offline support.

The scoped `workbox-build` dependency override uses a patched `glob` release
instead of Workbox's vulnerable older range. The production/offline tests cover
the resulting precache build.

## Install and use offline

1. Host the contents of `dist` at the root of an **HTTPS** origin.
2. Visit that address on the target device while connected to the Pi. Keep the
   page open until its service worker finishes installing and caching the app.
3. Use the browser's Install/Add to Home Screen action (on iOS, use Safari's
   Share > Add to Home Screen).
4. Open the installed app once, then disconnect and confirm it still opens.

The manifest, icons, HTML, bundled JavaScript, and CSS are precached locally.
There are no external fonts, CDNs, APIs, analytics, or backend requirements.
After the initial cache completes, opening and reloading the app works without
the Pi or an internet connection. If reconnected, the browser can check for
updates and install a new version; no connection is required to use the cached
version. To check manually, connect to the app host and select **Check for
updates** in Settings. The app reloads after a successful check; saved characters
and settings remain on the device. Correct any unsaved settings before checking.
This updates the installed app on that device, not the Pi's server; update the
server separately first. Browser installation UI and support vary by platform.

## Raspberry Pi hosting

### Scripted installation

Use Raspberry Pi OS Bookworm or newer with systemd; 64-bit OS is recommended.
The Node bootstrap supports ARM64 and ARMv7, not ARMv6-only Pi models. Run these
commands in a normal SSH/login session as your regular, sudo-capable Pi user,
**not** with `sudo bash`. The scripts need internet access for package downloads.

After manually cloning:

```sh
git clone https://github.com/wmaltmann/pfhealth.git
cd pfhealth
bash scripts/setup.sh raspberrypi.local
```

Replace `raspberrypi.local` with a hostname that resolves to your Pi from every
client, or a stable LAN IPv4 address. Without an argument, setup uses the Pi's
short hostname plus `.local`. Keep this address and port stable: changing the
origin gives browsers a separate set of local data.

Setup installs Caddy and build prerequisites through `apt-get`. It uses an
existing compatible Node/npm installation, or downloads an official Node.js 22
archive, checks its SHA-256 checksum, and installs it privately under
`~/.local/share/pfhealth/node`. It runs `npm ci --include=dev` and the production
build as your normal user. Node is needed for builds, not for serving the app.

The app is served at **`https://raspberrypi.local:8443/`** by the dedicated
`pfhealth` systemd **user** service. Setup enables lingering for your user, so
the service starts at boot and survives logout. No router port forwarding is
needed. If a firewall is enabled, allow TCP 8443 from your trusted LAN. An
existing Caddy installation is left running; a newly installed default Caddy
system service is disabled, since pfHealth runs its own instance on port 8443.

**Trust the certificate before installing the PWA.** Copy the public local CA
certificate from the Pi, for example from another computer:

```sh
scp pi@raspberrypi.local:.local/share/pfhealth/root.crt .
```

Replace `pi` with your Pi username. Install/trust this certificate in each
client's OS/browser certificate store, then open the HTTPS URL. On iOS, also
enable full trust for the installed root certificate. Simply bypassing a
certificate warning is not sufficient for reliable service-worker installation.
Only copy `root.crt`; never distribute the CA's private key.

App releases, Caddy configuration and certificate state live under
`~/.local/share/pfhealth`; the service unit lives under
`~/.config/systemd/user/pfhealth.service`. The CA survives updates. Releases are
retained under the `releases` directory for recovery; monitor disk usage and
only remove old releases that are not the target of the `current` symlink.
Character data and settings remain on client devices, not on the Pi.

### Updating after a manual pull

From the clone, as the same Pi user:

```sh
git pull --ff-only
bash scripts/update.sh
```

The update script does **not** pull changes itself. It stops `pfhealth`,
installs the locked build dependencies, builds, publishes a new release, updates
the service unit, and restarts the server. It verifies HTTPS locally using the
Pi's CA. A failed build or startup check returns a nonzero exit status and
attempts to restore the previous release and service unit. There is downtime
while building; already-installed offline copies can still be used.

```sh
systemctl --user status pfhealth --no-pager
journalctl --user -u pfhealth --no-pager -n 50
```

To check the scripts without installing packages or touching real services:

```sh
bash tests/deployment.sh
```

These are isolated, mocked deployment tests, not a Raspberry Pi hardware test.
On Git Bash for Windows, use `MSYS=winsymlinks:sys bash tests/deployment.sh`
to enable emulated Unix symlinks.

### Manual static hosting

Alternatively, build on your development computer and copy the **contents** of
`dist` to a static web server, for example `/var/www/pfhealth` on the Pi.
Serve from the origin root, not a subdirectory.

One option is Caddy with a hostname that resolves to the Pi:

```caddyfile
pfhealth.home.arpa {
    tls internal
    root * /var/www/pfhealth
    try_files {path} /index.html
    file_server

    @shell path / /settings /settings/ /index.html /sw.js /registerSW.js /manifest.webmanifest
    header @shell Cache-Control "no-cache"
}
```

Configure local DNS (or the device's hosts file) for your chosen hostname and
install/trust Caddy's local CA certificate on **each client device**. Alternatively,
use a domain and certificate trusted by those devices. The manual example uses
the standard HTTPS port 443; the setup script above uses port 8443 instead.

Your static server must fall back to `index.html` for `/settings` (as the
`try_files` example does), so first-time direct visits work before a service
worker is installed.

**Plain HTTP over a LAN IP or `.local` hostname is not enough:** service workers
require a secure context. The localhost HTTP exception applies only when the
browser runs on the same machine as the server. For local production testing,
run `npm run build` followed by `npm run preview` and visit localhost.

### Sharing a development preview on the LAN

The normal preview is local-only. LAN test mode uses **HTTPS**, so other devices
can install the production PWA and test cold offline launches.

Install [mkcert](https://github.com/FiloSottile/mkcert#installation) once on the
host computer. On Windows:

```powershell
winget install --id FiloSottile.mkcert --exact
```

Restart your terminal after installation. Stop any preview already using port
4173, then run:

```sh
npm run test:lan
```

Other devices can then visit `https://<this-computer-LAN-IP>:4173/`, provided the
host firewall allows TCP 4173. Do not expose the preview to the public internet.
This command builds the production app, creates a dedicated local CA, issues a
certificate for localhost and the host's current IPv4 addresses, and binds the
preview to all IPv4 interfaces. It does not silently change OS trust settings.
The CA is reused across restarts; if the host's IP changes, restart LAN mode to
issue an updated server certificate.

Certificates and private keys stay outside the repository in
`~/.pfhealth/lan-https/`. Only the **public** CA certificate is exported to
`dist/pfhealth-root-ca.crt` and made downloadable. Never share `server-key.pem` or
`ca/rootCA-key.pem`, copy them into `public`, or commit them.

#### Trusting HTTPS on iPad

1. Transfer `dist/pfhealth-root-ca.crt` to the iPad, or open
   `https://<this-computer-LAN-IP>:4173/pfhealth-root-ca.crt` in Safari. A one-time
   certificate warning is expected before trusting the CA; only proceed on your
   trusted LAN to download the certificate. The online Settings page also has a
   **Download LAN certificate** link when the certificate is available.
2. In Settings, open **Profile Downloaded** (or **General > VPN & Device
   Management**), inspect the certificate, compare its SHA-256 fingerprint with
   the terminal output, and install it.
3. Under **General > About > Certificate Trust Settings**, enable full trust for
   this mkcert CA. Merely bypassing Safari's warning is **not** enough for service
   workers.
4. Open the HTTPS app address in Safari. There must be no certificate warning.
   Add a new Home Screen icon from this HTTPS address, open it online, and allow
   caching to finish. Then close it, enable airplane mode, and reopen it to test
   a cold offline launch.

HTTP and HTTPS are different storage origins: existing HTTP characters/settings
do not automatically migrate. `localhost`, `127.0.0.1`, and the LAN address also
have separate storage, even on the same computer. Use a consistent HTTPS address
for the installed app.

To also trust the preview in browsers on the Windows host, run the following in
a separate PowerShell terminal and approve the Windows certificate prompt:

```powershell
$env:CAROOT = Join-Path $HOME '.pfhealth\lan-https\ca'
mkcert -install
```

On macOS/Linux, use `CAROOT="$HOME/.pfhealth/lan-https/ca" mkcert -install`.
After testing, remove this CA from each device's trust settings. On the host, use
the same `CAROOT` with `mkcert -uninstall`.

To keep testing plain HTTP without mkcert, use `npm run test:lan:http`. That mode
supports character creation and local state but **cannot install the offline PWA
on other devices**.

On Windows, if the firewall blocks other devices, run the following once in an
**Administrator PowerShell** on a trusted LAN. This allows only Node on TCP 4173
from the local subnet, including when Windows labels the Wi-Fi network Public;
it does not change the network profile or allow internet clients:

```powershell
New-NetFirewallRule -DisplayName "pfHealth LAN test" -Direction Inbound -Action Allow -Protocol TCP -LocalPort 4173 -RemoteAddress LocalSubnet -Program (Get-Command node).Source -Profile Any
```

Remove this exception when no longer needed:

```powershell
Remove-NetFirewallRule -DisplayName "pfHealth LAN test"
```

## Device-local data

The small character roster is stored as validated JSON in `localStorage` under
`pfhealth.characters.v1`; preferences use `pfhealth.settings.v1`. Both are
separate from the service worker's Cache Storage (which
holds replaceable app files). Failed saves display an error and do not apply the
change. Invalid existing data is not overwritten. Saved roster and settings
changes synchronize live between tabs using browser storage events, including
additions, deletions and resets. An editor closes if its character is deleted in
another tab. Incoming valid settings replace the settings form, including any
incomplete draft, and the save indicator reports the synchronization.

Each character change reads the latest saved roster first and name/max-HP edits
only replace the edited field. BM flags also save and synchronize. Pending HP
adjustments and dialog drafts remain per-tab. Truly simultaneous writes can still overwrite one another;
this is not a transactional collaboration system. There is no cross-device or
server-side state synchronization, including in LAN test mode.

Browser storage is device-, browser/profile-, and origin-specific. Keep the
hosting scheme, hostname, and port stable. Clearing site data, private browsing,
uninstall behavior, or storage pressure can remove offline files and local data;
installation is not a permanent-storage guarantee. These are game-character hit
points, not medical records. Before storing important or sensitive records,
implement persistent-storage requests where supported and an explicit
export/backup/restore flow. This starter does not yet provide those features,
application-level encryption, or an authentication layer.
