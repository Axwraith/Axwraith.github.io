// Cloudflare Worker: draws the now-playing card for the GitHub profile README on every request,
// so it is far fresher than a static file. Reads the public ListenBrainz API (no key needed).
// Set LISTENBRAINZ_USER in wrangler.toml. Deploy with: npx wrangler deploy
import { shapeListenBrainz, renderSvg } from "../scripts/shape.mjs";

async function get(user, path) {
    // Cloudflare caches the upstream answer for a few seconds, so a busy README cannot hammer ListenBrainz.
    const res = await fetch(`https://api.listenbrainz.org/1/user/${encodeURIComponent(user)}/${path}`, {
        cf: { cacheTtl: 20, cacheEverything: true },
    });
    if (res.status === 204 || res.status === 404) return null;
    if (!res.ok) throw new Error(`listenbrainz ${res.status}`);
    return res.json();
}

export default {
    async fetch(request, env) {
        if (request.method !== "GET" && request.method !== "HEAD") return new Response("method not allowed", { status: 405 });
        const user = env.LISTENBRAINZ_USER;
        let result = { playing: false };
        let status = 200;
        if (!user) {
            status = 500;
        } else {
            try {
                const now = await get(user, "playing-now");
                const recent = now?.payload?.listens?.length ? null : await get(user, "listens?count=1");
                result = shapeListenBrainz(now, recent);
            } catch {
                status = 502; // draw the empty card instead of a broken image
            }
        }
        // The website reads the same data as JSON from /now.json (CORS limited to the site).
        if (new URL(request.url).pathname === "/now.json") {
            return new Response(JSON.stringify(result), {
                status,
                headers: {
                    "Content-Type": "application/json; charset=utf-8",
                    "Cache-Control": "public, max-age=0, s-maxage=20, must-revalidate",
                    "Access-Control-Allow-Origin": "https://axwraith.github.io",
                    "Vary": "Origin",
                },
            });
        }
        return new Response(renderSvg(result), {
            status,
            headers: {
                "Content-Type": "image/svg+xml; charset=utf-8",
                // GitHub's image proxy honours this, so the README re-fetches at most every ~30 s.
                "Cache-Control": "public, max-age=0, s-maxage=30, must-revalidate",
                "X-Content-Type-Options": "nosniff",
            },
        });
    },
};
