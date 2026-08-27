import { useCallback, useRef, useState } from "react";

export type RecorderState = "idle" | "requesting" | "recording" | "unsupported" | "denied";

/** Encode mono Float32 PCM chunks into a complete 16-bit WAV file (16 kHz). */
function encodeWav(chunks: Float32Array[], sampleRate: number, targetRate = 16000): Blob {
  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const merged = new Float32Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }
  const ratio = sampleRate / targetRate;
  const outLength = ratio > 1 ? Math.floor(merged.length / ratio) : merged.length;
  const samples = new Float32Array(outLength);
  for (let i = 0; i < outLength; i += 1) {
    samples[i] = merged[Math.floor(i * (ratio > 1 ? ratio : 1))] ?? 0;
  }
  const rate = ratio > 1 ? targetRate : sampleRate;
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const writeString = (pos: number, text: string) => {
    for (let i = 0; i < text.length; i += 1) view.setUint8(pos + i, text.charCodeAt(i));
  };
  writeString(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, "data");
  view.setUint32(40, samples.length * 2, true);
  let pos = 44;
  for (const sample of samples) {
    const clamped = Math.max(-1, Math.min(1, sample));
    view.setInt16(pos, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    pos += 2;
  }
  return new Blob([buffer], { type: "audio/wav" });
}

export type StartOptions = {
  /** Called once when the speaker goes quiet after having spoken. */
  onSilence?: () => void;
  /** Quiet time (ms) that ends a turn. */
  silenceMs?: number;
  /** Extra loudness above the measured room noise that counts as speech. */
  threshold?: number;
  /** Give up and end the turn if nobody speaks at all. */
  maxWaitMs?: number;
  /** Shortest burst that counts as real speech, so coughs and clatter are ignored. */
  minSpeechMs?: number;
};

/** Microphone capture with a live loudness level for the visual feedback ring. */
export function useVoiceRecorder() {
  const [state, setState] = useState<RecorderState>("idle");
  const [level, setLevel] = useState(0);
  const [heardSpeech, setHeardSpeech] = useState(false);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const pcmRef = useRef<Float32Array[]>([]);
  const recordingRef = useRef(false);
  const streamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const frameRef = useRef<number | null>(null);

  const cleanup = useCallback(() => {
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
    if (processorRef.current) {
      processorRef.current.onaudioprocess = null;
      processorRef.current.disconnect();
    }
    processorRef.current = null;
    recordingRef.current = false;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    void audioContextRef.current?.close().catch(() => undefined);
    audioContextRef.current = null;
    setLevel(0);
  }, []);

  const start = useCallback(async (options: StartOptions = {}): Promise<boolean> => {
    const silenceMs = options.silenceMs ?? 850;
    const margin = options.threshold ?? 0.045;
    const maxWaitMs = options.maxWaitMs ?? 7000;
    const minSpeechMs = options.minSpeechMs ?? 200;
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setState("unsupported");
      return false;
    }
    setState("requesting");
    setHeardSpeech(false);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
      streamRef.current = stream;

      const context = new AudioContext();
      audioContextRef.current = context;
      // A gentle high-pass drops fan hum, traffic rumble and handling noise
      // before we measure loudness, so speech stands out in a noisy room.
      const highPass = context.createBiquadFilter();
      highPass.type = "highpass";
      highPass.frequency.value = 120;
      const analyser = context.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.6;
      const source = context.createMediaStreamSource(stream);
      source.connect(highPass);
      highPass.connect(analyser);
      const buffer = new Uint8Array(analyser.frequencyBinCount);
      const startedAt = performance.now();
      let spoke = false;
      let lastLoudAt = performance.now();
      let fired = false;
      // Rolling estimate of the room's background noise (adapts while quiet).
      let noiseFloor = 0.02;
      let speechStartedAt = 0;
      let speechMs = 0;
      const tick = () => {
        analyser.getByteTimeDomainData(buffer);
        let sum = 0;
        for (const value of buffer) sum += (value - 128) ** 2;
        const next = Math.min(1, Math.sqrt(sum / buffer.length) / 40);
        setLevel(next);
        const now = performance.now();
        // Hysteresis: it takes more energy to start counting speech than to
        // keep it going, so quiet syllables mid-sentence do not end the turn.
        const gate = Math.max(0.035, noiseFloor * 2.2 + margin);
        const holdGate = Math.max(0.02, gate * 0.55);
        const active = spoke ? next > holdGate : next > gate;
        if (active) {
          if (speechStartedAt === 0) speechStartedAt = now;
          speechMs = now - speechStartedAt;
          lastLoudAt = now;
          if (!spoke && speechMs >= minSpeechMs) {
            spoke = true;
            setHeardSpeech(true);
          }
        } else {
          speechStartedAt = 0;
          speechMs = 0;
          // Learn the room only while nobody is talking.
          noiseFloor = noiseFloor * 0.95 + next * 0.05;
        }
        if (!fired && options.onSilence) {
          const quietFor = now - lastLoudAt;
          if ((spoke && quietFor > silenceMs) || (!spoke && now - startedAt > maxWaitMs)) {
            fired = true;
            options.onSilence();
          }
        }
        frameRef.current = requestAnimationFrame(tick);
      };
      tick();

      // Capture raw PCM so we can upload a complete WAV (Sarvam rejects webm/opus).
      pcmRef.current = [];
      const processor = context.createScriptProcessor(4096, 1, 1);
      processor.onaudioprocess = (event) => {
        if (!recordingRef.current) return;
        pcmRef.current.push(new Float32Array(event.inputBuffer.getChannelData(0)));
      };
      highPass.connect(processor);
      // Keep the graph alive without echoing the microphone back to the speaker.
      const mute = context.createGain();
      mute.gain.value = 0;
      processor.connect(mute);
      mute.connect(context.destination);
      processorRef.current = processor;
      recordingRef.current = true;
      setState("recording");
      return true;
    } catch {
      cleanup();
      setState("denied");
      return false;
    }
  }, [cleanup]);

  const stop = useCallback(async (): Promise<Blob | null> => {
    if (!recordingRef.current) {
      cleanup();
      setState("idle");
      return null;
    }
    recordingRef.current = false;
    const sampleRate = audioContextRef.current?.sampleRate ?? 48000;
    const blob = encodeWav(pcmRef.current, sampleRate);
    pcmRef.current = [];
    cleanup();
    setState("idle");
    return blob.size > 2048 ? blob : null;
  }, [cleanup]);

  const cancel = useCallback(() => {
    recordingRef.current = false;
    pcmRef.current = [];
    cleanup();
    setState("idle");
  }, [cleanup]);

  return {
    state,
    level,
    heardSpeech,
    start,
    stop,
    cancel,
    isRecording: state === "recording",
    isStarting: state === "requesting",
  };
}