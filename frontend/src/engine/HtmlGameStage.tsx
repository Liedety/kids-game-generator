import { useEffect, useMemo, useRef, useState } from "react";
import type { GameDefinition } from "@kids-game/shared";
import {
  AlertCircle,
  Maximize2,
  Minimize2,
  RefreshCw,
  RotateCcw,
  Volume2,
  VolumeX,
  Wrench,
} from "lucide-react";
import { TactileButton } from "../components/TactileButton.tsx";

const CSP_META =
  '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data: blob:; media-src data: blob:;">';

const GAMEKIT_INJECT = `
${CSP_META}
<style data-igrodel-base>
  html, body {
    margin: 0;
    padding: 0;
    width: 100%;
    height: 100%;
    overflow: hidden;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
  }
  canvas {
    touch-action: none;
  }
</style>
<script data-igrodel-sdk>
(function() {
  var muted = false;
  var ac = null;
  function ensureAc() {
    if (muted) return null;
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      if (!ac) ac = new Ctx();
      if (ac.state === "suspended") ac.resume();
      return ac;
    } catch (e) {
      return null;
    }
  }
  function tone(freq, endFreq, dur, type, vol) {
    var ctx = ensureAc();
    if (!ctx) return;
    try {
      var now = ctx.currentTime;
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = type || "triangle";
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq && endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + dur);
      }
      gain.gain.setValueAtTime(vol || 0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur);
    } catch (e) {}
  }
  window.GameKit = {
    sfx: function(name) {
      if (name === "jump") tone(280, 560, 0.14, "sine", 0.14);
      else if (name === "coin") tone(660, 990, 0.16, "triangle", 0.13);
      else if (name === "pop") tone(420, 620, 0.09, "sine", 0.12);
      else if (name === "hit") tone(220, 95, 0.18, "sawtooth", 0.12);
      else if (name === "win") { tone(523, 659, 0.14, "triangle", 0.14); setTimeout(function(){ tone(784, 1046, 0.22, "triangle", 0.14); }, 110); }
      else if (name === "lose") tone(260, 110, 0.3, "sawtooth", 0.13);
      else tone(480, 520, 0.06, "sine", 0.09);
    },
    reportScore: function(score) {
      try {
        window.parent.postMessage({ source: "igrodel-game", type: "score", score: Number(score) || 0 }, "*");
      } catch (e) {}
    },
    setMuted: function(flag) {
      muted = Boolean(flag);
    }
  };
  window.addEventListener("message", function(ev) {
    if (ev && ev.data && ev.data.source === "igrodel-host" && ev.data.type === "mute") {
      muted = Boolean(ev.data.muted);
    }
  });
  window.addEventListener("error", function(ev) {
    try {
      window.parent.postMessage({ source: "igrodel-game", type: "error", message: (ev && ev.message) || "Ошибка скрипта" }, "*");
    } catch (e) {}
  });
  window.addEventListener("unhandledrejection", function(ev) {
    try {
      var msg = ev && ev.reason ? (ev.reason.message || String(ev.reason)) : "Ошибка выполнения";
      window.parent.postMessage({ source: "igrodel-game", type: "error", message: msg }, "*");
    } catch (e) {}
  });
})();
</script>`;

/** Injects CSP, touch-safe viewport styles, and the GameKit audio/error bridge into game HTML. */
export function buildSandboxedGameDoc(htmlCode: string): string {
  const source = htmlCode.trim();
  if (/<head\b[^>]*>/i.test(source)) {
    return source.replace(/<head\b[^>]*>/i, (tag) => `${tag}\n${GAMEKIT_INJECT}`);
  }
  if (/<html\b[^>]*>/i.test(source)) {
    return source.replace(/<html\b[^>]*>/i, (tag) => `${tag}\n<head>${GAMEKIT_INJECT}</head>`);
  }
  return `<!doctype html><html lang="ru"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />${GAMEKIT_INJECT}</head><body>${source}</body></html>`;
}

export interface HtmlGameStageProps {
  game: GameDefinition;
  onFixWithAi?: (errorMessage: string) => void;
  fixing?: boolean;
}

