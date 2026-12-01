// Shows what the owner is listening to, in an ASCII box.
// Data comes from docs/data/nowplaying.json, written by a scheduled GitHub Action
// (scripts/nowplaying.mjs, from Last.fm or Spotify), so no API secret ever reaches the browser.
// The box stays hidden until the file contains a track.
// Live source first (Cloudflare Worker, see worker/index.mjs), the Action's file as a fallback.
const LIVE_URL = "https://nowplaying.axwraith.workers.dev/now.json";
const URL_PATH = "./data/nowplaying.json";
const REFRESH_MS = 45 * 1000;
const VIS_W = 12;
const LEVELS = " .:|I";

const ok = (v, n = 200) => typeof v === "string" && v.length > 0 && v.length <= n;
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };

export const nowPlaying = { available: false, playing: false, track: "", artist: "", url: "", playedAt: "" };

function ago(iso) {
    const s = (Date.now() - new Date(iso).getTime()) / 1000;
    if (!Number.isFinite(s) || s < 0) return "";
    if (s < 90) return "just now";
    if (s < 3600) return `${Math.round(s / 60)} min ago`;
    if (s < 86400) return `${Math.round(s / 3600)} h ago`;
    return `${Math.round(s / 86400)} d ago`;
}

export function initNowPlaying(root) {
    if (!root) return;

    const top = el("div", "p-edge"), bottom = el("div", "p-edge");
    const body = el("div", "p-body");
    const rTrack = el("div", "p-row p-title"), rArtist = el("div", "p-row"), rState = el("div", "p-row p-vis"), rLink = el("div", "p-row");
    body.append(rTrack, rArtist, rState, rLink);
    root.replaceChildren(top, body, bottom);

    const draw = () => {
        const label = nowPlaying.playing ? "[ listening ]" : "[ last played ]";
        const w = Math.max(20, Math.round(root.getBoundingClientRect().width / 7.8)) || 36;
        top.textContent = `+--${label}${"-".repeat(Math.max(0, w - 4 - label.length))}+`;
        bottom.textContent = `+${"-".repeat(Math.max(0, w - 2))}+`;
    };
    new ResizeObserver(draw).observe(root);

    let vis = new Array(VIS_W).fill(0);
    const status = () => {
        if (nowPlaying.playing) {
            const bars = vis.map((v) => LEVELS[v]).join("");
            rState.textContent = `${bars}  playing now`;
        } else {
            const when = nowPlaying.playedAt ? ago(nowPlaying.playedAt) : "";
            rState.textContent = when ? `paused, ${when}` : "paused";
        }
    };
    setInterval(() => {
        if (document.hidden || !nowPlaying.available) return;
        vis = vis.map((v) => nowPlaying.playing ? Math.max(0, Math.min(LEVELS.length - 1, v + (Math.random() < 0.5 ? -1 : 1))) : 0);
        status();
    }, 140);

    function render() {
        root.hidden = !nowPlaying.available;
        if (!nowPlaying.available) return;
        rTrack.textContent = nowPlaying.track;
        rArtist.textContent = nowPlaying.artist ? `by ${nowPlaying.artist}` : "";
        rLink.replaceChildren();
        if (nowPlaying.url) {
            const a = el("a", "p-link", "[ open track ]");
            a.href = nowPlaying.url; a.target = "_blank"; a.rel = "noopener";
            a.append(el("span", "sr-only", " (opens in a new tab)"));
            rLink.append(a);
        }
        root.setAttribute("aria-label", `${nowPlaying.playing ? "Now playing" : "Last played"}: ${nowPlaying.track}${nowPlaying.artist ? ` by ${nowPlaying.artist}` : ""}`);
        draw(); status();
    }

    async function load() {
        try {
            let d;
            try {
                const live = await fetch(LIVE_URL, { cache: "no-store" });
                if (!live.ok) throw new Error(String(live.status));
                d = await live.json();
                if (!ok(d.track)) throw new Error("empty"); // nothing live: fall back to the file
            } catch {
                const res = await fetch(URL_PATH, { cache: "no-store" });
                if (!res.ok) throw new Error(String(res.status));
                d = await res.json();
            }
            if (!ok(d.track) || typeof d.playing !== "boolean") throw new Error("no track");
            const url = ok(d.url, 300) && /^https:\/\/(open\.spotify\.com|www\.last\.fm)\//.test(d.url) ? d.url : "";
            Object.assign(nowPlaying, {
                available: true, playing: d.playing, track: d.track,
                artist: ok(d.artist) ? d.artist : "", url,
                playedAt: ok(d.playedAt, 40) ? d.playedAt : "",
            });
        } catch {
            nowPlaying.available = false;
        }
        render();
    }

    load();
    setInterval(() => { if (!document.hidden) load(); }, REFRESH_MS);
}
