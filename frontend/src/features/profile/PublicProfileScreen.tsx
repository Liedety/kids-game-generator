import { useCallback, useEffect, useState } from "react";
import { formatCoinMultiplier, type PublicProfileResponse } from "@kids-game/shared";
import {
  ArrowLeft,
  Award,
  Coins,
  Gamepad2,
  Heart,
  RefreshCw,
  Trophy,
  User,
} from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { ApiClientError, apiClient } from "../../api/client.ts";
import { PixelHero } from "../../components/PixelHero.tsx";
import { TactileButton } from "../../components/TactileButton.tsx";
import { AVATAR_OPTIONS } from "../../constants/avatars.ts";
import { useAuth } from "../auth/AuthContext.tsx";
import { FeedShowcase } from "../catalog/FeedShowcase.tsx";

function pluralizeGames(count: number): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return "игра";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "игры";
  return "игр";
}

/** Public player profile screen opened by tapping any @author badge in Feed or Game Poster. */
export function PublicProfileScreen() {
  const { nickname: rawNickname = "" } = useParams<{ nickname: string }>();
  const nickname = decodeURIComponent(rawNickname).trim();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [data, setData] = useState<PublicProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadProfile = useCallback(async () => {
    if (!nickname) {
      setError("Профиль игрока не найден.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.getPlayerProfile(nickname);
      setData(res);
    } catch (err) {
      const message =
        err instanceof ApiClientError
          ? err.message
          : "Не удалось загрузить профиль игрока.";
      setError(message);
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [nickname]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate("/games");
    }
  };

  const isOwnProfile = Boolean(
    user &&
      data &&
      user.nickname.toLowerCase() === data.player.nickname.toLowerCase()
  );

  const heroOption = data
    ? (AVATAR_OPTIONS.find((item) => item.id === data.player.avatarId) ??
      AVATAR_OPTIONS[0]!)
    : AVATAR_OPTIONS[0]!;

  return (
    <div className="gbc-profile-page public-profile-page">
      <div className="gbc-profile-top">
        <button
          type="button"
          className="clay-icon-btn"
          aria-label="Назад"
          onClick={handleBack}
        >
          <ArrowLeft size={17} />
        </button>

        {isOwnProfile ? (
          <button
            type="button"
            className="author-own-pill"
            onClick={() => navigate("/profile")}
          >
            <User size={14} strokeWidth={2.4} />
            <span>Мой профиль</span>
          </button>
        ) : (
          <span />
        )}
      </div>

      {loading ? (
        <div className="gbc-profile-center public-profile-state">
          <div className="gbc-hero-pedestal">
            <PixelHero heroId="unicorn" size={76} />
            <div className="studio-hero-podium" />
          </div>
          <p className="gbc-muted" style={{ marginTop: "8px", fontSize: "14px", fontWeight: 700 }}>
            Открываем профиль @{nickname}...
          </p>
        </div>
      ) : error || !data ? (
        <div className="gbc-profile-center public-profile-state">
          <div className="clay-empty public-profile-empty">
            <p style={{ margin: "0 0 12px", fontWeight: 800 }}>
              {error ?? "Профиль игрока не найден."}
            </p>
            <div style={{ display: "flex", gap: "8px", justifyContent: "center" }}>
              <TactileButton variant="neutral" onClick={() => void loadProfile()}>
                <RefreshCw size={15} />
                <span>Повторить</span>
              </TactileButton>
              <TactileButton variant="butter" onClick={() => navigate("/games")}>
                <span>В ленту</span>
              </TactileButton>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="public-profile-hero-card">
            <div className="gbc-hero-pedestal">
              <PixelHero heroId={data.player.avatarId} size={86} />
              <div className="studio-hero-podium" />
            </div>

            <div className="public-profile-hero-tags">
              <span className="prog-lvl-badge">
                <Award size={11} strokeWidth={2.5} />
                <span>
                  Ур. {data.player.level ?? 1} · {data.player.rankTitle ?? "Новичок"}
                </span>
              </span>
              <span className="public-profile-hero-tag">{heroOption.name}</span>
              {heroOption.coinMultiplier > 1 && (
                <span className="profile-bonus-pill is-active">
                  <Coins size={11} strokeWidth={2.5} />
                  <span>{formatCoinMultiplier(heroOption.coinMultiplier)} монет</span>
                </span>
              )}
            </div>
            <h1 className="public-profile-nick">@{data.player.nickname}</h1>

            <div className="public-profile-stats">
              <span className="public-profile-stat">
                <Gamepad2 size={14} strokeWidth={2.3} />
                <strong className="gbc-mono">{data.player.gamesCount}</strong>
                <span>{pluralizeGames(data.player.gamesCount)}</span>
              </span>
              <span className="public-profile-stat-dot" aria-hidden="true" />
              <span className="public-profile-stat">
                <Heart size={14} strokeWidth={2.3} fill="var(--gbc-accent)" color="var(--gbc-accent)" />
                <strong className="gbc-mono">{data.player.totalLikes}</strong>
                <span>лайков</span>
              </span>
              <span className="public-profile-stat-dot" aria-hidden="true" />
              <span className="public-profile-stat" title="Открыто персонажей в профиле">
                <Trophy size={14} strokeWidth={2.3} />
                <strong className="gbc-mono">
                  {data.player.unlockedCount}/{AVATAR_OPTIONS.length}
                </strong>
                <span>героев</span>
              </span>
            </div>
          </div>

          <section className="public-profile-games" aria-label="Игры игрока">
            <div className="public-profile-section-head">
              <h2 className="public-profile-section-title">Опубликованные игры</h2>
              <span className="public-profile-count-pill gbc-mono">
                {data.games.length}
              </span>
            </div>

            {data.games.length === 0 ? (
              <div className="clay-empty public-profile-empty">
                <p style={{ margin: 0, fontWeight: 700 }}>
                  Игрок пока не опубликовал игры в ленту.
                </p>
              </div>
            ) : (
              <FeedShowcase items={data.games} />
            )}
          </section>
        </>
      )}
    </div>
  );
}
