import { useEffect, useRef } from "react";
import { drawSprite, type SpriteCategory } from "../engine/SpriteRenderer.ts";

export interface SpriteThumbProps {
  spriteId: string;
  color?: string;
  size?: number;
  category?: SpriteCategory;
}

export function SpriteThumb({
  spriteId,
  color,
  size = 44,
  category = "hero",
}: SpriteThumbProps) {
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
