// A small live "status" card drawn in plain ASCII. Everything in it is real: the
// local time in Bandung, time spent on this page, and the public repo count from GitHub.
const W = 34; // inner width in characters
const row = (k, v) => `| ${k.padEnd(9)} ${v}`.padEnd(W + 1) + "|";
const rule = (title = "") => {
    const t = title ? `[ ${title} ]` : "";
    return `+--${t}${"-".repeat(W - 2 - t.length)}+`;
};

async function publicRepos() {
    try {
        const hit = JSON.parse(sessionStorage.getItem("gh:user") || "null");
        if (hit && Date.now() - hit.t < 3600e3) return hit.n;
    } catch { /* ignore */ }
    try {
        const res = await fetch("https://api.github.com/users/Axwraith", { headers: { Accept: "application/vnd.github+json" } });
        if (!res.ok) return null;
        const n = (await res.json()).public_repos;
        if (!Number.isInteger(n)) return null;
        try { sessionStorage.setItem("gh:user", JSON.stringify({ t: Date.now(), n })); } catch { /* ignore */ }
        return n;
    } catch { return null; }
}

export function initCard(pre) {
    if (!pre) return;
    const fmt = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Jakarta" });
    const t0 = Date.now();
    let repos = null;

    const render = () => {
        const s = Math.floor((Date.now() - t0) / 1000);
        const up = `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
        pre.textContent = [
            rule("status"),
            row("location", "Bandung, ID"),
            row("local", `${fmt.format(new Date())} WIB`),
            row("github", repos === null ? "..." : `${repos} public repos`),
            row("focus", "laravel, scraping"),
            row("", "rust (learning)"),
            row("on page", up),
            rule(),
        ].join("\n");
    };

    render();
    pre.hidden = false;
    setInterval(render, 1000);
    publicRepos().then((n) => { repos = n; render(); });
}
