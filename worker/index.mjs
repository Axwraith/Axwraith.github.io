// Cloudflare Worker: what the owner is listening to, for the website (/now.json) and the GitHub
// profile README (/ draws an SVG card). Deploy with: npx wrangler deploy
//
// Sources, freshest first:
//   1. Spotify Web API (needs Premium): live player state, seconds behind. Uses three Worker secrets
//      SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET, SPOTIFY_REFRESH_TOKEN (npx wrangler secret put ...).
//   2. ListenBrainz (public, no key): its Spotify import polls, so it lags by minutes. Used when the
//      Spotify secrets are missing or Spotify fails. Set LISTENBRAINZ_USER in wrangler.toml.
import { shape, shapeListenBrainz, renderSvg } from "../scripts/shape.mjs";

const SITE_ORIGIN = "https://axwraith.github.io";
const RESULT_TTL_S = 5; // a busy README or many open tabs share one upstream call per ~5 s
const LAST_GOOD_TTL_S = 600;

// ---- Spotify -------------------------------------------------------------------------------
// The access token lives about an hour. Keep it in the isolate so most requests skip the token call.
let token = { value: "", expiresAt: 0 };

async function accessToken(env) {
    if (token.value && Date.now() < token.expiresAt) return token.value;
    const res = await fetch("https://accounts.spotify.com/api/token", {
        method: "POST",
        headers: {
            Authorization: `Basic ${btoa(`${env.SPOTIFY_CLIENT_ID}:${env.SPOTIFY_CLIENT_SECRET}`)}`,
            "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: env.SPOTIFY_REFRESH_TOKEN }),
    });
    if (!res.ok) throw new Error(`spotify token ${res.status}`);
    const j = await res.json();
    token = { value: j.access_token, expiresAt: Date.now() + (Number(j.expires_in) || 3600) * 1000 - 5 * 60 * 1000 };
    return token.value;
}

async function spotifyApi(path, env, retry = true) {
    const res = await fetch(`https://api.spotify.com/v1${path}`, {
        headers: { Authorization: `Bearer ${await accessToken(env)}` },
    });
    if (res.status === 401 && retry) { token = { value: "", expiresAt: 0 }; return spotifyApi(path, env, false); }
    if (res.status === 204) return null;
    if (!res.ok) throw new Error(`spotify ${path.split("?")[0]} ${res.status}`);
    // Spotify sometimes answers 200 with an empty body (between tracks, during ads): treat it as nothing.
    const text = await res.text();
    return text.trim() ? JSON.parse(text) : null;
}

async function fromSpotify(env) {
    const current = await spotifyApi("/me/player/currently-playing?additional_types=track,episode", env);
    const recent = current?.is_playing ? null : await spotifyApi("/me/player/recently-played?limit=1", env);
    return { ...shape(current, recent, { live: true }), source: "spotify" };
}

// ---- ListenBrainz (fallback) ---------------------------------------------------------------
async function lbGet(user, path) {
    const res = await fetch(`https://api.listenbrainz.org/1/user/${encodeURIComponent(user)}/${path}`, {
        cf: { cacheTtl: 20, cacheEverything: true },
    });
    if (res.status === 204 || res.status === 404) return null;
    if (!res.ok) throw new Error(`listenbrainz ${res.status}`);
    return res.json();
}

async function fromListenBrainz(user) {
    const now = await lbGet(user, "playing-now");
    const recent = now?.payload?.listens?.length ? null : await lbGet(user, "listens?count=1");
    return { ...shapeListenBrainz(now, recent), source: "listenbrainz" };
}

// ---- Result, shared by both endpoints and cached briefly at the edge -----------------------
async function current(env, ctx) {
    const cache = caches.default;
    const key = new Request("https://nowplaying.internal/result");
    const hit = await cache.match(key);
    if (hit) return { result: await hit.json(), status: 200 };

    let result = { playing: false }, status = 200;
    const hasSpotify = env.SPOTIFY_CLIENT_ID && env.SPOTIFY_CLIENT_SECRET && env.SPOTIFY_REFRESH_TOKEN;
    // The last good Spotify answer, kept longer: a short Spotify hiccup reuses it (position moved
    // forward by advance()) instead of dropping to ListenBrainz, which lags by minutes.
    const goodKey = new Request("https://nowplaying.internal/last-spotify");
    try {
        if (!hasSpotify) throw new Error("no spotify secrets");
        result = await fromSpotify(env);
        ctx.waitUntil(cache.put(goodKey, new Response(JSON.stringify(result), {
            headers: { "Content-Type": "application/json", "Cache-Control": `max-age=${LAST_GOOD_TTL_S}` },
        })));
    } catch (e) {
        if (hasSpotify) console.log("spotify failed:", e.message);
        const good = hasSpotify ? await cache.match(goodKey) : null;
        if (good) return { result: await good.json(), status: 200 };
        try {
            if (!env.LISTENBRAINZ_USER) throw new Error("no LISTENBRAINZ_USER");
            result = await fromListenBrainz(env.LISTENBRAINZ_USER);
        } catch (e2) {
            console.log("listenbrainz failed:", e2.message);
            status = 502; // still answer with the empty card rather than a broken image
        }
    }
    if (status === 200) {
        ctx.waitUntil(cache.put(key, new Response(JSON.stringify(result), {
            headers: { "Content-Type": "application/json", "Cache-Control": `max-age=${RESULT_TTL_S}` },
        })));
    }
    return { result, status };
}

// When the result came from the cache, move the playback position forward by the time since it was fetched.
function advance(r) {
    if (!r.playing || !Number.isFinite(r.fetchedAt) || !Number.isFinite(r.progressMs)) return r;
    const now = Date.now();
    return { ...r, progressMs: Math.min(r.durationMs, r.progressMs + Math.max(0, now - r.fetchedAt)), fetchedAt: now };
}

function corsOrigin(request, env) {
    const origin = request.headers.get("Origin") || "";
    if (origin === SITE_ORIGIN) return origin;
    // Local testing only: wrangler dev / staging set ALLOW_LOCAL_ORIGIN, production does not.
    if (env.ALLOW_LOCAL_ORIGIN && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return origin;
    return SITE_ORIGIN;
}

async function etagOf(text) {
    const buf = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(text));
    return `"${[...new Uint8Array(buf)].slice(0, 10).map((b) => b.toString(16).padStart(2, "0")).join("")}"`;
}

export default {
    async fetch(request, env, ctx) {
        if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": corsOrigin(request, env), "Access-Control-Allow-Methods": "GET", "Vary": "Origin" } });
        if (request.method !== "GET" && request.method !== "HEAD") return new Response("method not allowed", { status: 405 });
        const path = new URL(request.url).pathname;
        if (path !== "/" && path !== "/now.json" && path !== "/now.svg") return new Response("not found", { status: 404 });

        const { result: raw, status } = await current(env, ctx);
        const result = advance(raw);

        if (path === "/now.json") {
            return new Response(JSON.stringify(result), {
                status,
                headers: {
                    "Content-Type": "application/json; charset=utf-8",
                    "Cache-Control": "no-store",
                    "Access-Control-Allow-Origin": corsOrigin(request, env),
                    "Vary": "Origin",
                },
            });
        }

        // GitHub proxies README images through camo. no-cache + ETag makes it revalidate on every
        // profile view, so each visit shows the current track (the README cannot update itself).
        const svg = renderSvg(result);
        const etag = await etagOf(svg);
        const headers = {
            "Content-Type": "image/svg+xml; charset=utf-8",
            "Cache-Control": "no-cache, max-age=0, must-revalidate",
            "ETag": etag,
            "X-Content-Type-Options": "nosniff",
        };
        if (request.headers.get("If-None-Match") === etag) return new Response(null, { status: 304, headers });
        return new Response(svg, { status, headers });
    },
};
