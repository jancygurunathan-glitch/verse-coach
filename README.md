# Verse Coach

Open index.html in Chrome on Mac. Keep the files together. No server, build step or network is needed for local practice. Allow microphone access when prompted. Use one tab at a time.

1. Choose Revelation 9 or 10, or create a chapter. Paste a whole chapter or a numbered passage using ⌘V. Review the numbered preview, edit the source as needed and choose Save passage. Inline numbers, superscripts, wrapped verses and common Bible Gateway notes are handled automatically. If formatting is ambiguous, try plain text detection or one verse per line and specify the first verse. A single unnumbered paragraph is treated as one reading.
   Edit text merges by verse number. Other verses stay in place. Wording of kept takes is protected. Cancel retains the working copy until the tab closes or reloads. A partial export contains just the imported verses.
2. Set a target between 60 and 220 words per minute. Record one verse and stop for feedback. Keep a little silence at both ends.
3. Replay, retry or keep. Retry replaces the draft. The last kept recording stays until you keep a replacement. Use the numbered buttons to revisit verses.
4. Export after keeping every verse. The mono 24 kHz 16-bit WAV includes 0.55 seconds between takes plus any silence you recorded. Source audio uses the browser's MediaRecorder codec.

After replay, choose “I said it correctly” for a recurring false flag. My pronunciations stores the written word and its recognized reading locally across chapters. Forget removes a match. Skips still get checked. An accepted reading may hide a real substitution.

## Limits and privacy

Estimated pace uses written words divided by the span of audible sound. The default target is 130 wpm with a 15% tolerance. Background noise, pauses and omissions affect this estimate. English recognition runs after Stop in a local Vosk worker. Wait for “English word check ready”. The hosted app loads about 59 MB of scripts including the model before compression. Browser caching varies. For fully disconnected use, keep the complete unzipped folder and open index.html directly. No separate setup, cloud API or account is required. If the worker fails, recording and manual replay remain available.

A minimum-edit alignment compares written words with the timed transcript. “Possible skip” means a word was absent. “Check pronunciation” means another word was recognized. “Unclear” indicates a matching word with model confidence below 0.78. Use the buttons to start replay just before each spot. Names, accents, noise and repetitions may lead to false flags. This is not phonetic scoring or proof of mumbling. Added words alone are ignored. Transcripts stay in memory and are recomputed for reopened takes.

Kept takes and chapter text live in IndexedDB. Drafts disappear on reload. Use a regular browser profile and export before clearing data. Data can be evicted. Storage is not encrypted by the app. Other pages on the same origin can share storage. Use the offline copy for maximum isolation. The app sends no readings or analytics. A hosted visit requests the static files from the host. Local and hosted copies do not sync.

## Development

Run `node --test tests/core.test.js`. With Playwright available to Node and Chrome installed, run `node tests/browser.cjs` for the simulated microphone test. Run `node tests/speech.cjs /path/to/sample.wav` using the sample sentence described in that file. Publish all root HTML, JS, CSS, README and license files together. No Scripture text or recordings belong in the repository.

## Bundled speech components

- [vosk-browser 0.0.8](https://github.com/ccoreilly/vosk-browser) by Ciaran O'Reilly. Modified worker accepts the bundled Blob directly and extracts it in memory, without model fetches or persistent model copies.
- [vosk-model-small-en-us-0.15](https://alphacephei.com/vosk/models/vosk-model-small-en-us-0.15.zip), Copyright 2020 Alpha Cephei Inc. Repacked without changing weights into four base64 script parts for local file support.

Both use the Apache License 2.0. See LICENSE-VOSK.txt. The local build helper in tests/repack.py expects the unpacked npm package and extracted model under work/ as documented in the helper.
