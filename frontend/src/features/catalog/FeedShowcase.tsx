import type { CatalogItem } from "@kids-game/shared";
import { Heart, Play } from "lucide-react";
import { Link } from "react-router-dom";
import { LiveCover } from "../../components/LiveCover.tsx";

function PosterCoverArt({ item }: { item: CatalogItem }) {
  if (!item.cover) return null;
  return (
    <LiveCover
      cover={item.cover}
      heroSprite={item.heroSprite}
      width={360}
      height={202}
      title={item.title}
      className="is-wide"
    />
  );
}

function Stats({ plays, likes, liked }: { plays: number; likes: number; liked?: boolean }) {
  return (
    <span className="gbc-card-stats">
      <span className="gbc-card-stat">
        <Play size={11} strokeWidth={2.4} />
        {plays}
      </span>
      <span className="gbc-card-stat">
        <Heart size={11} strokeWidth={2.4} fill={liked ? "currentColor" : "none"} />
        {likes}
      </span>
    </span>
  );
}

/** Variant 2Б ("Постерная лента"): full-width vertical poster cards with title overlay and Play pill. */
export function FeedShowcase({ items }: { items: CatalogItem[] }) {
  if (items.length === 0) return null;

  return (
    <div className="poster-feed-list" role="list">
      {items.map((item) => (
        <Link
          key={item.id}
          to={`/play/${item.id}`}
          role="listitem"
          className="poster-feed-card"
          aria-label={`Играть: ${item.title}`}
        >
          <div className="poster-feed-cover">
            <PosterCoverArt item={item} />
            <div className="poster-feed-grad">
              <div className="poster-feed-title">{item.title}</div>
            </div>
          </div>

          <div className="poster-feed-foot">
            <div className="poster-feed-meta">
              <span className="poster-feed-author">@{item.authorNickname}</span>
              <Stats plays={item.playsCount} likes={item.likesCount} liked={item.likedByMe} />
            </div>
            <span className="poster-feed-play" aria-hidden="true">
              <Play size={13} fill="currentColor" />
              <span>Играть</span>
            </span>
          </div>
        </Link>
      ))}
    </div>
  );
}
