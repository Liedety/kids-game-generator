import type { CatalogItem, GameMode } from "@kids-game/shared";
import { Heart, Play, User } from "lucide-react";
import { Link } from "react-router-dom";
import { SpriteThumb } from "../../components/SpriteThumb.tsx";

const MODE_LABELS: Record<GameMode, string> = {
  platformer: "Платформер",
  topdown: "Бродилка",
  arcade: "Аркада",
};

export interface GameCardProps {
  item: CatalogItem;
}

export function GameCard({ item }: GameCardProps) {
  return (
    <article
      className="kg-card"
      style={{
        padding: 0,
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
      }}
    >
      {/* Roblox-style visual cover banner */}
      <Link
        to={`/play/${item.id}`}
        style={{
          position: "relative",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          height: "126px",
          backgroundColor: item.palette.sky,
          borderBottom: "2px solid #D8E1EC",
          padding: "12px",
        }}
      >
        <span
          className="kg-badge"
          style={{
            position: "absolute",
            top: "8px",
            left: "8px",
            backgroundColor: "#FFFFFF",
          }}
        >
          {MODE_LABELS[item.mode]}
        </span>

        <span
          className="kg-badge"
          style={{
            position: "absolute",
            top: "8px",
            right: "8px",
            backgroundColor: "#FFFFFF",
          }}
        >
          v{item.version}
        </span>

        <SpriteThumb
          spriteId={item.heroSprite}
          color={item.heroColor}
          size={62}
        />

        {/* Ground accent strip */}
        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 0,
            height: "14px",
            backgroundColor: item.palette.ground,
            borderTop: `4px solid ${item.palette.platform}`,
          }}
        />
      </Link>

      {/* Card Body */}
      <div
        style={{
          padding: "12px 14px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          gap: "10px",
          flex: 1,
        }}
      >
        <div>
          <h3 style={{ margin: 0, fontSize: "16px", lineHeight: 1.25 }}>
            <Link to={`/play/${item.id}`}>{item.title}</Link>
          </h3>
          <p
            style={{
              margin: "5px 0 0",
              fontSize: "13px",
              color: "#64748B",
              lineHeight: 1.35,
            }}
          >
            {item.summary}
          </p>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "8px",
            paddingTop: "6px",
            borderTop: "2px solid #F1F5F9",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
              fontSize: "12px",
              fontWeight: 700,
              color: "#64748B",
              minWidth: 0,
            }}
          >
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "4px",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              <User size={13} />
              <span>{item.authorNickname}</span>
            </span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: "3px" }}>
              <Play size={13} color="#4C97FF" />
              <span>{item.playsCount}</span>
            </span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: "3px" }}>
              <Heart
                size={13}
                color="#E54B4B"
                fill={item.likedByMe ? "#E54B4B" : "none"}
              />
              <span>{item.likesCount}</span>
            </span>
          </div>

          <Link to={`/play/${item.id}`} className="kg-btn kg-btn--blue kg-btn--sm">
            <Play size={14} />
            <span>Играть</span>
          </Link>
        </div>
      </div>
    </article>
  );
}
