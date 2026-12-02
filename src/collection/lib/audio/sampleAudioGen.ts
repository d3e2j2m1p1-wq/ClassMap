/**
 * Synthesizes a clean offline WAV audio track with dynamic speech-like cadence & warm chords
 * so the user can test Vetro's live 7-bar Web Audio AnalyserNode waveform, speed ruler,
 * sleep timer, and chapter skipping immediately without needing local MP3 files first.
 */
export function generateSampleChapterWav(
  durationSec = 24,
  baseFreq = 220
): Blob {
  const sampleRate = 22050;
  const numSamples = Math.floor(sampleRate * durationSec);
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) {
      view.setUint8(offset + i, s.charCodeAt(i));
    }
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, numSamples * 2, true);

  const notes = [1, 1.125, 1.25, 1.5, 1.333, 1.25, 1.125, 1];
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const phraseIdx = Math.floor(t / 1.5) % notes.length;
    const freq = baseFreq * notes[phraseIdx];
    // Speech-like syllable amplitude modulation so the 7-bar waveform dances visibly
    const syllable = Math.max(0, Math.sin(t * 2 * Math.PI * 2.4)) * 0.65 + 0.25;
    const breathPause = Math.sin(t * 0.85) > -0.65 ? 1 : 0.08;
    const env = syllable * breathPause;

    const wave =
      Math.sin(2 * Math.PI * freq * t) * 0.55 +
      Math.sin(2 * Math.PI * freq * 1.5 * t) * 0.28 +
      Math.sin(2 * Math.PI * freq * 2.0 * t) * 0.17;

    const sample = Math.max(-1, Math.min(1, wave * env * 0.45));
    view.setInt16(44 + i * 2, Math.round(sample * 32767), true);
  }

  return new Blob([buffer], { type: "audio/wav" });
}
