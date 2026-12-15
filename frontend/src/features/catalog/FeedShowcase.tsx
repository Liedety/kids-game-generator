import type { CatalogItem } from "@kids-game/shared";
import { ChevronRight, Heart, Play, User } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { LiveCover } from "../../components/LiveCover.tsx";
import { useAuth } from "../auth/AuthContext.tsx";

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
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();

  if (items.length === 0) return null;

  const openAuthorProfile = (authorNickname: string) => {
    const isSelf =
      Boolean(user) &&
      user!.nickname.toLowerCase() === authorNickname.toLowerCase();
    const targetPath = isSelf
      ? "/profile"
      : `/player/${encodeURIComponent(authorNickname)}`;
    if (location.pathname === targetPath) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    navigate(targetPath);
  };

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
              <button
                type="button"
                className="author-link-pill"
                aria-label={`Профиль игрока ${item.authorNickname}`}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  openAuthorProfile(item.authorNickname);
                }}
              >
                <User size={11} strokeWidth={2.5} aria-hidden="true" />
                <span>@{item.authorNickname}</span>
                <ChevronRight
                  size={11}
                  strokeWidth={2.6}
                  className="author-link-chevron"
                  aria-hidden="true"
                />
              </button>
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
