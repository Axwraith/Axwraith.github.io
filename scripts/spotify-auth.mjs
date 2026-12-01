// One-time helper: gets the refresh token the GitHub Action needs. Run it on your own machine:
//   SPOTIFY_CLIENT_ID=... SPOTIFY_CLIENT_SECRET=... node scripts/spotify-auth.mjs
// It opens nothing by itself: copy the printed URL into your browser, approve, and the
// token is printed here. Never commit the token; store it as a GitHub secret.
import http from "node:http";
import { randomBytes } from "node:crypto";

const id = process.env.SPOTIFY_CLIENT_ID, secret = process.env.SPOTIFY_CLIENT_SECRET;
if (!id || !secret) { console.error("Set SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET first."); process.exit(1); }

const PORT = 8888;
const REDIRECT = `http://127.0.0.1:${PORT}/callback`; // must be added in the Spotify dashboard exactly like this
const state = randomBytes(8).toString("hex");
const scope = "user-read-currently-playing user-read-recently-played";

const authUrl = "https://accounts.spotify.com/authorize?" + new URLSearchParams({
    response_type: "code", client_id: id, scope, redirect_uri: REDIRECT, state,
});

const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
    if (url.pathname !== "/callback") { res.writeHead(404).end(); return; }
    if (url.searchParams.get("state") !== state || !url.searchParams.get("code")) {
        res.writeHead(400).end("Invalid state or missing code."); return;
    }
    try {
        const r = await fetch("https://accounts.spotify.com/api/token", {
            method: "POST",
            headers: { Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`, "Content-Type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({ grant_type: "authorization_code", code: url.searchParams.get("code"), redirect_uri: REDIRECT }),
        });
        const j = await r.json();
        if (!r.ok || !j.refresh_token) throw new Error(JSON.stringify(j));
        res.writeHead(200, { "Content-Type": "text/plain" }).end("Done. Go back to the terminal and copy the refresh token.");
        console.log("\nSPOTIFY_REFRESH_TOKEN =", j.refresh_token, "\n");
    } catch (e) {
        res.writeHead(500).end("Token exchange failed, see the terminal.");
        console.error("Token exchange failed:", e.message);
    }
    server.close();
});
server.listen(PORT, "127.0.0.1", () => {
    console.log("1) In the Spotify dashboard add this Redirect URI exactly:\n  ", REDIRECT);
    console.log("2) Open this URL in your browser and approve:\n  ", authUrl, "\n");
});
