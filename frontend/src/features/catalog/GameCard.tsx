import type { CatalogItem } from "@kids-game/shared";
import { Heart, Play } from "lucide-react";
import { Link } from "react-router-dom";
import { CartridgeCover } from "../../components/CartridgeCover.tsx";

export interface GameCardProps {
  item: CatalogItem;
}

/** Wide horizontal Game Boy cartridge row card (Variant 3). */
export function GameCard({ item }: GameCardProps) {
  const modeLabel = (item.mode as string) === "shooter" ? "Шутер" : "Платформер";

  return (
    <Link to={`/play/${item.id}`} className="gbc-wide-card">
      <div className="gbc-wide-thumb">
        <CartridgeCover
          mode={item.mode}
          subgenre={item.subgenre}
          heroSprite={item.heroSprite}
          palette={item.palette}
          accentColor={item.accentColor}
          title={item.title}
        />
      </div>

      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "4px" }}>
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
            gap: "7px",
            fontSize: "11px",
            fontWeight: 700,
            color: "var(--gbc-muted)",
            minWidth: 0,
          }}
        >
          <span className="gbc-genre-tag">{modeLabel}</span>

          <span
            style={{
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              minWidth: 0,
            }}
          >
            @{item.authorNickname}
          </span>

          <span
            className="gbc-mono"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "3px",
              flexShrink: 0,
            }}
          >
            <Play size={10} />
            <span>{item.playsCount}</span>
          </span>

          <span
            className="gbc-mono"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "3px",
              flexShrink: 0,
            }}
          >
            <Heart size={11} fill={item.likedByMe ? "currentColor" : "none"} />
            <span>{item.likesCount}</span>
          </span>
        </div>
      </div>

      <span className="gbc-round-play" aria-hidden="true">
        <Play size={16} fill="currentColor" />
      </span>
    </Link>
  );
}
