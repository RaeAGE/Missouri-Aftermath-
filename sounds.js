// All audio: recorded gunshots, reloads, hits and footsteps (CC0, see assets/CREDITS.md).
const NAMES = [
  'ak1', 'ak2', 'ar1', 'ar2', 'bullpup1', 'bullpup2', 'smg1', 'smg2', 'shotgun1', 'shotgun2', 'sawed1', 'sniper1', 'sniper2',
  'pistol1', 'pistol2', 'revolver1', 'magout', 'magin', 'rack', 'pump', 'hit', 'head', 'wall', 'click', 'step1', 'step2', 'step3', 'step4',
  'rotor', 'boom', 'beep', 'armed', 'defused', 'grab', 'chute',
  'frag', 'flash', 'ringing', 'hiss', 'clink', 'pin', 'throw',
];

export function createSounds() {
  let audio = null, out = null, ears = null, step = 0;
  const clips = Object.create(null);   // name → { buffer, start }

  async function load(name) {
    const file = await fetch(`./assets/sounds/${name}.mp3`);
    if (!file.ok) throw new Error(`sound ${name}: ${file.status}`);
    const buffer = await audio.decodeAudioData(await file.arrayBuffer());
    // MP3s begin with a sliver of silence; skip it so shots are instant.
    const data = buffer.getChannelData(0);
    let i = 0;
    while (i < data.length && Math.abs(data[i]) < 0.02) i++;
    clips[name] = { buffer, start: Math.max(0, i / buffer.sampleRate - 0.001) };
  }

  // Browsers only allow sound after a click, a tap or a key press; reading a controller does not count.
  function unlock() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!audio) {
      audio = new Ctx();
      out = audio.createDynamicsCompressor();
      out.threshold.value = -10;
      ears = audio.createBiquadFilter();   // closes up after a flashbang
      ears.type = 'lowpass';
      ears.frequency.value = 20000;
      out.connect(ears).connect(audio.destination);
      for (const name of NAMES) load(name).catch((e) => console.warn(e.message));
    }
    if (audio.state !== 'running') audio.resume().catch(() => {});   // suspended, or interrupted by a call or another app
  }
  for (const type of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown', 'keyup']) addEventListener(type, unlock, { capture: true, passive: true });
  addEventListener('visibilitychange', () => { if (audio && !document.hidden) unlock(); });

  // Sources are single-use in Web Audio, so each sound makes a few short-lived nodes.
  // `side`: -1 is hard left, 1 is hard right.
  function play(name, volume, delay = 0, rate = 1, cutoff = 0, side = 0) {
    unlock();
    const clip = clips[name];
    if (!clip || audio.state !== 'running') return;
    const source = audio.createBufferSource(), gain = audio.createGain();
    source.buffer = clip.buffer;
    source.playbackRate.value = rate;
    gain.gain.value = volume;
    if (cutoff) {
      const filter = audio.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = cutoff;
      source.connect(filter).connect(gain);
    } else source.connect(gain);
    if (side && audio.createStereoPanner) {
      const pan = audio.createStereoPanner();
      pan.pan.value = side;
      gain.connect(pan).connect(out);
    } else gain.connect(out);
    source.start(audio.currentTime + delay, clip.start);
  }

  // Far-off shots are quieter and duller. Each gun is pitched a touch differently.
  function shot(gun, distance = 0, side = 0) {
    const name = gun.sound[Math.random() * gun.sound.length | 0];
    const pitch = 0.94 + (gun.id * 7 % 13) / 100 + (Math.random() - 0.5) * 0.04;
    play(name, distance ? Math.max(0.12, 0.6 - distance * 0.013) : 0.75, 0, pitch, distance ? Math.max(1400, 9000 - distance * 220) : 0, side);
    if (gun.after && !distance) play(gun.after, 0.4, Math.min(0.4, 0.45 / gun.rate));
  }

  // Anything out in the world: quieter and duller with distance.
  function place(name, volume, distance, side) {
    const near = 1 / (1 + (distance / 14) ** 1.5);
    if (volume * near > 0.01) play(name, volume * near, 0, 1, distance > 20 ? Math.max(700, 9000 - distance * 130) : 0, side);
  }

  // The helicopter: one looping recording whose level, tone and side follow it. Zero volume ends it.
  let rotor = null;
  function fly(volume, side = 0) {
    if (volume <= 0 || !clips.rotor || !audio || audio.state !== 'running') {
      if (rotor) { rotor.source.stop(audio.currentTime + 0.3); rotor = null; }
      return;
    }
    if (!rotor) {
      const source = audio.createBufferSource(), gain = audio.createGain(), filter = audio.createBiquadFilter(), pan = audio.createStereoPanner?.();
      source.buffer = clips.rotor.buffer;
      source.loop = true;
      source.loopStart = 0.5;
      source.loopEnd = 6.5;
      gain.gain.value = 0;
      filter.type = 'lowpass';
      source.connect(filter).connect(gain);
      if (pan) gain.connect(pan).connect(out); else gain.connect(out);
      source.start(0, 0.5);
      rotor = { source, gain, filter, pan };
    }
    const now = audio.currentTime;
    rotor.gain.gain.setTargetAtTime(volume, now, 0.08);
    rotor.filter.frequency.setTargetAtTime(500 + volume * 9000, now, 0.08);
    rotor.pan?.pan.setTargetAtTime(side, now, 0.08);
  }

  function reload(seconds) {
    play('magout', 0.6, 0.08);
    play('magin', 0.7, seconds * 0.55);
    play('rack', 0.6, Math.max(0, seconds - 0.4));
  }

  // Ringing ears: everything else goes dull, then comes back.
  function deafen(strength) {
    if (!audio || audio.state !== 'running' || !clips.ringing) return;
    const now = audio.currentTime, { frequency } = ears, source = audio.createBufferSource(), gain = audio.createGain();
    frequency.cancelScheduledValues(now);
    frequency.setValueAtTime(260 + (1 - strength) * 1500, now);
    frequency.setValueAtTime(260 + (1 - strength) * 1500, now + strength * 1.6);
    frequency.exponentialRampToValueAtTime(20000, now + 1 + strength * 3.6);
    source.buffer = clips.ringing.buffer;
    gain.gain.value = 0.5 * strength;
    source.connect(gain).connect(audio.destination);
    source.start(now);
  }

  return {
    unlock, deafen, shot, reload, place, fly,
    blocked: () => !audio || audio.state !== 'running',
    hit(head) {
      play('hit', 0.8);
      if (head) play('head', 0.5, 0, 1.6);
    },
    wall: (distance) => play('wall', Math.max(0.05, 0.3 - distance * 0.01), 0, 0.9 + Math.random() * 0.3),
    footstep: (volume, side = 0) => play(`step${(step = step % 4 + 1)}`, volume, 0, 0.92 + Math.random() * 0.16, 0, side),
    click: () => play('click', 0.35),
  };
}
