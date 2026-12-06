// A tiny shell. It does not hold any content of its own: it reads the experience, work,
// projects, stack and links straight from the page, so there is a single source of truth (index.html).
import { THEMES, getTheme, setTheme } from "./theme.js";
import { nowPlaying } from "./nowplaying.js";

const text = (n) => n.textContent.replace(/\s+/g, " ").trim();

export function initTerminal(root) {
    if (!root) return;
    const out = root.querySelector("#term-out");
    const form = root.querySelector("#term-form");
    const input = root.querySelector("#term-in");

    const projects = Array.from(document.querySelectorAll(".rows a")).map((a) => ({
        name: text(a.querySelector(".name")), desc: text(a.querySelector(".desc")),
        lang: text(a.querySelector(".lang")).replace(/[\[\]]/g, "").trim(), url: a.href,
    }));
    const work = Array.from(document.querySelectorAll(".jobs .job")).map((j) => ({
        name: text(j.querySelector(".name")), desc: text(j.querySelector(".desc")), url: j.querySelector("a.site").href,
    }));
    const experience = Array.from(document.querySelectorAll(".timeline > div")).map((d) => [text(d.querySelector("dt")), text(d.querySelector("dd"))]);
    const stack = Array.from(document.querySelectorAll("#stack .kv > div")).map((d) => [text(d.querySelector("dt")).replace(/\.+$/, "").trim(), Array.from(d.querySelectorAll("dd .t"), text).join(", ")]);
    const email = document.querySelector('a[href^="mailto:"]').getAttribute("href").slice(7);
    const social = { github: "https://github.com/Axwraith", linkedin: document.querySelector('a[href*="linkedin"]').href };

    const line = (s, cls) => { const d = document.createElement("div"); if (cls) d.className = cls; d.textContent = s; out.append(d); return d; };
    const linkLine = (label, href) => { const d = line("", ""); const a = document.createElement("a"); a.href = href; a.textContent = label; if (!href.startsWith("mailto:")) { a.target = "_blank"; a.rel = "noopener"; } d.append(a); };

    const cmds = {
        help: () => ["commands:", "  whoami     who am I", "  experience where I have worked", "  work       products I work on", "  projects   side projects on GitHub", "  stack      tools I use", "  contact    how to reach me", "  github     open my GitHub", "  linkedin   open my LinkedIn", "  music      what I am listening to",
            "  play       play / pause the featured track",
            "  theme      list or set accent (theme amber)", "  clear      clear the screen"].forEach((s) => line(s)),
        whoami: () => line(document.querySelector(".lead").getAttribute("aria-label") || text(document.querySelector(".lead"))),
        projects: () => projects.forEach((p) => { line(`${p.name.padEnd(22)} ${p.lang}`); linkLine(`  ${p.url.replace("https://", "")}`, p.url); }),
        ls: () => cmds.projects(),
        work: () => work.forEach((w) => { line(w.name); line(`  ${w.desc}`, "dim"); linkLine(`  ${w.url.replace("https://", "").replace(/\/$/, "")}`, w.url); }),
        experience: () => experience.forEach(([k, v]) => line(`${k.padEnd(12)} ${v}`)),
        exp: () => cmds.experience(),
        stack: () => stack.forEach(([k, v]) => line(`${k.padEnd(10)} ${v}`)),
        contact: () => { linkLine(email, `mailto:${email}`); linkLine("github.com/Axwraith", social.github); linkLine("linkedin", social.linkedin); },
        email: () => cmds.contact(),
        github: () => linkLine("github.com/Axwraith", social.github),
        linkedin: () => linkLine("linkedin", social.linkedin),
        theme: (arg) => {
            if (!arg) { line(`current: ${getTheme()}`); line(`options: ${THEMES.join(", ")}`); return; }
            line(setTheme(arg.toLowerCase()) ? `theme set to ${arg.toLowerCase()}` : `unknown theme: ${arg}. options: ${THEMES.join(", ")}`);
        },
        music: () => {
            if (!nowPlaying.available) { line("nothing to show right now.", "dim"); return; }
            line(`${nowPlaying.playing ? "listening to" : "last played"}: ${nowPlaying.track}${nowPlaying.artist ? ` - ${nowPlaying.artist}` : ""}`);
            if (nowPlaying.url) linkLine("open track", nowPlaying.url);
        },
        play: () => { const p = document.getElementById("player"); if (!p || p.hidden) line("no track is featured right now.", "dim"); else { p.dispatchEvent(new Event("axw-toggle")); line("toggled playback."); } },
        clear: () => out.replaceChildren(),
        sudo: () => line("nice try. this incident will not be reported.", "dim"),
    };

    const history = [];
    let hi = 0;

    function run(raw) {
        const cmd = raw.trim();
        line(`visitor@axwraith:~$ ${cmd}`, "echo");
        if (!cmd) { out.scrollTop = out.scrollHeight; return; }
        history.push(cmd); hi = history.length;
        const name = cmd.split(/\s+/)[0].toLowerCase();
        if (cmds[name]) cmds[name](cmd.split(/\s+/)[1]);
        else line(`command not found: ${name}. try "help"`, "dim");
        while (out.childElementCount > 60) out.firstElementChild.remove();
        out.scrollTop = out.scrollHeight; // keep the newest output in view, like a real shell
    }

    form.addEventListener("submit", (e) => { e.preventDefault(); const v = input.value; input.value = ""; run(v); });
    input.addEventListener("keydown", (e) => {
        if (e.key === "ArrowUp" && history.length) { e.preventDefault(); hi = Math.max(0, hi - 1); input.value = history[hi]; }
        else if (e.key === "ArrowDown") { e.preventDefault(); hi = Math.min(history.length, hi + 1); input.value = history[hi] || ""; }
    });
    root.hidden = false;
}
