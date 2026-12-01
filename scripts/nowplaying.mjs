// Reads what the owner is listening to and writes docs/data/nowplaying.json.
// Two sources: Last.fm (free, works with Spotify scrobbling, no Premium needed) when LASTFM_API_KEY
// is set, otherwise the Spotify Web API (which Spotify only allows for Premium accounts).
// Runs inside GitHub Actions (see .github/workflows/nowplaying.yml). Secrets never reach the browser.
//
// Output shape (kept stable so the file only changes, and only gets committed, when the track or
// the playing state changes):
//   { "playing": true|false, "track": "...", "artist": "...", "album": "...",
//     "url": "https://open.spotify.com/...", "playedAt": "2026-12-01T20:15:00Z" (when not playing) }
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

import { clean, shape, shapeLastfm, shapeListenBrainz, renderSvg } from "./shape.mjs";
export { shape, shapeLastfm, shapeListenBrainz, renderSvg };

const OUT = resolve(dirname(fileURLToPath(import.meta.url)), "../docs/data/nowplaying.json");

async function listenbrainz(user) {
    const get = async (path) => {
        const res = await fetch(`https://api.listenbrainz.org/1/user/${encodeURIComponent(user)}/${path}`);
        if (res.status === 204 || res.status === 404) return null;
        if (!res.ok) throw new Error(`listenbrainz ${path} failed: ${res.status} ${(await res.text().catch(() => "")).slice(0, 200)}`);
        return res.json();
    };
    const now = await get("playing-now");
    const recent = now?.payload?.listens?.length ? null : await get("listens?count=1");
    return shapeListenBrainz(now, recent);
}

async function lastfm({ key, user }) {
    const q = new URLSearchParams({ method: "user.getrecenttracks", user, api_key: key, format: "json", limit: "1" });
    const res = await fetch(`https://ws.audioscrobbler.com/2.0/?${q}`);
    if (!res.ok) throw new Error(`last.fm request failed: ${res.status} ${(await res.text().catch(() => "")).slice(0, 200)}`);
    const j = await res.json();
    if (j.error) throw new Error(`last.fm error ${j.error}: ${clean(j.message, 120)}`);
    return j;
}

async function accessToken({ id, secret, refresh }) {
    const res = await fetch("https://accounts.spotify.com/api/token", {
        method: "POST",
        headers: {
            Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`,
            "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: refresh }),
    });
    if (!res.ok) throw new Error(`token request failed: ${res.status}`);
    const j = await res.json();
    // Scopes are not secret. Logging them shows whether the token was created with the right permissions.
    console.log("token scopes:", j.scope || "(none reported)");
    return j.access_token;
}

async function api(path, token) {
    const res = await fetch(`https://api.spotify.com/v1${path}`, { headers: { Authorization: `Bearer ${token}` } });
    if (res.status === 204) return null;
    if (!res.ok) {
        // Spotify explains 401/403 in the body ("Insufficient client scope", "User not registered
        // in the Developer Dashboard", ...). It never contains our secrets, so it is safe to log.
        // Spotify answers some 403s with plain text rather than JSON, so read the raw body.
        const raw = (await res.text().catch(() => "")).replace(/\s+/g, " ").slice(0, 300);
        throw new Error(`${path.split("?")[0]} failed: ${res.status} ${raw}`.trim());
    }
    return res.json();
}

async function main() {
    const env = process.env;
    let result;
    if (env.LISTENBRAINZ_USER) {
        // Public username, not a secret.
        result = await listenbrainz(env.LISTENBRAINZ_USER);
    } else if (env.LASTFM_API_KEY) {
        // The username is public, so it is not a secret; it defaults to the owner's account.
        result = shapeLastfm(await lastfm({ key: env.LASTFM_API_KEY, user: env.LASTFM_USER || "Axwraith" }));
    } else {
        const { SPOTIFY_CLIENT_ID: id, SPOTIFY_CLIENT_SECRET: secret, SPOTIFY_REFRESH_TOKEN: refresh } = env;
        if (!id || !secret || !refresh) {
            console.log("No Last.fm or Spotify credentials are set; leaving nowplaying.json as it is.");
            return;
        }
        const token = await accessToken({ id, secret, refresh });
        const current = await api("/me/player/currently-playing?additional_types=track,episode", token);
        const recent = current?.is_playing ? null : await api("/me/player/recently-played?limit=1", token);
        result = shape(current, recent);
    }
    const next = JSON.stringify(result, null, 2) + "\n";

    await mkdir(dirname(OUT), { recursive: true });
    const write = async (file, content) => {
        let prev = "";
        try { prev = await readFile(file, "utf8"); } catch { /* first run */ }
        if (prev === content) return false;
        await writeFile(file, content);
        return true;
    };
    const a = await write(OUT, next);
    const b = await write(OUT.replace(/\.json$/, ".svg"), renderSvg(result));
    console.log(a || b ? `updated: ${next.replace(/\s+/g, " ")}` : "unchanged");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    main().catch((e) => { console.error(e.message); process.exit(1); });
}
