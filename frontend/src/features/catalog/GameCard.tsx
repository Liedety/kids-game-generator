import type { CatalogItem } from "@kids-game/shared";
import { Heart, Play } from "lucide-react";
import { Link } from "react-router-dom";
import { LiveCover } from "../../components/LiveCover.tsx";

export interface GameCardProps {
  item: CatalogItem;
}

/** Studio Album row card with 16:9 vector sticker cover. */
export function GameCard({ item }: GameCardProps) {
  return (
    <Link to={`/play/${item.id}`} className="gbc-wide-card">
      <div className="gbc-wide-thumb">
        {item.cover ? (
          <LiveCover
            cover={item.cover}
            heroSprite={item.heroSprite}
            width={128}
            height={72}
            title={item.title}
            className="is-wide"
          />
        ) : null}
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
          <span className="gbc-genre-tag">3 акта</span>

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
