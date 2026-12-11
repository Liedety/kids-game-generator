import type { CoverArtId } from "@kids-game/shared";
import { Car, Gamepad2, Puzzle, Rocket, Shield, Trophy } from "lucide-react";

const ART_PATHS: Record<CoverArtId, string> = {
  catPizza: "/art/catPizza.webp",
  dino: "/art/dino.webp",
  tower: "/art/tower.webp",
  castle: "/art/castle.webp",
};

/** Picks dark or light ink that preserves crisp contrast on any candy clay tile color. */
export function getClayInkColor(bgHex: string): string {
  const clean = bgHex.replace("#", "");
  if (clean.length !== 6) return "#29212E";
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.56 ? "#29212E" : "#FFF9F2";
}

function GenreEmblem({ genre, size, color }: { genre: string; size: number; color: string }) {
  const lower = genre.toLowerCase();
  if (/гонк|скейт|машин|полёт|космос/.test(lower)) {
    return /космос|полёт/.test(lower) ? <Rocket size={size} color={color} /> : <Car size={size} color={color} />;
  }
  if (/защит|стрел|бой|рыц|замок/.test(lower)) {
    return <Shield size={size} color={color} />;
  }
  if (/головол|башн|лабир|поиск/.test(lower)) {
    return <Puzzle size={size} color={color} />;
  }
  if (/раннер|прыг|обби/.test(lower)) {
    return <Trophy size={size} color={color} />;
  }
  return <Gamepad2 size={size} color={color} />;
}

export interface ClayCoverProps {
  coverArt?: CoverArtId | null;
  genre: string;
  accentColor: string;
  title: string;
  size?: number;
}

/** Renders either a 3D polymer-clay illustration or a sculptural geometric genre badge. */
export function ClayCover({
  coverArt,
  genre,
  accentColor,
  title,
  size = 86,
}: ClayCoverProps) {
  if (coverArt && ART_PATHS[coverArt]) {
    return (
      <img
        src={ART_PATHS[coverArt]}
        alt={title}
        style={{
          width: `${size}px`,
          height: `${size}px`,
          objectFit: "contain",
          borderRadius: "16px",
          display: "block",
        }}
      />
    );
  }

  const ink = getClayInkColor(accentColor);
  return (
    <div
      className="clay-pillow"
      style={{
        width: `${size}px`,
        height: `${size}px`,
        borderRadius: "22px",
        backgroundColor: "rgba(255, 255, 255, 0.24)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <GenreEmblem genre={genre} size={Math.round(size * 0.48)} color={ink} />
    </div>
  );
}
