# Verse Coach

Open index.html in Chrome on Mac. Keep the files together. No server, build step or network is needed for local practice. Allow microphone access when prompted. Use one tab at a time.

1. Choose Revelation 9 or 10, or create a chapter. Paste your own permitted text with one verse per line. Remove headings, references and footnotes.
2. Set a target between 60 and 220 words per minute. Record one verse and stop for feedback. Keep a little silence at both ends.
3. Replay, retry or keep. Retry replaces the draft. The last kept recording stays until you keep a replacement. Use the numbered buttons to revisit verses.
4. Export after keeping every verse. The mono 24 kHz 16-bit WAV includes 0.55 seconds between takes plus any silence you recorded. Source audio uses the browser's MediaRecorder codec.

## Limits and privacy

Estimated pace uses written words divided by the span of audible sound. The default target is 130 wpm with a 15% tolerance. Background noise, pauses and omissions affect this estimate. Level checks only flag possible recording problems. There is no speech recognition. The optional word check compares typed words in order and ignores case and punctuation.

Kept takes and chapter text live in IndexedDB. Drafts disappear on reload. Use a regular browser profile and export before clearing data. Data can be evicted. Storage is not encrypted by the app. Other pages on the same origin can share storage. Use the offline copy for maximum isolation. The app sends no readings or analytics. A hosted visit requests the static files from the host. Local and hosted copies do not sync.

## Development

Run `node --test tests/core.test.js`. With Playwright available to Node and Chrome installed, run `node tests/browser.cjs` for the simulated microphone test. Publish index.html, style.css, core.js and studio.js together at the root of a static site. No Scripture text or recordings belong in the repository.
