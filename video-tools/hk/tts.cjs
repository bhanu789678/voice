// ElevenLabs TTS per line with word timings.  node hk/tts.cjs <part> [--force]
// Reads hk/script_<part>.json: { voice, lines: [{ id, say, show }] }. Writes hk/vo/<part>_<id>.mp3 + .json
'use strict';
const fs = require('fs');
const path = require('path');
const part = process.argv[2];
const force = process.argv.includes('--force');
const KEY = process.env.ELEVENLABS_API_KEY;
if (!KEY) { console.error('ELEVENLABS_API_KEY not set'); process.exit(2); }
const S = JSON.parse(fs.readFileSync(path.join(__dirname, `script_${part}.json`), 'utf8'));
const DIR = path.join(__dirname, 'vo');
(async () => {
  for (let i = 0; i < S.lines.length; i++) {
    const L = S.lines[i];
    const base = path.join(DIR, `${part}_${L.id}`);
    if (!force && fs.existsSync(base + '.mp3')) { console.log('skip', L.id); continue; }
    const body = {
      text: L.say, model_id: 'eleven_multilingual_v2',
      voice_settings: { stability: 0.5, similarity_boost: 0.8, style: 0.3, use_speaker_boost: true, speed: S.speed || 0.95 },
      previous_text: S.lines.slice(Math.max(0, i - 2), i).map((x) => x.say).join(' ') || undefined,
      next_text: S.lines[i + 1] ? S.lines[i + 1].say : undefined,
    };
    const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${S.voice}/with-timestamps?output_format=mp3_44100_128`, {
      method: 'POST', headers: { 'xi-api-key': KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    const txt = await r.text();
    if (!r.ok) { console.error(L.id, r.status, txt.slice(0, 300)); process.exit(1); }
    const j = JSON.parse(txt);
    fs.writeFileSync(base + '.mp3', Buffer.from(j.audio_base64, 'base64'));
    const a = j.alignment;
    const end = a.character_end_times_seconds[a.character_end_times_seconds.length - 1];
    fs.writeFileSync(base + '.json', JSON.stringify({ say: L.say, show: L.show, alignment: a }, null, 0));
    console.log(L.id, `${end.toFixed(2)}s`, r.headers.get('character-cost') || r.headers.get('x-character-count') || '');
  }
})().catch((e) => { console.error(e); process.exit(1); });
