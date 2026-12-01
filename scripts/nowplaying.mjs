// Reads what the Spotify account is listening to and writes docs/data/nowplaying.json.
// Runs inside GitHub Actions (see .github/workflows/nowplaying.yml). Secrets never reach the browser.
//
// Output shape (kept stable so the file only changes, and only gets committed, when the track or
// the playing state changes):
//   { "playing": true|false, "track": "...", "artist": "...", "album": "...",
//     "url": "https://open.spotify.com/...", "playedAt": "2026-12-01T20:15:00Z" (when not playing) }
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const OUT = resolve(dirname(fileURLToPath(import.meta.url)), "../docs/data/nowplaying.json");

const clean = (s, n = 200) => (typeof s === "string" ? s.replace(/[\u0000-\u001f]/g, " ").slice(0, n) : "");

// Turns Spotify API items into the small public shape. Pure, so it can be tested.
export function shape(current, recent) {
    const asTrack = (item) => {
        if (!item) return null;
        const url = item.external_urls?.spotify;
        const artist = item.type === "episode"
            ? item.show?.name
            : (item.artists || []).map((a) => a.name).join(", ");
        return {
            track: clean(item.name),
            artist: clean(artist),
            album: clean(item.type === "episode" ? item.show?.publisher : item.album?.name),
            url: typeof url === "string" && url.startsWith("https://open.spotify.com/") ? url : "",
        };
    };

    if (current?.item && current.is_playing) return { playing: true, ...asTrack(current.item) };

    // Not playing right now: show the last thing that was played (or the paused track).
    const last = recent?.items?.[0];
    const t = asTrack(last?.track) || asTrack(current?.item);
    if (!t) return { playing: false };
    const at = last?.played_at ? new Date(last.played_at) : null;
    if (at && !Number.isNaN(at.getTime())) at.setSeconds(0, 0); // minute precision: fewer needless commits
    return { playing: false, ...t, ...(at ? { playedAt: at.toISOString() } : {}) };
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
    return (await res.json()).access_token;
}

async function api(path, token) {
    const res = await fetch(`https://api.spotify.com/v1${path}`, { headers: { Authorization: `Bearer ${token}` } });
    if (res.status === 204) return null;
    if (!res.ok) {
        // Spotify explains 401/403 in the body ("Insufficient client scope", "User not registered
        // in the Developer Dashboard", ...). It never contains our secrets, so it is safe to log.
        let why = "";
        try { why = JSON.stringify((await res.json()).error ?? ""); } catch { /* no body */ }
        throw new Error(`${path.split("?")[0]} failed: ${res.status} ${why}`.trim());
    }
    return res.json();
}

async function main() {
    const { SPOTIFY_CLIENT_ID: id, SPOTIFY_CLIENT_SECRET: secret, SPOTIFY_REFRESH_TOKEN: refresh } = process.env;
    if (!id || !secret || !refresh) {
        console.log("Spotify secrets are not set; leaving nowplaying.json as it is.");
        return;
    }
    const token = await accessToken({ id, secret, refresh });
    const current = await api("/me/player/currently-playing?additional_types=track,episode", token);
    const recent = current?.is_playing ? null : await api("/me/player/recently-played?limit=1", token);
    const next = JSON.stringify(shape(current, recent), null, 2) + "\n";

    let prev = "";
    try { prev = await readFile(OUT, "utf8"); } catch { /* first run */ }
    if (prev === next) { console.log("unchanged"); return; }
    await mkdir(dirname(OUT), { recursive: true });
    await writeFile(OUT, next);
    console.log("updated:", next.replace(/\s+/g, " "));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    main().catch((e) => { console.error(e.message); process.exit(1); });
}
