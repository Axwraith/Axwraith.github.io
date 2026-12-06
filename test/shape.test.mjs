import { test } from "node:test";
import assert from "node:assert/strict";
import { shape, shapeListenBrainz, renderSvg } from "../scripts/shape.mjs";

const track = {
    type: "track", name: "Song <One>", duration_ms: 200000,
    artists: [{ name: "A" }, { name: "B" }], album: { name: "Album" },
    external_urls: { spotify: "https://open.spotify.com/track/abc" },
};

test("playing track, live: adds playback position", () => {
    const r = shape({ is_playing: true, progress_ms: 50000, item: track }, null, { live: true, now: 1000 });
    assert.deepEqual(r, {
        playing: true, track: "Song <One>", artist: "A, B", album: "Album",
        url: "https://open.spotify.com/track/abc", progressMs: 50000, durationMs: 200000, fetchedAt: 1000,
    });
});

test("playing track, not live (GitHub Action): no position, so the file stays stable", () => {
    const r = shape({ is_playing: true, progress_ms: 50000, item: track }, null);
    assert.equal(r.playing, true);
    assert.equal("progressMs" in r, false);
});

test("paused: falls back to recently played with minute precision", () => {
    const r = shape({ is_playing: false, progress_ms: 10, item: track },
        { items: [{ track, played_at: "2026-12-06T10:15:42.123Z" }] }, { live: true });
    assert.equal(r.playing, false);
    assert.equal(r.playedAt, "2026-12-06T10:15:00.000Z");
    assert.equal("progressMs" in r, false);
});

test("nothing playing (204) and no history", () => {
    assert.deepEqual(shape(null, { items: [] }, { live: true }), { playing: false });
});

test("podcast episode", () => {
    const ep = { type: "episode", name: "Ep 1", duration_ms: 1000, show: { name: "Show", publisher: "Pub" }, external_urls: { spotify: "https://open.spotify.com/episode/x" } };
    const r = shape({ is_playing: true, progress_ms: 2000, item: ep }, null, { live: true, now: 1 });
    assert.equal(r.artist, "Show");
    assert.equal(r.progressMs, 1000); // clamped to duration
});

test("rejects non-Spotify urls", () => {
    const r = shape({ is_playing: true, item: { ...track, external_urls: { spotify: "https://evil.example/x" } } }, null);
    assert.equal(r.url, "");
});

test("ListenBrainz fallback still works", () => {
    const r = shapeListenBrainz({ payload: { listens: [{ track_metadata: { track_name: "T", artist_name: "Ar" } }] } }, null);
    assert.equal(r.playing, true);
    assert.equal(r.track, "T");
});

test("SVG: progress bar while playing, escaped text", () => {
    const svg = renderSvg({ playing: true, track: "Song <One>", artist: "A&B", progressMs: 50000, durationMs: 200000 });
    assert.match(svg, /class="pf"/);
    assert.match(svg, /--s:0\.2500;animation-duration:150\.0s/);
    assert.match(svg, /Song &lt;One&gt;/);
    assert.doesNotMatch(svg, /<One>/);
});

test("SVG: no progress bar when paused or without duration", () => {
    assert.doesNotMatch(renderSvg({ playing: false, track: "x", progressMs: 1, durationMs: 2 }), /class="pf"/);
    assert.doesNotMatch(renderSvg({ playing: true, track: "x" }), /class="pf"/);
});
