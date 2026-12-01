export const DEFAULT_SOUND_PRESET = 'pos_bell';

export const SOUND_PRESETS = [
  {
    id: 'pos_bell',
    label: 'Cloche POS',
    shortLabel: 'Cloche POS',
    recommended: true,
    description: 'Double cloche métallique nette — perce le bruit en caisse.'
  },
  {
    id: 'glovo_ring',
    label: 'Sonnerie Glovo',
    shortLabel: 'Sonnerie Glovo',
    recommended: false,
    description: 'Sonnerie tablette livraison dynamique, impossible à manquer.'
  },
  {
    id: 'soft_chime',
    label: 'Doux',
    shortLabel: 'Doux',
    recommended: false,
    description: 'Carillon discret à deux notes pour les heures calmes.'
  }
];

export function isValidSoundPreset(value) {
  return SOUND_PRESETS.some((preset) => preset.id === value);
}

export function getSoundPresetMeta(presetId) {
  return SOUND_PRESETS.find((preset) => preset.id === presetId) || SOUND_PRESETS[0];
}

function createOutputBus(ctx) {
  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(0.92, ctx.currentTime);

  if (typeof ctx.createDynamicsCompressor === 'function') {
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-10, ctx.currentTime);
    compressor.knee.setValueAtTime(10, ctx.currentTime);
    compressor.ratio.setValueAtTime(8, ctx.currentTime);
    compressor.attack.setValueAtTime(0.003, ctx.currentTime);
    compressor.release.setValueAtTime(0.12, ctx.currentTime);
    masterGain.connect(compressor);
    compressor.connect(ctx.destination);
  } else {
    masterGain.connect(ctx.destination);
  }

  return masterGain;
}

function scheduleTone(ctx, bus, { type = 'sine', freq, start, attack = 0.005, duration, peakGain }) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const stopTime = start + duration + 0.025;

  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(Math.max(0.002, peakGain), start + attack);
  gain.gain.exponentialRampToValueAtTime(0.0008, start + duration);

  osc.connect(gain);
  gain.connect(bus);

  osc.start(start);
  osc.stop(stopTime);
}

export function playDispatchSound(ctx, presetId = DEFAULT_SOUND_PRESET, { urgent = false } = {}) {
  if (!ctx || ctx.state === 'closed') return false;

  const preset = isValidSoundPreset(presetId) ? presetId : DEFAULT_SOUND_PRESET;
  const bus = createOutputBus(ctx);
  const t0 = ctx.currentTime + 0.02;

  const playMetallicBell = (startTime, baseFreq, peakGain, decaySec) => {
    const ratios = [1.0, 2.0, 2.756, 4.07, 5.43];
    const amps = [1.0, 0.52, 0.34, 0.22, 0.13];
    const decayFactors = [1.0, 0.72, 0.52, 0.38, 0.25];

    ratios.forEach((ratio, idx) => {
      scheduleTone(ctx, bus, {
        type: 'sine',
        freq: baseFreq * ratio,
        start: startTime,
        attack: 0.004,
        duration: Math.max(0.08, decaySec * decayFactors[idx]),
        peakGain: peakGain * amps[idx]
      });
    });

    // Crisp metallic clapper strike transient (~22ms)
    scheduleTone(ctx, bus, {
      type: 'sine',
      freq: baseFreq * 3.4,
      start: startTime,
      attack: 0.002,
      duration: 0.022,
      peakGain: peakGain * 0.22
    });
  };

  const playLayeredNote = (freq, start, duration, peakGain) => {
    scheduleTone(ctx, bus, {
      type: 'triangle',
      freq,
      start,
      attack: 0.006,
      duration,
      peakGain
    });
    scheduleTone(ctx, bus, {
      type: 'sine',
      freq: freq * 2,
      start,
      attack: 0.006,
      duration: duration * 0.85,
      peakGain: peakGain * 0.28
    });
  };

  if (preset === 'pos_bell') {
    if (urgent) {
      [0, 0.2, 0.4].forEach((offset) => {
        playMetallicBell(t0 + offset, 1174.66, 0.62, 0.74);
      });
    } else {
      [0, 0.27].forEach((offset) => {
        playMetallicBell(t0 + offset, 1046.5, 0.56, 0.82);
      });
    }
    return true;
  }

  if (preset === 'glovo_ring') {
    const cycles = urgent ? [0, 0.46, 0.92] : [0, 0.6];
    const notes = urgent
      ? [987.77, 1318.51, 1567.98, 1975.53]
      : [880, 1108.73, 1318.51, 1760];
    const spacing = urgent ? 0.095 : 0.11;
    const duration = urgent ? 0.13 : 0.15;
    const peakGain = urgent ? 0.5 : 0.44;

    cycles.forEach((cycleOffset) => {
      notes.forEach((freq, idx) => {
        playLayeredNote(freq, t0 + cycleOffset + idx * spacing, duration, peakGain);
      });
    });
    return true;
  }

  // soft_chime
  const playSoftPair = (pairStart, peakGain) => {
    scheduleTone(ctx, bus, {
      type: 'sine',
      freq: 880,
      start: pairStart,
      attack: 0.014,
      duration: 0.24,
      peakGain: peakGain * 0.78
    });
    scheduleTone(ctx, bus, {
      type: 'triangle',
      freq: 880,
      start: pairStart,
      attack: 0.014,
      duration: 0.2,
      peakGain: peakGain * 0.28
    });
    scheduleTone(ctx, bus, {
      type: 'sine',
      freq: 1318.51,
      start: pairStart + 0.19,
      attack: 0.014,
      duration: 0.38,
      peakGain: peakGain * 0.82
    });
    scheduleTone(ctx, bus, {
      type: 'triangle',
      freq: 1318.51,
      start: pairStart + 0.19,
      attack: 0.014,
      duration: 0.3,
      peakGain: peakGain * 0.26
    });
  };

  if (urgent) {
    playSoftPair(t0, 0.4);
    playSoftPair(t0 + 0.52, 0.4);
  } else {
    playSoftPair(t0, 0.34);
  }
  return true;
}
