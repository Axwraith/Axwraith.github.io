import { initField } from "./field.js";
import { scramble } from "./scramble.js";
import { initTerminal } from "./terminal.js";
import { initRepoMeta } from "./github.js";
import { initCard } from "./card.js";
import { initThemeButton } from "./theme.js";
import { initPlayer } from "./player.js";
import { initNowPlaying } from "./nowplaying.js";

// Live Bandung clock (WIB, UTC+7) in the top bar.
const clock = document.getElementById("clock");
if (clock) {
    const fmt = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Jakarta" });
    const tick = () => { clock.textContent = fmt.format(new Date()); };
    tick();
    setInterval(tick, 1000);
}

const year = document.getElementById("year");
if (year) year.textContent = String(new Date().getFullYear());

// Motion extras: all are optional and skip themselves when reduced motion is requested.
initField(document.querySelector(".hero"));
document.querySelectorAll(".ascii").forEach((pre) => scramble(pre));
initTerminal(document.getElementById("term"));

// Type the intro line once.
const lead = document.getElementById("lead");
if (lead && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const full = lead.textContent;
    lead.setAttribute("aria-label", full);
    lead.style.minHeight = `${lead.offsetHeight}px`; // reserve space so nothing shifts
    lead.textContent = "";
    let i = 0;
    const step = () => {
        i = Math.min(full.length, i + 2);
        lead.textContent = full.slice(0, i);
        if (i < full.length) setTimeout(step, 14);
    };
    setTimeout(step, 700);
}

initRepoMeta();
initCard(document.getElementById("card"));
initThemeButton(document.getElementById("theme-btn"));
initPlayer(document.getElementById("player"));
initNowPlaying(document.getElementById("listen"));

// Highlight the nav link of the section being read.
const links = new Map(Array.from(document.querySelectorAll(".top nav a")).map((a) => [a.hash.slice(1), a]));
const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
        if (!e.isIntersecting) return;
        links.forEach((a, id) => (id === e.target.id ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current")));
    });
}, { rootMargin: "-45% 0px -50% 0px" });
links.forEach((_, id) => { const sec = document.getElementById(id); if (sec) io.observe(sec); });

// "/" jumps to the shell, like in many terminal apps.
document.addEventListener("keydown", (e) => {
    if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName)) return;
    const input = document.getElementById("term-in");
    if (!input || input.closest("[hidden]")) return;
    e.preventDefault();
    input.scrollIntoView({ block: "center" });
    input.focus();
});

// Scroll reveal: sections fade/slide in once. Only enabled when motion is allowed, and the
// "reveal" class is added from JS so content is never hidden without it.
if (!matchMedia("(prefers-reduced-motion: reduce)").matches && "IntersectionObserver" in window) {
    document.documentElement.classList.add("reveal");
    const seen = new IntersectionObserver((entries) => entries.forEach((e) => {
        if (e.isIntersecting) { e.target.classList.add("in"); seen.unobserve(e.target); }
    }), { rootMargin: "0px 0px -12% 0px" });
    document.querySelectorAll(".block").forEach((b) => seen.observe(b));
}
