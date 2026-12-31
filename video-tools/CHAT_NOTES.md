# Chat notes: Alathic channel, session 1

These notes were written at the end of the first Kiro Web session so a new session can continue the work.
Read them together with `HANDOFF.md`, which covers the tools, setup and house style.

## User and channel

- Channel: **Alathic**, posting on YouTube Shorts and Instagram Reels. The style is dark documentary about unsolved mysteries.
- GitHub user: `bhanu789678`. The repo `voice` is public and holds the voice files and these tools.
- Preferences:
  - Fast turnaround and short replies in simple English.
  - Small changes, like a watermark, should not take long. Long waits frustrated the user.
  - Wants "awesome output, top notch animation and visuals", and is happy for the script or prompt to be changed to get there.
- Voice: ElevenLabs, model Multilingual v2. The user's plan wasn't confirmed.
  - The free plan requires attribution and doesn't allow commercial use.
  - On the free plan, ElevenLabs may also block API calls from cloud servers.

## Project 1: The Isdal Woman (finished and uploaded)

A 51 s Short about the unidentified woman found dead in Isdalen valley near Bergen, Norway, in 1970.

### How the chat went

1. The user shared an AI video prompt for the story. I approved it with notes, then wrote an improved story and script.
2. The user asked me to make the video.
   - AI video tools couldn't be reached from the sandbox, and ffmpeg and pip weren't available.
   - So I built a procedural 3D engine (WebGL2 in headless Chrome, encoded with WebCodecs) and rendered a 50 s Short.
3. The user said the opening titles blended into the background. I added dark scrims, outlines and a top gradient behind the titles.
4. The user asked what to paste into ElevenLabs. I gave Multilingual v2 settings and six paste blocks, one per scene, each with a maximum duration.
5. The user asked for an "Alathic" watermark at the bottom right.
   - A full re-render took about 1 hour, and the user complained about the wait.
   - I wrote `burn.cjs`, which draws the watermark onto the encoded segments in about 2 minutes.
6. The user uploaded voice parts 1-6 to this repo.
   - At first, part 5 was a copy of part 4. The user re-uploaded the correct part 5.
   - I placed each part at its scene start and re-timed the captions word by word to the voice.
   - The video grew to 51.367 s (1,541 frames), and I mixed the audio.
7. I wrote titles, descriptions and hashtags for YouTube and Instagram.
8. I made the thumbnail.
9. The user asked why it took so long. My answer:
   - No access to AI video tools.
   - 1,541 frames to render, at about 1 hour per full render.
   - The sandbox can't run background jobs.
   - Every change after the first render meant reprocessing frames.
10. The user asked about using site APIs. I explained the Kiro network settings and how to get an ElevenLabs API key (details under "API and Kiro setup status").
11. The user uploaded the video and asked to move on to the next project.

### Scenes (from `web/timeline.js`)

| Time (s) | Scene | Look |
|---|---|---|
| 0.0-8.0 | valley-open | exterior |
| 8.0-10.75 | desk-wide | interior evidence desk |
| 10.75-13.4 | desk-macro | interior |
| 13.4-16.0 | desk-belongings | interior |
| 16.0-19.3 | luggage-room | interior |
| 19.3-22.2 | suitcase-open | interior |
| 22.2-25.0 | banknotes | paper |
| 25.0-28.0 | hotel-cards | paper |
| 28.0-31.0 | notebook | paper |
| 31.0-34.0 | map-routes | paper |
| 34.0-37.9 | platform-walk | night, Bergen station |
| 37.9-43.0 | train-pass | night |
| 43.0-51.37 | valley-end | exterior |

### On-screen titles (from `web/text.js`)

| Time (s) | Title |
|---|---|
| 0.25-4.35 | NORWAY • 1970 (subtitle: ISDALEN VALLEY · BERGEN) |
| 8.35-11.95 | IDENTITY ERASED |
| 16.35-20.45 | TWO SUITCASES. / MORE QUESTIONS. |
| 25.30-29.20 | MULTIPLE NAMES. / ONE WOMAN. |
| 34.30-38.25 | ESPIONAGE? |
| 49.65 to the end | WHO WAS SHE? (large) |

