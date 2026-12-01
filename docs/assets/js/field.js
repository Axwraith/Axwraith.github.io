// Full-bleed ASCII background behind the hero. A slow wave of characters drifts across
// the page and reacts to the pointer wherever it is:
//   - a glow of denser characters follows the cursor,
//   - rings ripple outward from it,
//   - moving leaves a short comet trail (@ # % * + = - .),
//   - a click/tap sends out a shock ring.
// Decorative only (aria-hidden). With reduced motion it draws one still frame.
const RAMP = " .:-=+*#%";
const COMET = "@#%*+=-.";
const FRAME_MS = 1000 / 30;

function rgb(hex) {
    const h = hex.trim().replace("#", "");
    const n = parseInt(h.length === 3 ? h.replace(/./g, "$&$&") : h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function initField(host) {
    if (!host) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

    const canvas = document.createElement("canvas");
    canvas.className = "field";
    canvas.setAttribute("aria-hidden", "true");
    host.prepend(canvas);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const coarse = matchMedia("(pointer: coarse)").matches;
    const cw = coarse ? 12 : 10, ch = coarse ? 20 : 18;
    let w = 0, h = 0, cols = 0, rows = 0;
    let accent = [127, 179, 204], styles = [], cometStyles = [];
    let mx = -1e4, my = -1e4, lx = -1e4, ly = -1e4;
    let trail = [], lastMove = 0, pulse = null;
    let t = 0, last = 0, raf = 0, onScreen = true;

    function palette() {
        const v = getComputedStyle(document.documentElement).getPropertyValue("--accent");
        if (v) accent = rgb(v);
        const c = (a) => `rgba(${accent[0]},${accent[1]},${accent[2]},${a})`;
        styles = Array.from({ length: RAMP.length }, (_, i) => c((0.06 + i * 0.07).toFixed(2)));
        cometStyles = Array.from({ length: COMET.length }, (_, i) => c(Math.max(0.2, 1 - i * 0.11).toFixed(2)));
    }

    function resize() {
        const r = canvas.getBoundingClientRect();
        const dpr = Math.min(2, devicePixelRatio || 1);
        w = r.width; h = r.height;
        canvas.width = Math.ceil(w * dpr);
        canvas.height = Math.ceil(h * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.font = `${ch - 5}px ui-monospace, Menlo, Consolas, monospace`;
        ctx.textBaseline = "top";
        cols = Math.ceil(w / cw); rows = Math.ceil(h / ch);
        palette();
        if (still) draw(0);
    }

    function draw(now) {
        ctx.clearRect(0, 0, w, h);
        const R = 190;
        const pr = pulse ? (now - pulse.t0) * 0.45 : -1; // shock ring radius in px
        if (pulse && pr > 520) pulse = null;
        for (let r = 0; r < rows; r++) {
            const y = r * ch;
            for (let c = 0; c < cols; c++) {
                const x = c * cw;
                let v = (0.5 + 0.5 * Math.sin(c * 0.13 + t) * Math.cos(r * 0.27 - t * 0.7)) * 0.34;
                const dx = x - mx, dy = y - my;
                const d = Math.sqrt(dx * dx + dy * dy);
                if (d < R) {
                    const f = 1 - d / R;
                    v += f * f * 0.75;                              // glow
                    v += Math.sin(d * 0.085 - t * 7) * f * 0.22;    // outgoing rings
                }
                if (pulse) {
                    const ddx = x - pulse.x, ddy = y - pulse.y;
                    const dr = Math.abs(Math.sqrt(ddx * ddx + ddy * ddy) - pr);
                    if (dr < 34) v += (1 - dr / 34) * 0.85 * (1 - pr / 520); // click shock
                }
                const i = Math.min(RAMP.length - 1, Math.floor(v * RAMP.length));
                if (i <= 0) continue;
                ctx.fillStyle = styles[i];
                ctx.fillText(RAMP[i], x, y);
            }
        }
        // comet trail: each point snaps to a grid cell and dims with age
        for (let k = 0; k < trail.length; k++) {
            const p = trail[k];
            const age = Math.min(COMET.length - 1, Math.floor((trail.length - 1 - k) * 0.5));
            ctx.fillStyle = cometStyles[age];
            ctx.fillText(COMET[age], Math.round(p.x / cw) * cw, Math.round(p.y / ch) * ch);
        }
    }

    function tick(now) {
        raf = requestAnimationFrame(tick);
        if (!onScreen || now - last < FRAME_MS) return;
        last = now;
        t += 0.035;
        if (trail.length && now - lastMove > 90) trail.shift(); // trail drains when the cursor rests
        draw(now);
    }

    // Track the pointer anywhere on the page, in canvas coordinates.
    window.addEventListener("pointermove", (e) => {
        const r = canvas.getBoundingClientRect();
        mx = e.clientX - r.left; my = e.clientY - r.top;
        if (Math.hypot(mx - lx, my - ly) > 14) {
            lx = mx; ly = my;
            trail.push({ x: mx, y: my });
            if (trail.length > 16) trail.shift();
            lastMove = performance.now();
        }
    }, { passive: true });
    window.addEventListener("pointerdown", (e) => {
        const r = canvas.getBoundingClientRect();
        pulse = { x: e.clientX - r.left, y: e.clientY - r.top, t0: performance.now() };
        mx = pulse.x; my = pulse.y;
    }, { passive: true });
    document.addEventListener("pointerleave", () => { mx = my = -1e4; });

    new ResizeObserver(resize).observe(host);
    window.addEventListener("themechange", () => { palette(); if (still) draw(0); });
    resize();
    if (still) return;

    new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; }).observe(host);
    document.addEventListener("visibilitychange", () => {
        cancelAnimationFrame(raf);
        if (!document.hidden) raf = requestAnimationFrame(tick);
    });
    raf = requestAnimationFrame(tick);
}
