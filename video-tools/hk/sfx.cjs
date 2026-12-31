// ElevenLabs sound effects -> hk/sfx/<name>.mp3   node hk/sfx.cjs [name...]
'use strict';
const fs = require('fs');
const path = require('path');
const KEY = process.env.ELEVENLABS_API_KEY;
const LIST = {
  drone: ['deep dark horror drone, low cello and sub bass rumble, ominous, slowly evolving, sustained, no percussion', 22],
  musicbox: ['creepy old music box playing a slow sad lullaby, slightly out of tune, winding down, horror, dry', 15],
  wind: ['cold winter wind blowing softly over a snowy field at night, eerie gusts, no music', 20],
  impact: ['deep cinematic horror impact boom hit with a long dark reverb tail', 4],
  whoosh: ['fast dark cinematic whoosh transition swish', 1.5],
  riser: ['horror tension riser, rising dissonant strings and noise building to a peak', 4],
  steps_snow: ['slow heavy footsteps crunching in fresh deep snow, close', 5],
  creak_above: ['slow heavy footsteps on old wooden floorboards upstairs, ceiling creaking, muffled from below, horror', 5],
  door_creak: ['an old wooden door slowly creaking open in a dark hallway, horror', 3.5],
  candle_out: ['a person softly blowing out a candle, short breath, flame extinguished', 1.5],
  ladder: ['climbing an old wooden ladder, creaking rungs, a metal lantern handle squeaking', 3],
  attic: ['dark attic room tone, old wooden roof beams creaking, wind outside, quiet', 8],
  paper: ['an old newspaper rustling as it is picked up and unfolded', 2],
  keys: ['old iron keys jingling softly on a wall hook', 2],
  dog: ['a distant dog barking at night, echo across a snowy valley', 3],
  cattle: ['cows in a dark barn, quiet low moo, shuffling hooves on straw, chewing hay', 6],
  stove: ['crackling wood fire in an old iron stove, quiet room', 6],
  barn_door: ['a large wooden barn door creaking slowly in the wind', 4],
  crows: ['crows cawing in the distance over a winter forest', 4],
  cradle: ['a wooden cradle rocking slowly by itself, soft rhythmic creaks', 4],
  sting: ['horror violin screech sting, short and sharp', 2],
};
(async () => {
  const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(LIST);
  for (const n of names) {
    const f = path.join(__dirname, 'sfx', n + '.mp3');
    if (fs.existsSync(f)) { console.log('skip', n); continue; }
    const [text, dur] = LIST[n];
    const r = await fetch('https://api.elevenlabs.io/v1/sound-generation', {
      method: 'POST', headers: { 'xi-api-key': KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, duration_seconds: dur, prompt_influence: 0.5 }),
    });
    if (!r.ok) { console.error(n, r.status, (await r.text()).slice(0, 300)); process.exit(1); }
    fs.writeFileSync(f, Buffer.from(await r.arrayBuffer()));
    console.log(n, 'ok', r.headers.get('character-cost') || '');
  }
})();
