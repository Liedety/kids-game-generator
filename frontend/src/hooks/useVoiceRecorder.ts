import { useCallback, useEffect, useRef, useState } from "react";
import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import type { ThemeConfig, VoiceParseIdeaResponse } from "@kids-game/shared";
import { ApiClientError, apiClient } from "../api/client.ts";
import { playRetroSfx } from "../engine/retroAudio.ts";
import { cleanChildRussianSpeech, selectBestTranscript } from "./childSpeechFix.ts";

interface NativeSpeechPlugin {
  start(options?: { language?: string }): Promise<{ mode?: string; text?: string }>;
  stop(): Promise<void>;
  addListener(
    eventName: "partial" | "result",
    listenerFunc: (data: { text?: string; alternatives?: string[] }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: "audio",
    listenerFunc: (data: {
      audioBase64?: string;
      filename?: string;
      mimeType?: string;
    }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: "rms",
    listenerFunc: (data: { level?: number }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: "error",
    listenerFunc: (data: { code?: string; message?: string }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: "end",
    listenerFunc: () => void
  ): Promise<PluginListenerHandle>;
}

const NativeSpeech = registerPlugin<NativeSpeechPlugin>("NativeSpeech");

export function pickAudioFilename(mimeType: string): string {
  if (/mp4|m4a|aac/i.test(mimeType)) return "idea.mp4";
  if (/ogg|opus/i.test(mimeType)) return "idea.ogg";
  if (/wav/i.test(mimeType)) return "idea.wav";
  return "idea.webm";
}

const MAX_AUDIO_BYTES = 5 * 1024 * 1024;
const MAX_RECORDING_MS = 30_000;

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  length: number;
  isFinal?: boolean;
  [index: number]: SpeechRecognitionAlternativeLike | undefined;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

const THEME_KEYWORDS: Record<string, RegExp> = {
  space: /космос|ракет|планет|звезд|нло|метеор|астронавт|лун|орбит/i,
  "magic-forest": /лес|волшеб|маг|лис|призрак|портал|чар|фея|дерев/i,
  pirates: /пират|мор|корабл|остров|сокровищ|краб|сундук|бухт|капитан/i,
  detectives: /сыщик|детектив|улик|лабиринт|тайн|замок|музе|пицц/i,
};

const HERO_KEYWORDS: Array<{ pattern: RegExp; hero: string }> = [
  { pattern: /робот/i, hero: "Робот Бип" },
  { pattern: /астронавт|космонавт/i, hero: "Астронавт Лео" },
  { pattern: /кот|кошк|котик/i, hero: "Кот" },
  { pattern: /лис/i, hero: "Хитрый Лис" },
  { pattern: /маг|волшебник/i, hero: "Юный Маг" },
  { pattern: /дино|динозавр/i, hero: "Динозаврик Ти" },
  { pattern: /пират|капитан/i, hero: "Капитан Бим" },
  { pattern: /рыцар/i, hero: "Рыцарь" },
];

export function parseTranscriptLocally(
  transcript: string,
  themes: readonly ThemeConfig[]
): VoiceParseIdeaResponse {
  const cleaned = transcript.trim();
  const lower = cleaned.toLowerCase();

  let matchedThemeId: string | null = null;
  for (const theme of themes) {
    if (lower.includes(theme.title.toLowerCase())) {
      matchedThemeId = theme.id;
      break;
    }
    const regex = THEME_KEYWORDS[theme.id];
    if (regex && regex.test(lower)) {
      matchedThemeId = theme.id;
      break;
    }
  }

  let matchedHero: string | null = null;
  const candidateTheme = themes.find((t) => t.id === matchedThemeId);
  const heroPool = candidateTheme
    ? candidateTheme.suggestedHeroes
    : themes.flatMap((t) => t.suggestedHeroes);

  for (const h of heroPool) {
    const firstWord = h.name.split(/\s+/)[0]?.toLowerCase() ?? "";
    if (firstWord.length >= 3 && lower.includes(firstWord)) {
      matchedHero = h.name;
      break;
    }
  }
  if (!matchedHero) {
    for (const entry of HERO_KEYWORDS) {
      if (entry.pattern.test(lower)) {
        matchedHero = entry.hero;
        break;
      }
    }
  }

  return {
    transcript: cleaned,
    themeId: matchedThemeId,
    customTheme: matchedThemeId ? null : cleaned.slice(0, 60) || null,
    hero: matchedHero,
    goal: cleaned.slice(0, 180) || null,
    rawIdea: cleaned,
  };
}

export type VoiceRecorderStatus = "idle" | "recording" | "processing";

export interface UseVoiceRecorderOptions {
  themes: readonly ThemeConfig[];
  onParsed: (result: VoiceParseIdeaResponse) => void;
  onPartial?: (text: string) => void;
  context?: "create" | "edit";
}

export function useVoiceRecorder({
  themes,
  onParsed,
  onPartial,
  context = "create",
}: UseVoiceRecorderOptions) {
  const [status, setStatus] = useState<VoiceRecorderStatus>("idle");
  const [refining, setRefining] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [modeLabel, setModeLabel] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const meterRafRef = useRef<number | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const speechRef = useRef<SpeechRecognitionLike | null>(null);
  const nativeListenersRef = useRef<PluginListenerHandle[]>([]);
  const sessionSeqRef = useRef(0);
  const themesRef = useRef(themes);
  themesRef.current = themes;
  const onParsedRef = useRef(onParsed);
  onParsedRef.current = onParsed;
  const onPartialRef = useRef(onPartial);
  onPartialRef.current = onPartial;
  const contextRef = useRef(context);
  contextRef.current = context;

  const cleanupNativeListeners = useCallback(async () => {
    const handles = nativeListenersRef.current;
    nativeListenersRef.current = [];
    for (const handle of handles) {
      try {
        await handle.remove();
      } catch {
        // Ignore listener removal errors
      }
    }
  }, []);

  const cleanupMedia = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (meterRafRef.current !== null) {
      cancelAnimationFrame(meterRafRef.current);
      meterRafRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    mediaRecorderRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      cleanupMedia();
      void cleanupNativeListeners();
      if (speechRef.current) {
        try {
          speechRef.current.stop();
        } catch {
          // Ignore cleanup stop errors
        }
        speechRef.current = null;
      }
    };
  }, [cleanupMedia, cleanupNativeListeners]);

  const finalizeSpokenAlternatives = useCallback(
    async (alternatives: string[]) => {
      const seq = sessionSeqRef.current;
      const bestLocal = selectBestTranscript(alternatives, themesRef.current);
      if (!bestLocal) {
        setError("Не удалось расслышать фразу. Попробуй сказать чуть громче.");
        return;
      }

      playRetroSfx("micStop", false);
      onParsedRef.current(parseTranscriptLocally(bestLocal, themesRef.current));

      if (bestLocal.length >= 3) {
        setRefining(true);
        try {
          const res = await apiClient.refineVoiceText({
            transcript: bestLocal,
            alternatives: alternatives.slice(0, 6),
            context: contextRef.current,
          });
          if (sessionSeqRef.current === seq) {
            const refined = cleanChildRussianSpeech(res.refinedText);
            if (refined && refined.toLowerCase() !== bestLocal.toLowerCase()) {
              onParsedRef.current(
                parseTranscriptLocally(refined, themesRef.current)
              );
            }
          }
        } catch {
          // Non-blocking: local cleaned transcript is already in the field
        } finally {
          if (sessionSeqRef.current === seq) {
            setRefining(false);
          }
        }
      }
    },
    []
  );

  const startWebSpeech = useCallback((): boolean => {
    if (typeof window === "undefined") return false;
    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const Ctor = win.SpeechRecognition ?? win.webkitSpeechRecognition;
    if (!Ctor) return false;

    const recognition = new Ctor();
    recognition.lang = "ru-RU";
    recognition.interimResults = true;
    recognition.maxAlternatives = 5;
    speechRef.current = recognition;
    sessionSeqRef.current += 1;
    let latestInterim = "";
    let finalized = false;

    setModeLabel("Слушаю голос...");
    setStatus("recording");
    setAudioLevel(0.28);
    setError(null);
    playRetroSfx("micStart", false);

    recognition.onresult = (event) => {
      const results = event.results;
      if (!results || results.length === 0) return;

      const lastResult = results[results.length - 1];
      if (!lastResult) return;

      if (lastResult.isFinal === false) {
        const interimParts: string[] = [];
        for (let i = 0; i < results.length; i += 1) {
          const t = results[i]?.[0]?.transcript ?? "";
          if (t.trim()) interimParts.push(t.trim());
        }
        const combined = interimParts.join(" ").trim();
        if (combined) {
          latestInterim = combined;
          onPartialRef.current?.(cleanChildRussianSpeech(combined));
        }
        return;
      }

      if (finalized) return;
      finalized = true;

      const prefixFinal: string[] = [];
      for (let i = 0; i < results.length - 1; i += 1) {
        const t = results[i]?.[0]?.transcript ?? "";
        if (t.trim()) prefixFinal.push(t.trim());
      }
      const prefixStr = prefixFinal.join(" ");

      const alts: string[] = [];
      const altCount = Math.min(lastResult.length || 1, 5);
      for (let a = 0; a < altCount; a += 1) {
        const chunk = lastResult[a]?.transcript?.trim() ?? "";
        if (!chunk) continue;
        const full = prefixStr ? `${prefixStr} ${chunk}` : chunk;
        if (!alts.includes(full)) {
          alts.push(full);
        }
      }

      if (alts.length === 0 && latestInterim) {
        alts.push(latestInterim);
      }

      setAudioLevel(0);
      setStatus("idle");
      speechRef.current = null;
      void finalizeSpokenAlternatives(alts);
    };

    recognition.onerror = (ev) => {
      if (ev?.error === "not-allowed" || ev?.error === "service-not-allowed") {
        setError("Разреши доступ к микрофону и нажми ещё раз.");
      } else if (ev?.error === "audio-capture") {
        setError("Микрофон занят другим приложением. Попробуй ещё раз.");
      } else if (ev?.error === "network") {
        setError("Нет связи с сервером — нажми и попробуй ещё раз.");
      } else if (ev?.error !== "aborted") {
        if (latestInterim.trim() && !finalized) {
          finalized = true;
          setAudioLevel(0);
          setStatus("idle");
          speechRef.current = null;
          void finalizeSpokenAlternatives([latestInterim]);
          return;
        }
        setError("Не расслышал — нажми на микрофон и скажи громче.");
      }
      setAudioLevel(0);
      setStatus("idle");
      speechRef.current = null;
    };

    recognition.onend = () => {
      if (latestInterim.trim() && !finalized) {
        finalized = true;
        void finalizeSpokenAlternatives([latestInterim]);
      }
      setAudioLevel(0);
      setStatus((prev) => (prev === "recording" ? "idle" : prev));
      speechRef.current = null;
    };

    try {
      recognition.start();
      return true;
    } catch {
      speechRef.current = null;
      setAudioLevel(0);
      setStatus("idle");
      return false;
    }
  }, [finalizeSpokenAlternatives]);

  const stopRecording = useCallback(() => {
    if (Capacitor.isNativePlatform()) {
      void NativeSpeech.stop().catch(() => {
        // Ignore stop errors
      });
      return;
    }
    if (speechRef.current) {
      try {
        speechRef.current.stop();
      } catch {
        // Ignore stop errors
      }
      setAudioLevel(0);
      setStatus("idle");
      return;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
  }, []);

  const startRecording = useCallback(async () => {
    if (status !== "idle") return;
    setError(null);
    setRefining(false);

    if (Capacitor.isNativePlatform()) {
      await cleanupNativeListeners();
      sessionSeqRef.current += 1;
      setModeLabel("Слушаю голос...");
      setStatus("recording");
      setAudioLevel(0.2);
      playRetroSfx("micStart", false);

      try {
        const partialHandle = await NativeSpeech.addListener("partial", (data) => {
          const text = typeof data?.text === "string" ? data.text.trim() : "";
          if (text) {
            onPartialRef.current?.(cleanChildRussianSpeech(text));
          }
        });
        const rmsHandle = await NativeSpeech.addListener("rms", (data) => {
          const lvl = typeof data?.level === "number" ? data.level : 0;
          setAudioLevel(Math.max(0, Math.min(1, lvl)));
        });
        let audioUploadPending = false;
        const audioHandle = await NativeSpeech.addListener("audio", async (data) => {
          const base64 = typeof data?.audioBase64 === "string" ? data.audioBase64 : "";
          if (!base64) {
            setError("Нажми на микрофон и скажи идею громче.");
            setAudioLevel(0);
            setStatus("idle");
            return;
          }
          audioUploadPending = true;
          setAudioLevel(0);
          setStatus("processing");
          try {
            const parsed = await apiClient.parseVoiceBase64({
              audioBase64: base64,
              filename: data.filename || "idea.m4a",
              mimetype: data.mimeType || "audio/mp4",
            });
            playRetroSfx("micStop", false);
            onParsedRef.current(parsed);
          } catch (err) {
            if (err instanceof ApiClientError) {
              setError(err.message);
            } else {
              setError("Не удалось распознать голос. Нажми и скажи ещё раз.");
            }
          } finally {
            audioUploadPending = false;
            setStatus("idle");
            void cleanupNativeListeners();
          }
        });
        const resultHandle = await NativeSpeech.addListener("result", (data) => {
          const alts: string[] = [];
          if (Array.isArray(data?.alternatives)) {
            for (const item of data.alternatives) {
              if (typeof item === "string" && item.trim()) {
                alts.push(item.trim());
              }
            }
          }
          const primary = typeof data?.text === "string" ? data.text.trim() : "";
          if (primary && !alts.includes(primary)) {
            alts.unshift(primary);
          }

          setAudioLevel(0);
          if (alts.length > 0) {
            void finalizeSpokenAlternatives(alts);
          } else {
            setError("Не расслышал — нажми и скажи ещё раз.");
          }
        });
        const errorHandle = await NativeSpeech.addListener("error", (data) => {
          setError(
            data?.message || "Не расслышал — нажми на микрофон и скажи громче."
          );
          setAudioLevel(0);
          setStatus("idle");
          void cleanupNativeListeners();
        });
        const endHandle = await NativeSpeech.addListener("end", () => {
          setAudioLevel(0);
          if (!audioUploadPending) {
            setStatus("idle");
            void cleanupNativeListeners();
          }
        });
        nativeListenersRef.current = [
          partialHandle,
          rmsHandle,
          audioHandle,
          resultHandle,
          errorHandle,
          endHandle,
        ];

        await NativeSpeech.start({ language: "ru-RU" });
      } catch (err) {
        await cleanupNativeListeners();
        setAudioLevel(0);
        setStatus("idle");
        const message =
          err instanceof Error && err.message
            ? err.message
            : "Включи доступ к микрофону и нажми ещё раз.";
        setError(message);
      }
      return;
    }

    // Audio-first on Web so real audio streams go through OpenRouter Russian STT
    // instead of flaky Web Speech API; keep Web Speech only as fallback if MediaRecorder is missing.
    const canMediaRecord =
      typeof navigator !== "undefined" &&
      Boolean(navigator.mediaDevices?.getUserMedia) &&
      typeof MediaRecorder !== "undefined";

    if (!canMediaRecord) {
      if (startWebSpeech()) {
        return;
      }
      setError("Микрофон не поддерживается в этом окне.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      setModeLabel("Слушаю голос...");
      setStatus("recording");
      playRetroSfx("micStart", false);

      // Live RMS audio meter via Web Audio AnalyserNode
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioCtxRef.current = ctx;
          const src = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          src.connect(analyser);
          const bins = new Uint8Array(analyser.frequencyBinCount);
          const tickLevel = () => {
            if (!audioCtxRef.current) return;
            analyser.getByteTimeDomainData(bins);
            let sum = 0;
            for (let i = 0; i < bins.length; i += 1) {
              const v = (bins[i]! - 128) / 128;
              sum += v * v;
            }
            const rms = Math.sqrt(sum / Math.max(1, bins.length));
            setAudioLevel(Math.max(0.08, Math.min(1, rms * 4.5)));
            meterRafRef.current = requestAnimationFrame(tickLevel);
          };
          meterRafRef.current = requestAnimationFrame(tickLevel);
        }
      } catch {
        setAudioLevel(0.35);
      }

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        const mimeType = recorder.mimeType || "audio/webm";
        const blob = new Blob(chunksRef.current, { type: mimeType });
        cleanupMedia();
        setAudioLevel(0);

        if (blob.size === 0) {
          setStatus("idle");
          setError("Запись пустая. Нажми микрофон и скажи идею громче.");
          return;
        }

        if (blob.size > MAX_AUDIO_BYTES) {
          setStatus("idle");
          setError("Аудио слишком длинное. Запиши короткую фразу до 30 секунд.");
          return;
        }

        setStatus("processing");
        try {
          const parsed = await apiClient.parseVoiceIdea(
            blob,
            pickAudioFilename(mimeType)
          );
          playRetroSfx("micStop", false);
          onParsedRef.current(parsed);
          setStatus("idle");
        } catch (err) {
          setStatus("idle");
          if (err instanceof ApiClientError && err.code === "STT_CONFIG_ERROR") {
            setError("Сервис распознавания речи сейчас недоступен.");
          } else if (err instanceof ApiClientError) {
            setError(err.message);
          } else {
            setError("Не удалось распознать голос. Нажми и попробуй ещё раз.");
          }
        }
      };

      recorder.start();
      timerRef.current = window.setTimeout(() => {
        if (recorder.state !== "inactive") {
          recorder.stop();
        }
      }, MAX_RECORDING_MS);
    } catch {
      cleanupMedia();
      if (!startWebSpeech()) {
        setError("Разреши доступ к микрофону и нажми ещё раз.");
      }
    }
  }, [cleanupMedia, cleanupNativeListeners, finalizeSpokenAlternatives, startWebSpeech, status]);

  const cancelRefine = useCallback(() => {
    sessionSeqRef.current += 1;
    setRefining(false);
  }, []);

  return {
    status,
    refining,
    audioLevel,
    error,
    modeLabel,
    clearError: () => setError(null),
    cancelRefine,
    startRecording,
    stopRecording,
  };
}
