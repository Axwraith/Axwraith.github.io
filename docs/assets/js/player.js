// ASCII music player on top of the official Spotify iFrame API.
//
// - Configure it in index.html: <div id="player" data-track="spotify:track:ID" data-title=".." data-artist="..">
//   With no data-track the player stays hidden.
// - Privacy: nothing is loaded from Spotify until the visitor presses play.
// - Spotify plays a 30-second preview unless the visitor is logged in to Spotify in this browser,
//   in which case the full track plays. The page shows which one it is.
// - The visualiser is decorative (the embed does not expose audio data); it only moves while playing.
import { setLine, fitLine } from "./marquee.js";

const API = "https://open.spotify.com/embed/iframe-api/v1";
const BAR_W = 30;           // characters in the progress bar
const VIS_W = 30;           // characters in the visualiser
const LEVELS = " .:|I";     // pure-ASCII intensity ramp

const fmt = (ms) => {
    const s = Math.max(0, Math.floor(ms / 1000));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };

let apiPromise;
function loadApi() {
    apiPromise ??= new Promise((resolve, reject) => {
        window.onSpotifyIframeApiReady = (IFrameAPI) => resolve(IFrameAPI);
        const s = document.createElement("script");
        s.src = API; s.async = true;
        s.onerror = () => reject(new Error("spotify api blocked"));
        document.head.append(s);
    });
    return apiPromise;
}

export function initPlayer(root) {
    const uri = root?.dataset.track;
    if (!root || !/^spotify:(track|episode):[A-Za-z0-9]+$/.test(uri || "")) return;
    const title = root.dataset.title || "Untitled";
    const artist = root.dataset.artist || "";

    // ---- DOM ----
    const top = el("div", "p-edge", "");
    const bottom = el("div", "p-edge", "");
    const body = el("div", "p-body");
    const rowTitle = el("div", "p-row p-title");
    const rowVis = el("div", "p-row p-vis", "_".repeat(VIS_W));
    rowVis.setAttribute("aria-hidden", "true");

    const bar = el("div", "p-row p-bar");
    bar.tabIndex = 0;
    bar.setAttribute("role", "slider");
    bar.setAttribute("aria-label", "Seek");
    bar.setAttribute("aria-valuemin", "0");

    const rowCtl = el("div", "p-row p-ctl");
    const btn = el("button", "p-btn", "[ > play ]");
    btn.type = "button";
    const time = el("span", "p-time", "0:00 / --:--");
    rowCtl.append(btn, time);

    const note = el("div", "p-note", "");
    note.setAttribute("role", "status");

    body.append(rowTitle, rowVis, bar, rowCtl);
    const embed = el("div", "p-embed");
    embed.setAttribute("aria-hidden", "true");
    const embedTarget = el("div"); // the API swaps this element for the iframe, so the wrapper keeps the styling
    embed.append(embedTarget);
    root.replaceChildren(top, body, bottom, note, embed);

    const frame = () => {
        const label = "[ now playing ]";
        const w = Math.max(20, Math.round(root.getBoundingClientRect().width / 7.8)) || 36;
        top.textContent = `+--${label}${"-".repeat(Math.max(0, w - 4 - label.length))}+`;
        bottom.textContent = `+${"-".repeat(Math.max(0, w - 2))}+`;
        fitLine(rowTitle);
    };
    frame();
    new ResizeObserver(frame).observe(root);
    root.hidden = false;
    setLine(rowTitle, artist ? `${title} - ${artist}` : title); // after unhiding, so the row has a width to measure

    // ---- state ----
    let controller = null, ready = false, playing = false, duration = 0, position = 0, wantPlay = false, gaveUp = false;
    let vis = new Array(VIS_W).fill(0);

    const renderBar = () => {
        const pct = duration ? Math.min(1, position / duration) : 0;
        const done = Math.round(pct * BAR_W);
        bar.textContent = `${"=".repeat(Math.max(0, done - 1))}${done ? ">" : ""}${"-".repeat(BAR_W - done)}`;
        bar.setAttribute("aria-valuemax", String(Math.round(duration / 1000)));
        bar.setAttribute("aria-valuenow", String(Math.round(position / 1000)));
        bar.setAttribute("aria-valuetext", `${fmt(position)} of ${duration ? fmt(duration) : "unknown"}`);
        time.textContent = `${fmt(position)} / ${duration ? fmt(duration) : "--:--"}`;
    };
    const renderBtn = () => {
        btn.textContent = playing ? "[ || pause ]" : "[ > play ]";
        btn.setAttribute("aria-pressed", String(playing));
    };
    renderBar();

    // Decorative equaliser: random walk per column while playing, flat line when paused.
    setInterval(() => {
        if (document.hidden) return;
        vis = vis.map((v) => playing ? Math.max(0, Math.min(LEVELS.length - 1, v + (Math.random() < 0.5 ? -1 : 1) * (Math.random() < 0.6 ? 1 : 0))) : 0);
        rowVis.textContent = playing ? vis.map((v) => LEVELS[v]).join("") : "_".repeat(VIS_W);
    }, 110);

    async function start() {
        if (!controller) {
            note.textContent = "connecting to spotify...";
            let API_;
            try { API_ = await loadApi(); } catch {
                note.textContent = "could not reach Spotify (blocked by the browser or an extension).";
                return;
            }
            controller = await new Promise((res) => API_.createController(embedTarget, { uri, width: 300, height: 80 }, res));
            controller.addListener("ready", () => { ready = true; note.textContent = ""; if (wantPlay) controller.play(); });
            controller.addListener("playback_update", (e) => {
                const d = e.data;
                playing = !d.isPaused && !d.isBuffering;
                duration = d.duration; position = d.position;
                if (playing) { root.classList.remove("show-embed"); note.textContent = duration && duration <= 31000 ? "30s preview. Log in to Spotify in this browser for the full track." : ""; }
                renderBtn(); renderBar();
            });
            // Browsers sometimes refuse to start audio from a cross-origin frame. If nothing plays
            // shortly after the click, reveal the real embed so the visitor can press its own play.
            setTimeout(() => {
                if (!playing && wantPlay && !gaveUp) {
                    gaveUp = true;
                    root.classList.add("show-embed");
                    note.textContent = "press play in the Spotify box below.";
                }
            }, 3500);
        }
        wantPlay = true;
        if (ready) controller.play();
    }

    btn.addEventListener("click", () => {
        if (!controller) { start(); return; }
        if (playing) { wantPlay = false; controller.pause(); } else { wantPlay = true; controller.play(); }
    });

    const seekTo = (frac) => { if (controller && duration) controller.seek(Math.round((duration * frac) / 1000)); };
    bar.addEventListener("click", (e) => {
        const r = bar.getBoundingClientRect();
        seekTo(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)));
    });
    bar.addEventListener("keydown", (e) => {
        if (!duration || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
        e.preventDefault();
        const delta = (e.key === "ArrowRight" ? 5000 : -5000);
        seekTo(Math.min(1, Math.max(0, (position + delta) / duration)));
    });

    // terminal: `play` toggles the same button
    root.addEventListener("axw-toggle", () => btn.click());
}
