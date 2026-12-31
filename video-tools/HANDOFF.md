# Alathic video tools (handoff notes)

These tools made "The Isdal Woman" Short for the YouTube Shorts / Instagram Reels channel **Alathic**.
They were built in a Kiro Web sandbox. Scenes are procedural WebGL2, rendered in headless Chrome and encoded with WebCodecs, so ffmpeg isn't needed.

**Read `CHAT_NOTES.md` too.** It has the notes from the first chat: the user's preferences, the Isdal project, setup status and the next project.
The Isdal script, caption timings and thumbnail are in `isdal/`.

## Setup (run in every shell)

```bash
cd video-tools
export HOME=$PWD/.home XDG_CONFIG_HOME=$PWD/.home/.config XDG_CACHE_HOME=$PWD/.home/.cache
```

The scripts expect these paths from the sandbox image:
- Chrome: `/inner_container/opt/playwright/chromium-1232/chrome-linux64/chrome`
- Fonts (Noto Sans): `/inner_container/usr/share/fonts/google-noto`
- playwright-core: `$(npm root -g)/@playwright/mcp/node_modules/playwright-core`

## Scripts

- `render.cjs`: `preview`, `sheet`, `crop`, `crops`, `bench`, `audio`, `video`, `retime`, `cleansheet` and `thumb`. Usage is at the top of the file.
- `burn.cjs <tags>`: decodes the encoded segments, draws an overlay such as the watermark, and re-encodes them (about 18 s per segment).
- `vo.cjs analyze|plan|mix`: voice-over alignment, caption re-timing and the loudness mix.
- `mux.cjs <out.mp4>`: muxes H.264 and Opus into an MP4.
- `verify.cjs <mp4> t1,t2`: decode check. Set `DUMP=1` to save frames.
- `decsheet.cjs`, `cropdec.cjs`: contact sheets and crops from decoded frames.
- `web/`: the engine (`main.js`, `timeline.js`, `text.js`, `textures.js`, `audio.js`, `shaders/`).
  The Isdal scenes, captions and music live in `timeline.js`, `captions.json` and `audio.js`.
- `render.cjs retime` reads `backup/segments_v2`, which only existed in the Isdal build. It isn't in this repo.

## House style

- Video: 1080x1920 at 30 fps, H.264 + Opus, cold blue-gray grade.
- Text colours: white rgb(247,247,244) and gold rgb(232,199,108). Titles use Noto Sans Condensed Black.
- Watermark "Alathic":
  - Soft white rgb(240,241,243) at 0.85 alpha, SemiBold 42 px.
  - Small gold bar to the left of the text.
  - Right edge at x=888, baseline at y=1476, which keeps it clear of the Shorts/Reels buttons.
- Captions sit in the band y 1060-1476.
- Audio levels:
  - Voice at -15 LUFS.
  - Music ducked at least about 9.4 dB under the voice.
  - Master about -14.5 LUFS, true peak under -1.5 dBTP.
- Thumbnail:
  - 1080x1920 JPG under 2 MB.
  - Keep text inside y 240-1680 so the Instagram 3:4 grid crop keeps it.
  - No gore, and the woman's face stays hidden.

## Sandbox notes

- Background jobs (`&`) don't work, /tmp is blocked, and parallel rendering gave no speedup.
- A full procedural render of a 51 s Short took about 1 hour. Patch only the parts that changed when you can.
- Network: the user allow-listed `.elevenlabs.io`, `.fal.ai`, `.fal.run` and `.fal.media` in Kiro settings.
- API keys come from Kiro Secrets as `ELEVENLABS_API_KEY` and `FAL_KEY`. Never print them or commit them.
  The secret didn't reach the session that was already running, so a new session was needed.

## User preferences

- The user wants fast turnaround and short replies in simple English.
- The Isdal narration was made with ElevenLabs Multilingual v2. The files are `part 1.mp3` to `part 6.mp3` in this repo.

## Next step when these notes were written

1. Test the ElevenLabs key: `GET https://api.elevenlabs.io/v1/voices` with the `xi-api-key` header, then a short text-to-speech request.
2. Ask the user which voice they used for the Isdal narration.

## Project 2: Hinterkaifeck, two parts (session 2)

Everything is in `video-tools/hk/`. Voice: ElevenLabs George (`JBFqnCBsd6RMkjVDRZzb`), Multilingual v2, free plan.
- `script_p1.json` / `script_p2.json` → `node hk/tts.cjs p1` → `hk/vo/`. `node hk/plan.cjs p1` → `web/plan_p1.json` (line timing + captions).
- `node hk/sfx.cjs` → `hk/sfx/` (ElevenLabs sound effects; the music API needs a paid plan).
- Scenes: `web/shaders/hk_ext.glsl` (farm in snow) and `hk_int.glsl` (rooms, compiled per room as `hk_int#N`). Shots: `web/timeline_p1.js`, `timeline_p2.js`.
- Render in the foreground in chunks of 10-15 s (about 2-4 s per frame): `WEBDIR=web node hk/render.cjs p1 video 0 15`. Background and detached jobs are killed when a command returns.
- `node hk/audio.cjs p1` (score + sfx + voice mix) then `OUTDIR=out_p1 node hk/mux.cjs hk/final/x.mp4`.
- The finished MP4s (about 110 MB each) are over GitHub's file limit and are not committed.

### Next step (end of session 2)

The user found the code-built 3D look too crude (the walking woman especially) and chose **AI images, animated**
(zooms, depth movement, falling snow, flicker) to replace the picture of both Hinterkaifeck parts.
Keep the voice lines, captions (`web/plan_p*.json`), cut timing (shot lengths in `web/timeline_p*.js`), sound and mix as they are.
- `.pollinations.ai` is now on the sandbox allow-list. The user added a Pollinations API key in Kiro Secrets,
  but it did not reach session 2. Check the variable name in a new session.
- With a key: `https://gen.pollinations.ai/image/<prompt>?model=zimage&width=1080&height=1920` (or `/v1/images/generations`).
  Without a key, only `image.pollinations.ai` works: 576x1024 with a "pollinations.ai" logo in the corner.
- fal.ai balance is empty.

## Session 3: AI-image remake of both Hinterkaifeck parts (done)

- The Pollinations key is in Kiro Secrets under the variable name `pollinations.ai` (read it as `process.env["pollinations.ai"]`). It cannot read the account balance.
- Stills: prompts in `hk/img_prompts.json` (shared style + farm description), `node hk/img.cjs [names|all] [seed]` → `hk/web/img/<name>.jpg`
  (model zimage, 1080x1920, about 6 s each, max 5 requests at once). `node hk/imgsheet.cjs p1` makes a contact sheet in `hk/preview/`.
- Animation: `web/shaders/hk_img.glsl` + `web/img_shots.js`: zoom/pan/roll, 2.5D depth movement (depth guess: ground, tunnel or centre),
  falling snow, dust, fog, flickering warm lights, lights switching off (candle, windows one by one), moving lantern light, smoke warp.
- `timeline_p1.js` / `timeline_p2.js` now use one still per shot. Shot lengths, transitions, titles, captions, camera hits and audio are unchanged.
  The old procedural timelines are in git history (commit ae302c6).
- Render speed: about 1.2 s per frame, so about 30 min per part. Two foreground chunks per part (0-17/22 s, then to the end) fit the 30 min tool limit.
- Output: `hk/final/hinterkaifeck_part1.mp4` (49.97 s) and `hinterkaifeck_part2.mp4` (49.27 s), about 111 MB each, not committed.
  Mix: -14.83 LUFS, true peak -1.72 / -1.94 dBTP.
