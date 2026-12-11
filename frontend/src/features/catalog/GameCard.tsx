import type { CatalogItem } from "@kids-game/shared";
import { Heart, Play } from "lucide-react";
import { Link } from "react-router-dom";
import { ClayCover, getClayInkColor } from "../../components/ClayCover.tsx";

export interface GameCardProps {
  item: CatalogItem;
}

export function GameCard({ item }: GameCardProps) {
  const ink = getClayInkColor(item.accentColor);

  return (
    <Link
      to={`/play/${item.id}`}
      className="clay-pillow"
      style={{
        backgroundColor: item.accentColor,
        color: ink,
        borderRadius: "24px",
        padding: "14px 12px 12px",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        textAlign: "center",
        gap: "8px",
        transition: "transform 140ms cubic-bezier(0.22, 1, 0.36, 1)",
      }}
    >
      <div style={{ width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "11px", fontWeight: 800, opacity: 0.85 }}>
        <span>{item.genre}</span>
        <span className="clay-mono">v{item.version}</span>
      </div>

      <ClayCover
        coverArt={item.coverArt}
        genre={item.genre}
        accentColor={item.accentColor}
        title={item.title}
        size={96}
      />

      <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: "4px" }}>
        <div
          style={{
            fontWeight: 900,
            fontSize: "14.5px",
            lineHeight: 1.2,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {item.title}
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            fontSize: "11.5px",
            fontWeight: 700,
            opacity: 0.85,
            paddingTop: "4px",
          }}
        >
          <span
            style={{
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              maxWidth: "56%",
            }}
          >
            @{item.authorNickname}
          </span>

          <span className="clay-mono" style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: "3px" }}>
              <Play size={11} />
              <span>{item.playsCount}</span>
            </span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: "3px" }}>
              <Heart size={11} fill={item.likedByMe ? "currentColor" : "none"} />
              <span>{item.likesCount}</span>
            </span>
          </span>
        </div>
      </div>
    </Link>
  );
}
