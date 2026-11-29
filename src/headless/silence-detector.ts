export type SilenceDetectorOptions = {
  sampleRate?: number;
  threshold?: number;
  silenceMs?: number;
};

export type SilenceDetector = {
  push(pcm: Buffer): boolean;
  reset(): void;
  speechDetected(): boolean;
};

function rmsOfFrame(pcm: Buffer, byteOffset: number, samples: number): number {
  let sum = 0;
  for (let i = 0; i < samples; i += 1) {
    const value = pcm.readInt16LE(byteOffset + i * 2);
    sum += value * value;
  }
  return Math.sqrt(sum / samples);
}

export function createSilenceDetector(options: SilenceDetectorOptions = {}): SilenceDetector {
  const sampleRate = options.sampleRate ?? 16000;
  const threshold = options.threshold ?? 400;
  const silenceMs = options.silenceMs ?? 1000;
  const frameMs = 20;
  const frameSamples = Math.max(1, Math.round((sampleRate * frameMs) / 1000));

  let hasSpeech = false;
  let silenceAccumulatedMs = 0;

  return {
    reset(): void {
      hasSpeech = false;
      silenceAccumulatedMs = 0;
    },
    speechDetected(): boolean {
      return hasSpeech;
    },
    push(pcm: Buffer): boolean {
      const sampleCount = Math.floor(pcm.length / 2);
      for (
        let frameStart = 0;
        frameStart + frameSamples <= sampleCount;
        frameStart += frameSamples
      ) {
        const rms = rmsOfFrame(pcm, frameStart * 2, frameSamples);
        if (rms > threshold) {
          hasSpeech = true;
          silenceAccumulatedMs = 0;
        } else if (hasSpeech) {
          silenceAccumulatedMs += frameMs;
        }
      }
      return hasSpeech && silenceAccumulatedMs >= silenceMs;
    },
  };
}
