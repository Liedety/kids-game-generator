import { useEffect, useRef, useState } from "react";
import {
  ENEMY_SPRITES,
  GOAL_SPRITES,
  HERO_SPRITES,
  ITEM_SPRITES,
  SAMPLE_GAMES,
  type GameDefinition,
  type GameMode,
} from "@kids-game/shared";
import { Gamepad2, Shapes } from "lucide-react";
import { GameEngine } from "./GameEngine.tsx";
import { drawSprite, type SpriteCategory } from "./SpriteRenderer.ts";

const MODE_LABELS: Record<GameMode, string> = {
  platformer: "Платформер",
  topdown: "Бродилка",
  arcade: "Аркада",
};

interface SpritePreviewProps {
  spriteId: string;
  color?: string;
  size?: number;
  category?: SpriteCategory;
}

function SpritePreviewCanvas({ spriteId, color, size = 44, category }: SpritePreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, size, size);
    drawSprite(ctx, spriteId, {
      x: size / 2,
      y: size / 2,
      size: size * 0.78,
      color,
      facing: { dx: 1, dy: 0 },
      category,
    });
  }, [spriteId, color, size, category]);

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={size}
      style={{ display: "block", width: `${size}px`, height: `${size}px`, flexShrink: 0 }}
    />
  );
}

const SPRITE_GROUPS: Array<{
  title: string;
  category: SpriteCategory;
  ids: readonly string[];
}> = [
  { title: "Герои (8)", category: "hero", ids: HERO_SPRITES },
  { title: "Враги (8)", category: "enemy", ids: ENEMY_SPRITES },
  { title: "Предметы (8)", category: "item", ids: ITEM_SPRITES },
  { title: "Цели (6) и Fallback", category: "goal", ids: [...GOAL_SPRITES, "unknown_fallback"] },
];

export function EngineSandbox() {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [showGallery, setShowGallery] = useState(false);
  const [lastEvent, setLastEvent] = useState<string>("Движок готов");

  const activeGame: GameDefinition = SAMPLE_GAMES[selectedIndex] ?? SAMPLE_GAMES[0];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
      {/* Header card */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "12px",
          backgroundColor: "#FFFFFF",
          border: "2px solid #D8E1EC",
          borderRadius: "18px",
          padding: "14px 18px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <Gamepad2 size={26} color="#4C97FF" />
          <div>
            <h1 style={{ margin: 0, fontSize: "18px", color: "#1E293B" }}>
              Песочница 2D-движка
            </h1>
            <p style={{ margin: 0, fontSize: "13px", color: "#64748B" }}>
              Статус: {lastEvent}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowGallery((prev) => !prev)}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "8px",
            backgroundColor: showGallery ? "#FFAB19" : "#FFFFFF",
            color: showGallery ? "#FFFFFF" : "#1E293B",
            border: "2px solid #1E293B",
            borderBottom: showGallery ? "4px solid #D68800" : "4px solid #CBD5E1",
            borderRadius: "14px",
            padding: "8px 14px",
            fontSize: "14px",
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          <Shapes size={18} />
          <span>{showGallery ? "Скрыть спрайты" : "Галерея спрайтов (30)"}</span>
        </button>
      </div>

      {/* Sprite Gallery */}
      {showGallery && (
        <div
          style={{
            backgroundColor: "#FFFFFF",
            border: "2px solid #D8E1EC",
            borderRadius: "18px",
            padding: "16px",
            display: "flex",
            flexDirection: "column",
            gap: "12px",
          }}
        >
          {SPRITE_GROUPS.map((group) => (
            <div key={group.title}>
              <div
                style={{
                  fontSize: "13px",
                  fontWeight: 700,
                  color: "#64748B",
                  marginBottom: "8px",
                }}
              >
                {group.title}
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fill, minmax(88px, 1fr))",
                  gap: "8px",
                }}
              >
                {group.ids.map((id) => (
                  <div
                    key={id}
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      gap: "4px",
                      padding: "8px 4px",
                      backgroundColor: "#FAFAF7",
                      border: "2px solid #D8E1EC",
                      borderRadius: "12px",
                    }}
                  >
                    <SpritePreviewCanvas spriteId={id} size={46} category={group.category} />
                    <span
                      style={{
                        fontSize: "11px",
                        fontWeight: 700,
                        color: "#1E293B",
                        textAlign: "center",
                        wordBreak: "break-word",
                      }}
                    >
                      {id}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Sample Games Switcher */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
          gap: "10px",
        }}
      >
        {SAMPLE_GAMES.map((game, idx) => {
          const isSelected = idx === selectedIndex;
          return (
            <button
              key={game.title}
              type="button"
              onClick={() => setSelectedIndex(idx)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                textAlign: "left",
                backgroundColor: isSelected ? "#EFF6FF" : "#FFFFFF",
                border: isSelected ? "2px solid #4C97FF" : "2px solid #D8E1EC",
                borderBottom: isSelected ? "4px solid #2F75D8" : "4px solid #CBD5E1",
                borderRadius: "16px",
                padding: "10px 12px",
                cursor: "pointer",
                color: "#1E293B",
              }}
            >
              <SpritePreviewCanvas
                spriteId={game.hero.sprite}
                color={game.hero.color}
                size={46}
                category="hero"
              />
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    fontSize: "11px",
                    fontWeight: 700,
                    color: "#4C97FF",
                    textTransform: "uppercase",
                  }}
                >
                  {MODE_LABELS[game.mode]}
                </div>
                <div
                  style={{
                    fontSize: "14px",
                    fontWeight: 700,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {game.title}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Active Game Engine */}
      <GameEngine
        game={activeGame}
        callbacks={{
          onLevelChange: (lvlIdx, title) =>
            setLastEvent(`Уровень ${lvlIdx + 1}: ${title}`),
          onWin: ({ score }) => setLastEvent(`Победа! Очки: ${score}`),
          onLose: ({ score }) => setLastEvent(`Поражение. Очки: ${score}`),
        }}
      />
    </div>
  );
}
