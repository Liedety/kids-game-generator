import { useCallback, useEffect, useRef, useState } from "react";
import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import type { ThemeConfig, VoiceParseIdeaResponse } from "@kids-game/shared";
import { ApiClientError, apiClient } from "../api/client.ts";

interface NativeSpeechPlugin {
  start(options?: { language?: string }): Promise<{ mode?: string; text?: string }>;
  stop(): Promise<void>;
  addListener(
    eventName: "partial" | "result",
    listenerFunc: (data: { text?: string }) => void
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

const MAX_AUDIO_BYTES = 5 * 1024 * 1024;
const MAX_RECORDING_MS = 30_000;

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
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
}

export function useVoiceRecorder({ themes, onParsed, onPartial }: UseVoiceRecorderOptions) {
  const [status, setStatus] = useState<VoiceRecorderStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [modeLabel, setModeLabel] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const speechRef = useRef<SpeechRecognitionLike | null>(null);
  const nativeListenersRef = useRef<PluginListenerHandle[]>([]);
  const themesRef = useRef(themes);
  themesRef.current = themes;
  const onParsedRef = useRef(onParsed);
  onParsedRef.current = onParsed;
  const onPartialRef = useRef(onPartial);
  onPartialRef.current = onPartial;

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
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    speechRef.current = recognition;
    setModeLabel("Слушаю голос...");
    setStatus("recording");
    setError(null);

    recognition.onresult = (event) => {
      const text = event.results?.[0]?.[0]?.transcript ?? "";
      if (text.trim()) {
        onParsedRef.current(parseTranscriptLocally(text, themesRef.current));
      } else {
        setError("Не удалось расслышать фразу. Попробуй сказать ещё раз.");
      }
      setStatus("idle");
      speechRef.current = null;
    };

    recognition.onerror = (ev) => {
      if (ev?.error === "not-allowed" || ev?.error === "service-not-allowed") {
        setError("Разреши доступ к микрофону в браузере или напиши идею текстом.");
      } else if (ev?.error === "audio-capture") {
        setError("Микрофон недоступен или занят другим приложением.");
      } else if (ev?.error === "network") {
        setError("Для распознавания голоса нужен интернет. Попробуй снова или напиши текстом.");
      } else if (ev?.error !== "aborted") {
        setError("Не расслышал фразу. Попробуй снова или напиши текстом.");
      }
      setStatus("idle");
      speechRef.current = null;
    };

    recognition.onend = () => {
      setStatus((prev) => (prev === "recording" ? "idle" : prev));
      speechRef.current = null;
    };

    try {
      recognition.start();
      return true;
    } catch {
      speechRef.current = null;
      setStatus("idle");
      return false;
    }
  }, []);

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

    if (Capacitor.isNativePlatform()) {
      await cleanupNativeListeners();
      setModeLabel("Слушаю голос...");
      setStatus("recording");

      try {
        const partialHandle = await NativeSpeech.addListener("partial", (data) => {
          const text = typeof data?.text === "string" ? data.text.trim() : "";
          if (text) {
            onPartialRef.current?.(text);
          }
        });
        const resultHandle = await NativeSpeech.addListener("result", (data) => {
          const text = typeof data?.text === "string" ? data.text.trim() : "";
          if (text) {
            onParsedRef.current(parseTranscriptLocally(text, themesRef.current));
          } else {
            setError("Не расслышал фразу. Попробуй сказать ещё раз.");
          }
        });
        const errorHandle = await NativeSpeech.addListener("error", (data) => {
          setError(
            data?.message || "Не удалось распознать голос. Попробуй снова или напиши текстом."
          );
          setStatus("idle");
          void cleanupNativeListeners();
        });
        const endHandle = await NativeSpeech.addListener("end", () => {
          setStatus("idle");
          void cleanupNativeListeners();
        });
        nativeListenersRef.current = [
          partialHandle,
          resultHandle,
          errorHandle,
          endHandle,
        ];

        await NativeSpeech.start({ language: "ru-RU" });
      } catch (err) {
        await cleanupNativeListeners();
        setStatus("idle");
        const message =
          err instanceof Error && err.message
            ? err.message
            : "Не удалось запустить микрофон. Проверь разрешение и напиши идею текстом.";
        setError(message);
      }
      return;
    }

    // Prefer built-in browser Web Speech API on HTTPS for instant zero-config dictation
    if (startWebSpeech()) {
      return;
    }

    const canMediaRecord =
      typeof navigator !== "undefined" &&
      Boolean(navigator.mediaDevices?.getUserMedia) &&
      typeof MediaRecorder !== "undefined";

    if (!canMediaRecord) {
      setError("Голосовой ввод не поддерживается этим браузером. Опиши идею текстом.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      setModeLabel("Запись голоса (до 30 сек)");
      setStatus("recording");

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        const mimeType = recorder.mimeType || "audio/webm";
        const blob = new Blob(chunksRef.current, { type: mimeType });
        cleanupMedia();

        if (blob.size === 0) {
          setStatus("idle");
          setError("Запись пустая. Нажми микрофон и скажи идею игры.");
          return;
        }

        if (blob.size > MAX_AUDIO_BYTES) {
          setStatus("idle");
          setError("Аудио слишком длинное. Запиши короткую фразу до 30 секунд.");
          return;
        }

        setStatus("processing");
        try {
          const parsed = await apiClient.parseVoiceIdea(blob, "idea.webm");
          onParsedRef.current(parsed);
          setStatus("idle");
        } catch (err) {
          setStatus("idle");
          if (err instanceof ApiClientError && err.code === "STT_CONFIG_ERROR") {
            setError("Распознавание речи не поддерживается здесь. Напиши идею текстом.");
          } else if (err instanceof ApiClientError) {
            setError(err.message);
          } else {
            setError("Не удалось распознать голос. Попробуй снова или впиши текстом.");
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
      setError("Нет доступа к микрофону. Разреши микрофон или впиши игру текстом.");
    }
  }, [cleanupMedia, cleanupNativeListeners, startWebSpeech, status]);

  return {
    status,
    error,
    modeLabel,
    clearError: () => setError(null),
    startRecording,
    stopRecording,
  };
}
