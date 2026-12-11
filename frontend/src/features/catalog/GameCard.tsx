import type { CatalogItem } from "@kids-game/shared";
import { Heart, Play } from "lucide-react";
import { Link } from "react-router-dom";
import { CartridgeCover } from "../../components/CartridgeCover.tsx";

export interface GameCardProps {
  item: CatalogItem;
}

export function GameCard({ item }: GameCardProps) {
  return (
    <Link to={`/play/${item.id}`} className="gbc-cart-card">
      <div className="gbc-cart-ribs">
        <span style={{ fontSize: "9.5px", fontWeight: 800, color: "var(--gbc-muted)" }}>
          {item.genre}
        </span>
        <span className="gbc-mono" style={{ fontSize: "9.5px", fontWeight: 800, color: "var(--gbc-muted)" }}>
          v{item.version}
        </span>
      </div>

      <div className="gbc-cover-wrap">
        <div className="gbc-cover-frame">
          <CartridgeCover
            subgenre={item.subgenre}
            heroSprite={item.heroSprite}
            palette={item.palette}
            accentColor={item.accentColor}
            title={item.title}
          />
        </div>
      </div>

      <div style={{ padding: "8px 9px 9px", display: "flex", flexDirection: "column", gap: "4px" }}>
        <div
          style={{
            fontWeight: 900,
            fontSize: "13px",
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
            fontSize: "10.5px",
            fontWeight: 700,
            color: "var(--gbc-muted)",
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

          <span className="gbc-mono" style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: "2px" }}>
              <Play size={10} />
              <span>{item.playsCount}</span>
            </span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: "2px" }}>
              <Heart size={10} fill={item.likedByMe ? "currentColor" : "none"} />
              <span>{item.likesCount}</span>
            </span>
          </span>
        </div>
      </div>
    </Link>
  );
}