export function HtmlGameStage({
  game,
  onFixWithAi,
  fixing = false,
}: HtmlGameStageProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [runKey, setRunKey] = useState(0);
  const [muted, setMuted] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [liveScore, setLiveScore] = useState<number | null>(null);
  const [runtimeError, setRuntimeError] = useState<string | null>(null);

  const srcDoc = useMemo(() => buildSandboxedGameDoc(game.htmlCode), [game.htmlCode]);

  useEffect(() => {
    setRuntimeError(null);
    setLiveScore(null);
  }, [game.htmlCode, runKey]);

  const syncMuteToFrame = (nextMuted: boolean) => {
    try {
      iframeRef.current?.contentWindow?.postMessage(
        { source: "igrodel-host", type: "mute", muted: nextMuted },
        "*"
      );
    } catch {
      // Ignore postMessage errors if iframe is unmounted
    }
  };

  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      if (!iframeRef.current || ev.source !== iframeRef.current.contentWindow) {
        return;
      }
      const data = ev.data as {
        source?: string;
        type?: string;
        score?: number;
        message?: string;
      } | null;
      if (!data || data.source !== "igrodel-game") return;

      if (data.type === "score" && typeof data.score === "number" && Number.isFinite(data.score)) {
        setLiveScore(Math.max(0, Math.floor(data.score)));
      } else if (data.type === "error") {
        setRuntimeError(data.message || "В игре произошёл сбой");
      }
    };

    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  const handleRestart = () => {
    setRuntimeError(null);
    setLiveScore(null);
    setRunKey((prev) => prev + 1);
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    syncMuteToFrame(next);
  };

  const controlsBar = (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: "8px",
        flexWrap: "wrap",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
        <TactileButton variant="neutral" size="sm" onClick={handleRestart}>
          <RotateCcw size={14} />
          <span>Заново</span>
        </TactileButton>

        <TactileButton
          variant={muted ? "neutral" : "butter"}
          size="sm"
          onClick={handleToggleMute}
          aria-label={muted ? "Включить звук" : "Выключить звук"}
        >
          {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
          <span>{muted ? "Тихо" : "Звук"}</span>
        </TactileButton>

        {liveScore !== null && (
          <span className="clay-pill clay-pill--sm clay-mono">Очки: {liveScore}</span>
        )}
      </div>

      <TactileButton
        variant="neutral"
        size="sm"
        onClick={() => setFullscreen((prev) => !prev)}
        aria-label={fullscreen ? "Свернуть экран" : "Во весь экран"}
      >
        {fullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
        <span>{fullscreen ? "Свернуть" : "Во весь экран"}</span>
      </TactileButton>
    </div>
  );

  const stageElement = (
    <div
      className="clay-stage-frame"
      style={fullscreen ? { height: "100%", flex: 1 } : undefined}
    >
      <iframe
        ref={iframeRef}
        key={runKey}
        title={game.title}
        sandbox="allow-scripts"
        srcDoc={srcDoc}
        onLoad={() => syncMuteToFrame(muted)}
        style={{
          width: "100%",
          height: "100%",
          border: "none",
          display: "block",
          backgroundColor: game.accentColor,
        }}
      />

      {runtimeError && (
        <div
          style={{
            position: "absolute",
            inset: "12px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: "rgba(32, 28, 38, 0.88)",
            borderRadius: "20px",
            padding: "16px",
          }}
        >
          <div
            className="clay-card"
            style={{
              maxWidth: "340px",
              display: "flex",
              flexDirection: "column",
              gap: "10px",
              textAlign: "center",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "8px", fontWeight: 800 }}>
              <AlertCircle size={18} color="var(--clay-coral)" />
              <span>Ой, игра споткнулась</span>
            </div>
            <div style={{ fontSize: "12px", color: "var(--clay-muted)", wordBreak: "break-word" }}>
              {runtimeError}
            </div>
            <div style={{ display: "flex", gap: "8px", justifyContent: "center", flexWrap: "wrap" }}>
              <TactileButton variant="mint" size="sm" onClick={handleRestart}>
                <RefreshCw size={14} />
                <span>Перезапустить</span>
              </TactileButton>
              {onFixWithAi && (
                <TactileButton
                  variant="coral"
                  size="sm"
                  loading={fixing}
                  onClick={() => onFixWithAi(runtimeError)}
                >
                  <Wrench size={14} />
                  <span>{fixing ? "Чиним..." : "Починить с ИИ"}</span>
                </TactileButton>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );

  if (fullscreen) {
    return (
      <div className="clay-stage-fullscreen">
        {controlsBar}
        {stageElement}
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
      {stageElement}
      {controlsBar}
      <div style={{ fontSize: "12.5px", color: "var(--clay-muted)", fontWeight: 700, paddingLeft: "4px" }}>
        {game.controlsHint}
      </div>
    </div>
  );
}
