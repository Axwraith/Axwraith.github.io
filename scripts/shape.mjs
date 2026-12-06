// Pure helpers shared by the GitHub Action (scripts/nowplaying.mjs) and the Cloudflare Worker
// (worker/index.mjs): turn API responses into the small public shape, and draw the README card.
// No Node or browser APIs in here, so it runs anywhere.

export const clean = (s, n = 200) => (typeof s === "string" ? s.replace(/[\u0000-\u001f]/g, " ").slice(0, n) : "");

// Turns Spotify API items into the small public shape. Pure, so it can be tested.
// `live` (Worker only) adds playback position: progressMs, durationMs and fetchedAt (ms epoch).
// The GitHub Action leaves it off, so its committed file only changes when the track changes.
export function shape(current, recent, { live = false, now = Date.now() } = {}) {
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

    if (current?.item && current.is_playing) {
        const out = { playing: true, ...asTrack(current.item) };
        const dur = Number(current.item.duration_ms), pos = Number(current.progress_ms);
        if (live && Number.isFinite(dur) && dur > 0 && Number.isFinite(pos) && pos >= 0) {
            out.progressMs = Math.min(Math.round(pos), dur);
            out.durationMs = Math.round(dur);
            out.fetchedAt = now;
        }
        return out;
    }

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

// Small SVG card for the GitHub profile README (README cannot run JS, but it can show an image).
// Pure: same input, same output, so the file only changes when the track or state changes.
const xml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[c]));
const cut = (s, n) => (s.length > n ? s.slice(0, n - 3) + "..." : s);

export function renderSvg(r) {
    const has = Boolean(r?.track);
    const label = !has ? "nothing yet" : r.playing ? "listening" : "last played";
    const title = has ? cut(r.track, 38) : "no recent listens";
    const sub = has ? cut([r.artist, r.album].filter(Boolean).join(" - "), 46) : "";
    let when = "";
    if (has && !r.playing && r.playedAt) {
        const d = new Date(r.playedAt);
        if (!Number.isNaN(d.getTime())) {
            when = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Jakarta" }).format(d) + " WIB";
        }
    }
    const bars = Array.from({ length: 16 }, (_, i) => {
        const x = 24 + i * 11;
        const dur = (0.7 + ((i * 37) % 9) / 10).toFixed(2);
        const delay = (-((i * 53) % 10) / 10).toFixed(2);
        return `<rect class="b${r?.playing ? " on" : ""}" x="${x}" y="84" width="6" height="16" style="animation-duration:${dur}s;animation-delay:${delay}s"/>`;
    }).join("");
    // Progress bar (live data only): CSS animates it from the current position to the end of the track,
    // so the image keeps moving between fetches even though the README cannot run JS.
    let progress = "";
    const dur = Number(r?.durationMs), pos = Number(r?.progressMs);
    if (has && r.playing && Number.isFinite(dur) && dur > 0 && Number.isFinite(pos) && pos >= 0 && pos <= dur) {
        const W = 392, frac = (pos / dur).toFixed(4), left = Math.max(0.1, (dur - pos) / 1000).toFixed(1);
        progress = `<rect class="pt" x="24" y="108" width="${W}" height="3"/>`
            + `<rect class="pf" x="24" y="108" width="${W}" height="3" style="--s:${frac};animation-duration:${left}s"/>`;
    }
    const text = `${label}: ${title}${sub ? `, ${sub}` : ""}`;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="440" height="124" viewBox="0 0 440 124" role="img" aria-label="${xml(text)}">
<title>${xml(text)}</title>
<style>
.bg{fill:#0a0c0f;stroke:#3b4856}
.m{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,"DejaVu Sans Mono",monospace;font-size:13px}
.lab{fill:#7fb3cc}.t{fill:#e6edf3}.s{fill:#8b98a5}
.b{fill:#7fb3cc;transform-box:fill-box;transform-origin:bottom;transform:scaleY(.12)}
.b.on{animation-name:eq;animation-iteration-count:infinite;animation-timing-function:ease-in-out;animation-direction:alternate}
@keyframes eq{from{transform:scaleY(.15)}to{transform:scaleY(1)}}
.pt{fill:#1c232b}.pf{fill:#7fb3cc;transform-box:fill-box;transform-origin:left;transform:scaleX(var(--s));animation:pg linear forwards}
@keyframes pg{from{transform:scaleX(var(--s))}to{transform:scaleX(1)}}
@media (prefers-reduced-motion:reduce){.b.on{animation:none;transform:scaleY(.6)}.pf{animation:none}}
</style>
<rect class="bg" x="1" y="1" width="438" height="122" rx="3"/>
<text class="m lab" x="14" y="22">+-- [ ${xml(label)} ] ${"-".repeat(Math.max(2, 40 - label.length))}+</text>
<text class="m t" x="24" y="46">${xml(title)}</text>
<text class="m s" x="24" y="66">${xml(sub)}</text>
${bars}
${progress}
<text class="m s" x="${440 - 14}" y="100" text-anchor="end">${xml(when)}</text>
</svg>
`;
}
