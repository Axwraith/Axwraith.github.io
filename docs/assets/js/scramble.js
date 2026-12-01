// Resolves the ASCII banner from random glyphs into the real art, left to right.
// The final text is already in the HTML, so this only plays when motion is allowed.
const GLYPHS = "#%&*+=-/\\|<>^~";

export function scramble(pre, duration = 1100) {
    if (!pre || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const lines = pre.textContent.split("\n");
    const width = Math.max(...lines.map((l) => l.length));
    // Each character gets a reveal threshold: mostly by column, with some noise.
    const gate = lines.map((l) => Array.from(l, (_, i) => (i / width) * 0.75 + Math.random() * 0.25));
    pre.style.minHeight = `${pre.offsetHeight}px`;
    const start = performance.now();

    const frame = (now) => {
        const p = Math.min(1, (now - start) / duration);
        pre.textContent = lines.map((l, y) =>
            Array.from(l, (ch, x) => (ch === " " || p >= 1 || p > gate[y][x])
                ? ch
                : GLYPHS[(Math.random() * GLYPHS.length) | 0]).join("")
        ).join("\n");
        if (p < 1) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    // rAF is paused in background tabs: guarantee the final art is always restored.
    setTimeout(() => { pre.textContent = lines.join("\n"); }, duration + 250);
}
