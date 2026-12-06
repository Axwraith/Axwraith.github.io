// Adds live facts (last update, stars, description) to each project row from the public
// GitHub API. Nothing here is required: if the request fails the static row stays as is.
const TTL = 60 * 60 * 1000;

async function fetchRepo(repo) {
    const key = `gh:${repo}`;
    try {
        const hit = JSON.parse(sessionStorage.getItem(key) || "null");
        if (hit && Date.now() - hit.t < TTL) return hit.d;
    } catch { /* storage may be blocked */ }
    try {
        const res = await fetch(`https://api.github.com/repos/${repo}`, { headers: { Accept: "application/vnd.github+json" } });
        if (!res.ok) return null;
        const j = await res.json();
        const d = {
            description: typeof j.description === "string" ? j.description.slice(0, 140) : "",
            pushed: typeof j.pushed_at === "string" ? j.pushed_at : "",
            stars: Number.isInteger(j.stargazers_count) ? j.stargazers_count : 0,
        };
        try { sessionStorage.setItem(key, JSON.stringify({ t: Date.now(), d })); } catch { /* ignore */ }
        return d;
    } catch { return null; }
}

export function initRepoMeta() {
    document.querySelectorAll('.rows a[href^="https://github.com/"]').forEach(async (a) => {
        const repo = new URL(a.href).pathname.replace(/^\/|\/$/g, "");
        const d = await fetchRepo(repo);
        if (!d) return;
        const desc = a.querySelector(".desc");
        if (d.description && desc.textContent.trim() === "Source on GitHub.") desc.textContent = d.description;
        const bits = [];
        const when = new Date(d.pushed);
        if (!Number.isNaN(when.getTime())) bits.push(`updated ${when.toLocaleDateString("en-GB", { month: "short", year: "numeric" })}`);
        if (d.stars) bits.push(`${d.stars} star${d.stars > 1 ? "s" : ""}`);
        if (!bits.length) return;
        const m = document.createElement("span");
        m.className = "meta";
        m.textContent = ` | ${bits.join(" | ")}`;
        desc.append(m);
    });
}
