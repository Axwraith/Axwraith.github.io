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

// Last.fm "user.getrecenttracks" -> the same small public shape. Pure, so it can be tested.
export function shapeLastfm(data) {
    let t = data?.recenttracks?.track;
    if (Array.isArray(t)) t = t[0];
    if (!t || typeof t !== "object") return { playing: false };
    const url = typeof t.url === "string" && t.url.startsWith("https://www.last.fm/") ? t.url : "";
    const out = {
        playing: t["@attr"]?.nowplaying === "true",
        track: clean(t.name),
        artist: clean(t.artist?.["#text"] ?? t.artist?.name),
        album: clean(t.album?.["#text"]),
        url,
    };
    if (!out.track) return { playing: false };
    if (!out.playing) {
        const uts = Number(t.date?.uts);
        if (Number.isFinite(uts) && uts > 0) {
            const at = new Date(uts * 1000);
            at.setSeconds(0, 0);
            out.playedAt = at.toISOString();
        }
    }
    return out;
}

// ListenBrainz (free, open, public data needs no API key) -> the same small public shape.
// `now` is the /playing-now response, `recent` the /listens?count=1 response. Pure, so it can be tested.
export function shapeListenBrainz(now, recent) {
    const asTrack = (l) => {
        const m = l?.track_metadata;
        const track = clean(m?.track_name);
        if (!track) return null;
        const sp = m?.additional_info?.spotify_id;
        return {
            track,
            artist: clean(m.artist_name),
            album: clean(m.release_name),
            url: typeof sp === "string" && sp.startsWith("https://open.spotify.com/") ? sp : "",
        };
    };
    const cur = asTrack(now?.payload?.listens?.[0]);
    if (cur) return { playing: true, ...cur };
    const last = recent?.payload?.listens?.[0];
    const t = asTrack(last);
    if (!t) return { playing: false };
    const out = { playing: false, ...t };
    const uts = Number(last.listened_at);
    if (Number.isFinite(uts) && uts > 0) {
        const at = new Date(uts * 1000);
        at.setSeconds(0, 0);
        out.playedAt = at.toISOString();
    }
    return out;
}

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
