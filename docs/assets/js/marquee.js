// Fits one line of text into a fixed-width row. If the text is too long it slides back and forth
// so the whole title can be read; with reduced motion it is cut with an ellipsis instead.
const still = matchMedia("(prefers-reduced-motion: reduce)");

export function setLine(row, text) {
    let span = row.firstElementChild;
    if (!span || span.dataset.text !== text) {
        span = document.createElement("span");
        span.dataset.text = text;
        span.textContent = text;
        row.replaceChildren(span);
        row.title = text;
    }
    fitLine(row);
}

export function fitLine(row) {
    const span = row.firstElementChild;
    if (!span) return;
    // Measured on the span, so a running animation is left alone when nothing changed
    // (the box re-renders on every poll).
    const over = Math.ceil(span.offsetWidth - row.clientWidth);
    const on = over > 1 && !still.matches;
    row.classList.toggle("marquee", on);
    if (!on) return;
    row.style.setProperty("--dist", `${over}px`);
    row.style.setProperty("--dur", `${Math.max(4, over / 25 + 3)}s`); // about 25 px per second, plus pauses at both ends
}
