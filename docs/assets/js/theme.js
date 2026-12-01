// Accent themes. The choice is remembered, applied before first paint by a tiny inline
// script in <head>, and can be changed from the footer or the terminal (`theme amber`).
export const THEMES = ["ice", "amber", "green", "rose", "mono"];
const KEY = "axw-theme";

export function getTheme() {
    return document.documentElement.dataset.theme || "ice";
}

export function setTheme(name) {
    if (!THEMES.includes(name)) return false;
    document.documentElement.dataset.theme = name;
    try { localStorage.setItem(KEY, name); } catch { /* storage may be blocked */ }
    window.dispatchEvent(new Event("themechange"));
    return true;
}

export function initThemeButton(btn) {
    if (!btn) return;
    const label = () => { btn.textContent = `[ theme: ${getTheme()} ]`; };
    btn.addEventListener("click", () => {
        setTheme(THEMES[(THEMES.indexOf(getTheme()) + 1) % THEMES.length]);
        label();
    });
    window.addEventListener("themechange", label);
    label();
    btn.hidden = false;
}
