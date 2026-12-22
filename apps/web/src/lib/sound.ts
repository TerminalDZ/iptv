// Board sounds are synthesised, so there is nothing to download or license.
let context: AudioContext | undefined
let enabled = true

export const setSound = (on: boolean) => void (enabled = on)

function audio(): AudioContext | null {
  // Browsers refuse audio before the first click or key press.
  if (!enabled || typeof AudioContext === 'undefined' || navigator.userActivation?.hasBeenActive === false) return null
  context ??= new AudioContext()
  if (context.state === 'suspended') void context.resume()
  return context
}

/** A knock of wood on wood. */
function knock(ctx: AudioContext, at: number, pitch: number, volume: number) {
  const length = 0.09
  const buffer = ctx.createBuffer(1, ctx.sampleRate * length, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (data.length * 0.12))
  const noise = ctx.createBufferSource()
  noise.buffer = buffer
  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.value = pitch
  filter.Q.value = 1.4
  const gain = ctx.createGain()
  gain.gain.value = volume
  noise.connect(filter).connect(gain).connect(ctx.destination)
  noise.start(at)
  tone(ctx, at, pitch / 7, 0.07, volume * 0.6, 'sine')
}

function tone(ctx: AudioContext, at: number, hz: number, length: number, volume: number, type: OscillatorType = 'triangle') {
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = type
  osc.frequency.value = hz
  gain.gain.setValueAtTime(0.0001, at)
  gain.gain.exponentialRampToValueAtTime(volume, at + 0.008)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length)
  osc.connect(gain).connect(ctx.destination)
  osc.start(at)
  osc.stop(at + length + 0.02)
}

const SOUNDS = {
  move: (c: AudioContext, t: number) => knock(c, t, 1300, 0.5),
  capture: (c: AudioContext, t: number) => (knock(c, t, 1900, 0.5), knock(c, t + 0.045, 1050, 0.6)),
  check: (c: AudioContext, t: number) => (knock(c, t, 1300, 0.4), tone(c, t + 0.03, 660, 0.16, 0.12)),
  success: (c: AudioContext, t: number) => [523, 659, 784].forEach((hz, i) => tone(c, t + i * 0.07, hz, 0.22, 0.12)),
  fanfare: (c: AudioContext, t: number) => [392, 523, 659, 784, 1047].forEach((hz, i) => tone(c, t + i * 0.09, hz, 0.35, 0.12)),
  fail: (c: AudioContext, t: number) => (tone(c, t, 220, 0.18, 0.14), tone(c, t + 0.1, 175, 0.26, 0.14)),
  tick: (c: AudioContext, t: number) => tone(c, t, 990, 0.05, 0.07),
}
export type Sound = keyof typeof SOUNDS

export function sound(name: Sound) {
  const ctx = audio()
  if (ctx) SOUNDS[name](ctx, ctx.currentTime + 0.005)
}

export const moveSound = (ply: { captured: string | null; check: boolean }) =>
  sound(ply.check ? 'check' : ply.captured ? 'capture' : 'move')