The label "DRAMATIZED RECONSTRUCTION" shows from 8.0 to 43.0 s.

### Narration

The full text and planned timings are in `isdal/narration_script.txt`. The final word timings are in `isdal/narration_timing.srt`.

The script is 109 words, about 650 characters. Say "Isdal" as EES-dahl.

### Audio

- The music and sound design are synthesized in code (`web/audio.js`, `web/audio_dsp.js`). No licensed tracks were used.
- Levels:
  - Voice at -15 LUFS.
  - Music ducked at least about 9.4 dB under the voice.
  - Master at -14.57 LUFS, true peak -1.59 dBTP.
  - The last 1 s is silence.

### Deliverables

These files stayed in session 1's sandbox and are not in this repo:
- `isdal_woman_short.mp4`: 84.1 MB, 51.367 s, 1080x1920, H.264 + Opus.
- `isdal_woman_final_mix.wav`
- `isdal_woman_thumbnail.png`

These copies are in `isdal/`:
- The thumbnail JPG.
- The narration script.
- The SRT.

### Posting

- Main YouTube title: `No Name. No Passport. No Answers. | The Isdal Woman`.
  The full YouTube and Instagram descriptions and hashtags were given in chat but not saved here. Ask the user if they're needed.
- I also gave notes on ElevenLabs attribution for the free plan, and on marking AI or synthetic content where the platform asks.

### Thumbnail

- Design:
  - A clean frame of the night platform at 37.4 s, zoomed 1.2x and shifted down 340 px. The woman is seen from behind, so no face shows.
  - A dark gradient at the top.
  - Text: a gold rule, "NORWAY • 1970", "WHO WAS" in white, "SHE?" in gold, then a gold underline.
  - Command: `render.cjs thumb 37.4 <name> '{"zoom":1.2,"dx":0,"dy":340}'`.
- YouTube: custom Shorts thumbnails can only be uploaded in YouTube Studio on a computer: Content → Shorts → Edit → Thumbnail → Upload file.
  - The account may need to be verified.
  - The phone app only lets you pick a frame from the video.
  - Shorts thumbnails show on the channel page and in search, not in the Shorts feed.
- Instagram: Edit cover → Add from camera roll. The profile grid crops the cover to 3:4.

## API and Kiro setup status

- Kiro sandbox settings at https://app.kiro.dev/settings/sandbox:
  - The user set network access to Common dependencies, with a custom allow-list of `.elevenlabs.io, .fal.ai, .fal.run, .fal.media`.
  - In session 1, ElevenLabs and fal.ai were reachable, and other sites such as google.com were blocked by the proxy.
- Secrets:
  - The user added `ELEVENLABS_API_KEY`. It didn't appear in session 1, which was already running, so a new session was needed.
  - It isn't known whether `FAL_KEY` was added.
- Restrictions I suggested for the ElevenLabs key:
  - Allow only Text to Speech, Sound Effects and Voices (read only).
  - Credit quota about 10,000.
  - Expire after 30 days.
  - No IP allowlist.
- The voice the user used for the Isdal narration is not known yet. Ask the user.

## Next project

- The user wants a new Short. No topic had been chosen yet. Ideas I offered:
  - D.B. Cooper (1971)
  - The Lead Masks case (Brazil, 1966)
  - The Max Headroom signal hijack (Chicago, 1987)
- Ask the user:
  - The topic.
  - Whether to use realistic AI clips, which needs a fal.ai key and credits, or the code-built 3D look like Isdal.
- Get all inputs at the start (story, voice, watermark, title text) so the video only has to be rendered once.

## Message to start a new session

```
Use branch alathic-video-tools of bhanu789678/voice. Read video-tools/HANDOFF.md and test my ElevenLabs key. Then make a new Alathic Short about: ___
```
