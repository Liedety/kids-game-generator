import type { CSSProperties } from "react";
import type { CatalogItem } from "@kids-game/shared";
import { Heart, Play } from "lucide-react";
import { Link } from "react-router-dom";
import { CartridgeCover } from "../../components/CartridgeCover.tsx";
import { LiveCover } from "../../components/LiveCover.tsx";

function CoverArt({ item, wide }: { item: CatalogItem; wide?: boolean }) {
  if (item.cover) {
    return (
      <LiveCover
        cover={item.cover}
        heroSprite={item.heroSprite}
        width={wide ? 128 : 72}
        height={wide ? 80 : 54}
        title={item.title}
        className={wide ? "is-wide" : undefined}
      />
    );
  }
  return (
    <CartridgeCover
      wide={wide}
      mode={item.mode}
      subgenre={item.subgenre}
      heroSprite={item.heroSprite}
      palette={item.palette}
      accentColor={item.accentColor}
      title={item.title}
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

/** Feed "showcase": one big featured game on top, the rest in a swipeable strip below. */
export function FeedShowcase({ items }: { items: CatalogItem[] }) {
  if (items.length === 0) return null;

  const [featured, ...rest] = items;

  return (
    <div className="gbc-showcase">
      <Link to={`/play/${featured.id}`} className="gbc-feature-card" aria-label={`Играть: ${featured.title}`}>
        <div className="gbc-feature-cover">
          <CoverArt item={featured} wide />
        </div>

        <div className="gbc-feature-bar">
          <div className="gbc-feature-text">
            <div className="gbc-feature-title">{featured.title}</div>
            <div className="gbc-feature-meta">
              <span className="gbc-feature-author">{featured.authorNickname}</span>
              <Stats plays={featured.playsCount} likes={featured.likesCount} liked={featured.likedByMe} />
            </div>
          </div>
          <span className="gbc-feature-play" aria-hidden="true">
            <Play size={22} fill="currentColor" />
          </span>
        </div>
      </Link>

      {rest.length > 0 && (
        <div className="gbc-strip" role="list">
          {rest.map((item, idx) => (
            <Link
              key={item.id}
              to={`/play/${item.id}`}
              role="listitem"
              className="gbc-strip-item"
              style={{ "--i": idx } as CSSProperties}
            >
              <div className="gbc-strip-cover">
                <CoverArt item={item} />
              </div>
              <div className="gbc-strip-title">{item.title}</div>
              <Stats plays={item.playsCount} likes={item.likesCount} liked={item.likedByMe} />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
