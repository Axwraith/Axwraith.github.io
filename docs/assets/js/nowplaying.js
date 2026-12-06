// Shows what the owner is listening to, in an ASCII box.
// Data comes live from the Cloudflare Worker, with docs/data/nowplaying.json (scheduled GitHub Action)
// as a fallback (scripts/nowplaying.mjs). No API secret ever reaches the browser.
// The box stays hidden until the file contains a track.
// Live source first (Cloudflare Worker, see worker/index.mjs), the Action's file as a fallback.
// On localhost it reads `wrangler dev` (port 8787); `?live=<url>` points it at another Worker
// (only *.workers.dev or localhost are accepted), e.g. the staging one.
import { setLine, fitLine } from "./marquee.js";

const PROD_LIVE = "https://nowplaying.axwraith.workers.dev/now.json";
const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const LIVE_URL = (() => {
    try {
        const q = new URLSearchParams(location.search).get("live");
        if (q) {
            const u = new URL(q);
            if ((u.protocol === "https:" && u.hostname.endsWith(".workers.dev")) || (u.protocol === "http:" && /^(localhost|127\.0\.0\.1)$/.test(u.hostname))) return u.href;
        }
    } catch { /* ignore a bad ?live= value */ }
    return LOCAL ? "http://127.0.0.1:8787/now.json" : PROD_LIVE;
})();
const URL_PATH = "./data/nowplaying.json";
const REFRESH_MS = 10 * 1000;
const VIS_W = 12;
const LEVELS = " .:|I";

const ok = (v, n = 200) => typeof v === "string" && v.length > 0 && v.length <= n;
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };

export const nowPlaying = { available: false, playing: false, track: "", artist: "", url: "", playedAt: "", progressMs: 0, durationMs: 0, at: 0 };

const mmss = (ms) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
// Current playback position, moved forward locally since the last fetch.
const position = () => nowPlaying.durationMs ? Math.min(nowPlaying.durationMs, nowPlaying.progressMs + (Date.now() - nowPlaying.at)) : 0;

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
        fitLine(rTrack); fitLine(rArtist);
    };
    new ResizeObserver(draw).observe(root);

    let vis = new Array(VIS_W).fill(0);
    const status = () => {
        if (nowPlaying.playing) {
            const bars = vis.map((v) => LEVELS[v]).join("");
            rState.textContent = nowPlaying.durationMs
                ? `${bars}  ${mmss(position())} / ${mmss(nowPlaying.durationMs)}`
                : `${bars}  playing now`;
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
        setLine(rTrack, nowPlaying.track);
        setLine(rArtist, nowPlaying.artist ? `by ${nowPlaying.artist}` : "");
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
            const num = (v) => typeof v === "number" && Number.isFinite(v) && v >= 0;
            const timed = d.playing && num(d.durationMs) && d.durationMs > 0 && d.durationMs < 6 * 3600e3 && num(d.progressMs) && d.progressMs <= d.durationMs;
            Object.assign(nowPlaying, {
                available: true, playing: d.playing, track: d.track,
                artist: ok(d.artist) ? d.artist : "", url,
                playedAt: ok(d.playedAt, 40) ? d.playedAt : "",
                progressMs: timed ? d.progressMs : 0, durationMs: timed ? d.durationMs : 0, at: Date.now(),
            });
        } catch {
            nowPlaying.available = false;
        }
        render();
    }

    // Poll every 10 s while the tab is visible, right away when it becomes visible again,
    // and just after the current track should end, so a track change shows up quickly.
    let timer = 0;
    const schedule = () => {
        clearTimeout(timer);
        if (document.hidden) return;
        const left = nowPlaying.playing && nowPlaying.durationMs ? nowPlaying.durationMs - position() + 1500 : Infinity;
        timer = setTimeout(tick, Math.max(1000, Math.min(REFRESH_MS, left)));
    };
    const tick = async () => { await load(); schedule(); };
    document.addEventListener("visibilitychange", () => { if (!document.hidden) tick(); else clearTimeout(timer); });
    tick();
}
