# HomeBoard

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

HomeBoard is a living-room dashboard made for the Amazon Silk browser on Fire TV. Built with Next.js and React, it puts calendars, weather, family photos, and media on one screen. It also works on tablets and desktops. [View the live demo](https://homeboard-tv.codeyworks.workers.dev).

HomeBoard needs no account, database, or API keys to run. Settings and connected links are saved in the browser's local storage, separately on each device.

## Features

- **Multiple calendars:** Combine iCal and `.ics` feeds, each with its own color. Select a date to see or add events, or select another part of the calendar tile to expand it.
- **Weather:** Flip between current conditions, hourly forecasts, and Doppler radar.
- **Photo frame:** Display an iCloud Shared Album. Portrait and landscape photos are shown in full against a soft blurred background and change every 25 seconds.
- **News, Music, and TV:** Select the media tile's header to flip between live financial news, an embedded Spotify player, and embedded live TV.
- **News ticker:** Read scrolling Markets, Tech, and Local headlines.
- **Customization:** Choose from three layouts, change background colors, set your weather location, and hide the top control bar.

## Set up on Fire TV

1. Install and open **Amazon Silk** on your Fire TV.
2. Enter the HomeBoard URL printed when you deploy your copy, and open the page.
3. Open Silk's menu and **bookmark** the page so you can return to it easily.
4. Select **Settings** in the top bar to set your city or ZIP code. The default location is Fort Worth, TX.

Refresh the page in Silk after updating your deployment.

## Run locally

Use Node.js 22.19 or later (required by the Cloudflare deployment tools below) and npm.

```bash
git clone https://github.com/bryangilliland/homeboard.git
cd homeboard
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Run `npm run lint` to lint the app.

## Deploy to Cloudflare Workers

The deployment script supports macOS and Linux, and WSL on Windows. In [`cf/wrangler.jsonc`](cf/wrangler.jsonc), you can change `name` to choose your Worker name.

Create a Cloudflare API token using the **Edit Cloudflare Workers** template. Set your account ID and token as environment variables, then build and deploy from the repository root:

```bash
export CLOUDFLARE_ACCOUNT_ID="your-cloudflare-account-id"
read -rsp "Cloudflare API token: " CLOUDFLARE_API_TOKEN && echo
export CLOUDFLARE_API_TOKEN
bash cf/build.sh --deploy
```

Wrangler prints the URL of your new dashboard. To build without deploying, run `bash cf/build.sh`.

The build exports the frontend to `cf/out/` and bundles [`cf/worker.ts`](cf/worker.ts) into `cf/dist-worker/worker.js`. The Worker serves the static files through Cloudflare Workers Assets and handles the `/api/*` requests for calendars, photos, weather, and news. [`cf/next-server-shim.ts`](cf/next-server-shim.ts) and [`cf/ssrf-worker.ts`](cf/ssrf-worker.ts) adapt the API code for the Workers runtime.

## Connect calendars

1. Get a public iCal or `.ics` link from your calendar provider. In Apple Calendar, enable **Public Calendar** for an iCloud calendar and copy its link. In Google Calendar, use the calendar's **Public address in iCal format** or **Secret address in iCal format**.
2. In HomeBoard, select **Connect Calendar** at the top of the calendar tile. After adding a calendar, select that same control again to manage your feeds.
3. Optionally enter a name, paste the `https://` or `webcal://` link, and select **Add Calendar**.
4. Repeat for more calendars, or select **+ Add US Holidays**. Use **Remove** to disconnect a calendar.

## Connect an iCloud shared album

1. In Apple Photos, open or create a **Shared Album**.
2. Open the album's sharing options and turn on **Public Website**. On newer versions of Photos, enable the album's public sharing link.
3. Copy the public link and paste it into **Shared Album Link** in HomeBoard's photo tile, then select **Save album link**.

HomeBoard supports both classic `icloud.com/sharedalbum/...` links and newer `photos.icloud.com/shared/album/...` links. Temporary individual iCloud photo links are not supported. Use **Clear** to return to the default photos.

## Change Spotify

1. Select the **News** tile's header to flip to **Music**.
2. Choose **Chill** or **Country**, or select **Change Link**.
3. In Spotify, use **Share → Copy link** to copy a playlist, album, artist, track, show, or episode link. Paste it into HomeBoard and select **Save Spotify link**.

Playback depends on Spotify and your browser; the embedded player may play only previews. To change the default playlist, edit `DEFAULT_SPOTIFY_URL` in `src/lib/spotify.ts`.

## License

[MIT](LICENSE) © 2026 Bryan Gilliland
