/** The sound for a new SOS at a hospital, and whether it is switched on. */
const SOUND_KEY = 'sos-sound';

/** On unless this computer switched it off: a missed call can cost a life. */
export function isSoundOn(): boolean {
  try {
    return localStorage.getItem(SOUND_KEY) !== '0';
  } catch {
    return true;
  }
}

export function setSoundOn(on: boolean): void {
  try {
    localStorage.setItem(SOUND_KEY, on ? '1' : '0');
  } catch {
    // Not remembered; it stays on.
  }
}

let audio: AudioContext | undefined;

/** Three short tones. Browsers stay silent until the page was clicked once. */
export function playCallSound(): void {
  if (typeof AudioContext === 'undefined') return;
  audio ??= new AudioContext();
  void audio.resume();
  [0, 0.28, 0.56].forEach((delay) => {
    const at = audio!.currentTime + delay;
    const tone = audio!.createOscillator();
    const volume = audio!.createGain();
    tone.frequency.value = 880;
    volume.gain.setValueAtTime(0.0001, at);
    volume.gain.exponentialRampToValueAtTime(0.25, at + 0.02);
    volume.gain.exponentialRampToValueAtTime(0.0001, at + 0.2);
    tone.connect(volume).connect(audio!.destination);
    tone.start(at);
    tone.stop(at + 0.22);
  });
}
