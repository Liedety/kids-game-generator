import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowRight,
  Check,
  ChevronLeft,
  Delete,
  Dices,
  KeyRound,
  Lock,
  Plus,
  Smartphone,
} from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { ApiClientError, apiClient } from "../../api/client.ts";
import { PixelHero } from "../../components/PixelHero.tsx";
import { prefersReducedMotion } from "../../components/PixelWipe.tsx";
import { FREE_AVATAR_OPTIONS } from "../../constants/avatars.ts";
import { useAuth } from "./AuthContext.tsx";

const LOCAL_FALLBACK_NICKNAMES = [
  "КосмоКот42",
  "РоботБип17",
  "БыстрыйЛис88",
  "ЗвёздныйМаг12",
  "ЛунныйТигр74",
];

type AuthStep = "tiles" | "nick" | "pin" | "code";
type PinIntent = "login" | "register";

function formatTransferInput(raw: string): string {
  const cleaned = raw.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
  if (cleaned.length <= 4) return cleaned;
  return `${cleaned.slice(0, 4)}-${cleaned.slice(4)}`;
}

const KEYPAD_KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "del", "0", "ok"] as const;

/** Two-step Nickname + 4-digit PIN screen with 1-tap saved device account tiles (Variant 1). */
export function AuthScreen() {
  const { user, savedAccounts, activeAvatar, loginWithSession, switchAccount } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const searchParams = new URLSearchParams(location.search);
  const modeParam = searchParams.get("mode");
  const nickParam = searchParams.get("nick")?.trim() ?? "";

  const [step, setStep] = useState<AuthStep>(() => {
    if (nickParam.length >= 3) return "pin";
    if (modeParam === "code") return "code";
    if (modeParam === "new") return "nick";
    return savedAccounts.length > 0 ? "tiles" : "nick";
  });

  const [nickname, setNickname] = useState(() => nickParam);
  const [checkedNickname, setCheckedNickname] = useState(() => nickParam);
  const [transferCode, setTransferCode] = useState("");
  const [pinIntent, setPinIntent] = useState<PinIntent>(() =>
    nickParam ? "login" : "register"
  );
  const [pinInput, setPinInput] = useState("");
  const [heroIdx, setHeroIdx] = useState(() => {
    const found = FREE_AVATAR_OPTIONS.findIndex((a) => a.id === activeAvatar);
    return found >= 0 ? found : 0;
  });

  const [busy, setBusy] = useState(false);
  const [suggestLoading, setSuggestLoading] = useState(false);
  const [hintError, setHintError] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [leavingToProfile, setLeavingToProfile] = useState(false);

  const handleBackToProfile = () => {
    if (leavingToProfile) return;
    if (prefersReducedMotion()) {
      navigate("/profile");
      return;
    }
    setLeavingToProfile(true);
    window.setTimeout(() => {
      navigate("/profile");
    }, 180);
  };

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const nextNick = params.get("nick")?.trim() ?? "";
    const nextMode = params.get("mode");
    if (nextNick.length >= 3) {
      setNickname(nextNick);
      setCheckedNickname(nextNick);
      setPinIntent("login");
      setPinInput("");
      setHintError(null);
      setStep("pin");
    } else if (nextMode === "code") {
      setHintError(null);
      setTransferCode("");
      setStep("code");
    } else if (nextMode === "new") {
      setHintError(null);
      setPinInput("");
      setStep("nick");
    }
  }, [location.search]);

  const targetAfterLogin =
    (location.state as { from?: string } | null)?.from ?? "/create";
  const selectedHero = FREE_AVATAR_OPTIONS[heroIdx % FREE_AVATAR_OPTIONS.length];

  const triggerError = (msg: string) => {
    setHintError(msg);
    setShakeKey((k) => k + 1);
  };

  const handleTilePick = async (userId: string) => {
    setBusy(true);
    setHintError(null);
    const res = await switchAccount(userId);
    setBusy(false);
    if (res.ok) {
      navigate(targetAfterLogin, { replace: true });
      return;
    }
    if (res.nickname) {
      setNickname(res.nickname);
      setCheckedNickname(res.nickname);
      setPinIntent("login");
      setPinInput("");
      setStep("pin");
      triggerError("Введи PIN для входа");
    }
  };

  const handleSuggestNickname = async () => {
    setSuggestLoading(true);
    setHintError(null);
    try {
      const res = await apiClient.suggestNickname();
      setNickname(res.nickname);
    } catch {
      const idx = Math.floor(Math.random() * LOCAL_FALLBACK_NICKNAMES.length);
      setNickname(LOCAL_FALLBACK_NICKNAMES[idx]);
    } finally {
      setSuggestLoading(false);
    }
  };

  const handleNickNext = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = nickname.trim();
    if (trimmed.length < 3 || trimmed.length > 20) {
      triggerError("Ник от 3 до 20 букв");
      return;
    }

    setBusy(true);
    setHintError(null);
    try {
      const res = await apiClient.checkNickname(trimmed);
      if (!res.valid) {
        triggerError(res.message ?? "Выбери другой ник");
        return;
      }
      if (res.exists && !res.allowPinLogin) {
        triggerError("Ник занят. Если это твой профиль — перейди во вкладку «Есть код».");
        return;
      }
      if (res.exists && !res.hasPin) {
        triggerError("Ник занят. Выбери другой");
        return;
      }
      setCheckedNickname(res.nickname);
      setPinIntent(res.exists ? "login" : "register");
      setPinInput("");
      setHintError(null);
      setStep("pin");
    } catch (err) {
      triggerError(
        err instanceof ApiClientError ? err.message : "Нет связи с сервером"
      );
    } finally {
      setBusy(false);
    }
  };

  const submitPin = async (overridePin?: string) => {
    const code = overridePin ?? pinInput;
    if (code.length !== 4 || busy) return;

    setBusy(true);
    setHintError(null);
    try {
      const session =
        pinIntent === "login"
          ? await apiClient.loginWithPin(checkedNickname, code)
          : await apiClient.registerNickname(checkedNickname, code);

      loginWithSession(
        session,
        pinIntent === "register" ? selectedHero.id : undefined
      );
      navigate(targetAfterLogin, { replace: true });
    } catch (err) {
      setPinInput("");
      if (err instanceof ApiClientError) {
        if (err.code === "PIN_LOGIN_DISABLED") {
          setStep("code");
          triggerError("Вход по PIN отключён — введи одноразовый код со старого устройства.");
        } else if (err.code === "NICKNAME_TAKEN") {
          setPinIntent("login");
          triggerError("Ник уже занят — введи его PIN");
        } else {
          triggerError(err.message);
        }
      } else {
        triggerError("Не удалось войти");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleTransferSubmit = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    const cleaned = transferCode.replace(/[\s-]+/g, "");
    if (cleaned.length < 4 || busy) {
      triggerError("Введи 8-значный код переноса");
      return;
    }

    setBusy(true);
    setHintError(null);
    try {
      const session = await apiClient.redeemTransferCode(transferCode);
      loginWithSession(session);
      navigate(targetAfterLogin, { replace: true });
    } catch (err) {
      triggerError(
        err instanceof ApiClientError ? err.message : "Не удалось войти по коду"
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDigit = (digit: string) => {
    if (busy || pinInput.length >= 4) return;
    setHintError(null);
    setPinInput((prev) => (prev.length < 4 ? `${prev}${digit}` : prev));
  };

  const handleBackspace = () => {
    if (busy) return;
    setHintError(null);
    setPinInput((prev) => prev.slice(0, -1));
  };

  useEffect(() => {
    if (step !== "pin") return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key >= "0" && ev.key <= "9") {
        ev.preventDefault();
        handleDigit(ev.key);
      } else if (ev.key === "Backspace") {
        ev.preventDefault();
        handleBackspace();
      } else if (ev.key === "Enter" && pinInput.length === 4) {
        ev.preventDefault();
        void submitPin(pinInput);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  if (step === "tiles") {
    return (
      <div key="step-tiles" className="gbc-auth-page auth-step-enter">
        <div className="gbc-auth-tiles-wrap">
          <div className="gbc-acc-grid">
            {savedAccounts.map((acc) => {
              const isCurrent = user?.id === acc.userId;
              return (
                <button
                  key={acc.userId}
                  type="button"
                  disabled={busy}
                  className={`gbc-acc-tile ${isCurrent ? "is-active" : ""}`}
                  onClick={() => void handleTilePick(acc.userId)}
                >
                  <PixelHero heroId={acc.avatarId} size={54} />
                  <span className="gbc-acc-tile-nick">{acc.nickname}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            className="gbc-auth-primary-btn"
            aria-label="Войти по нику и PIN"
            onClick={() => {
              setHintError(null);
              setPinInput("");
              setStep("nick");
            }}
          >
            <Plus size={19} />
            <KeyRound size={18} />
          </button>
        </div>
      </div>
    );
  }

  if (step === "code") {
    return (
      <form
        key="step-code"
        className={`gbc-auth-page ${leavingToProfile ? "is-leaving-pop" : "auth-step-enter"}`}
        onSubmit={(e) => void handleTransferSubmit(e)}
      >
        <div className="gbc-auth-top">
          {savedAccounts.length > 0 ? (
            <button
              type="button"
              className="clay-icon-btn"
              aria-label="Назад к игрокам"
              onClick={() => {
                setHintError(null);
                setStep("tiles");
              }}
            >
              <ChevronLeft size={18} />
            </button>
          ) : (
            <button
              type="button"
              className="clay-icon-btn"
              aria-label="Назад"
              onClick={handleBackToProfile}
            >
              <ChevronLeft size={18} />
            </button>
          )}
          <span className="gbc-auth-step-tag">Вход</span>
          <span style={{ width: "38px" }} />
        </div>

        <div className="gbc-auth-center">
          <div className="gbc-auth-mode-seg" role="tablist" aria-label="Способ входа">
            <button
              type="button"
              role="tab"
              aria-selected={false}
              className="gbc-sheet-seg-btn"
              onClick={() => {
                setHintError(null);
                setStep("nick");
              }}
            >
              Новый профиль
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={true}
              className="gbc-sheet-seg-btn is-active"
            >
              Есть код
            </button>
          </div>

          <div className="gbc-code-hero-icon" aria-hidden="true">
            <Smartphone size={26} color="var(--gbc-accent)" strokeWidth={2.2} />
          </div>

          <div className="gbc-code-heading">Перенос профиля</div>
          <div className="gbc-code-sub">
            Открой «Игроки → Доступ» на первом устройстве
          </div>

          <div
            key={shakeKey}
            className={`gbc-auth-nick-row ${hintError ? "is-shake" : ""}`}
          >
            <input
              type="text"
              className={`clay-input gbc-code-input gbc-mono ${hintError ? "is-err" : ""}`}
              placeholder="XXXX-XXXX"
              value={transferCode}
              maxLength={12}
              autoCapitalize="characters"
              autoComplete="off"
              autoCorrect="off"
              onChange={(e) => {
                setTransferCode(formatTransferInput(e.target.value));
                if (hintError) setHintError(null);
              }}
              aria-label="Одноразовый код переноса"
            />
          </div>

          <div className="gbc-pin-hint">{hintError ?? ""}</div>
        </div>

        <button
          type="submit"
          className="gbc-auth-primary-btn"
          disabled={busy}
          aria-label="Войти по коду"
        >
          <ArrowRight size={22} />
        </button>
      </form>
    );
  }

  if (step === "nick") {
    return (
      <form
        key="step-nick"
        className={`gbc-auth-page ${leavingToProfile ? "is-leaving-pop" : "auth-step-enter"}`}
        onSubmit={(e) => void handleNickNext(e)}
      >
        <div className="gbc-auth-top">
          {savedAccounts.length > 0 ? (
            <button
              type="button"
              className="clay-icon-btn"
              aria-label="Назад к игрокам"
              onClick={() => {
                setHintError(null);
                setStep("tiles");
              }}
            >
              <ChevronLeft size={18} />
            </button>
          ) : (
            <button
              type="button"
              className="clay-icon-btn"
              aria-label="Назад"
              onClick={handleBackToProfile}
            >
              <ChevronLeft size={18} />
            </button>
          )}
          <span className="gbc-auth-step-tag gbc-mono">1 / 2</span>
          <span style={{ width: "38px" }} />
        </div>

        <div className="gbc-auth-center">
          <div className="gbc-auth-mode-seg" role="tablist" aria-label="Способ входа">
            <button
              type="button"
              role="tab"
              aria-selected={true}
              className="gbc-sheet-seg-btn is-active"
            >
              Новый профиль
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={false}
              className="gbc-sheet-seg-btn"
              onClick={() => {
                setHintError(null);
                setStep("code");
              }}
            >
              Есть код
            </button>
          </div>

          <button
            type="button"
            className="gbc-hero-pedestal is-clickable"
            aria-label="Сменить персонажа"
            onClick={() => setHeroIdx((i) => (i + 1) % FREE_AVATAR_OPTIONS.length)}
          >
            <div key={selectedHero.id} className="profile-avatar-pop">
              <PixelHero heroId={selectedHero.id} size={68} />
            </div>
            <div className="gbc-profile-platform" />
          </button>

          <div
            key={shakeKey}
            className={`gbc-auth-nick-row ${hintError ? "is-shake" : ""}`}
          >
            <input
              type="text"
              className={`clay-input gbc-auth-nick-input ${hintError ? "is-err" : ""}`}
              placeholder="Твой никнейм"
              value={nickname}
              maxLength={20}
              autoComplete="off"
              autoCorrect="off"
              onChange={(e) => {
                setNickname(e.target.value);
                if (hintError) setHintError(null);
              }}
              aria-label="Игровой никнейм"
            />
            <button
              type="button"
              className="gbc-auth-dice-btn"
              aria-label="Придумать ник"
              disabled={suggestLoading || busy}
              onClick={() => void handleSuggestNickname()}
            >
              <Dices size={18} />
            </button>
          </div>

          <div className="gbc-pin-hint">{hintError ?? ""}</div>
        </div>

        <button
          type="submit"
          className="gbc-auth-primary-btn"
          disabled={busy}
          aria-label="Дальше к PIN"
        >
          <ArrowRight size={22} />
        </button>
      </form>
    );
  }

  const pinReady = pinInput.length === 4;

  return (
    <div key="step-pin" className="gbc-auth-page auth-step-enter">
      <div className="gbc-auth-top">
        <button
          type="button"
          className="clay-icon-btn"
          aria-label="Назад к нику"
          disabled={busy}
          onClick={() => {
            setPinInput("");
            setHintError(null);
            setStep("nick");
          }}
        >
          <ChevronLeft size={18} />
        </button>

        <div className="gbc-auth-pin-title">
          <span className="gbc-auth-pin-nick">{checkedNickname}</span>
          <span className="gbc-auth-pin-sub">
            {pinIntent === "login" ? "Введи PIN" : "Придумай PIN"}
          </span>
        </div>

        <span className="gbc-auth-mode-badge" aria-hidden="true">
          {pinIntent === "login" ? <Lock size={17} /> : <KeyRound size={17} />}
        </span>
      </div>

      <div className="gbc-auth-pin-center">
        <div
          key={shakeKey}
          className={`gbc-pin-boxes ${hintError ? "is-shake" : ""}`}
        >
          {[0, 1, 2, 3].map((slotIdx) => {
            const digit = pinInput[slotIdx] ?? "";
            const isNext = !digit && slotIdx === pinInput.length;
            return (
              <div
                key={slotIdx}
                className={`gbc-pin-box gbc-mono ${digit ? "is-filled" : ""} ${pinReady ? "is-ready" : ""} ${isNext ? "is-next" : ""}`}
              >
                {digit || "•"}
              </div>
            );
          })}
        </div>

        <div className="gbc-pin-hint">{hintError ?? ""}</div>
      </div>

      <div className="gbc-keypad">
        {KEYPAD_KEYS.map((key) => {
          if (key === "del") {
            return (
              <button
                key={key}
                type="button"
                className="gbc-key-btn"
                aria-label="Стереть цифру"
                disabled={busy}
                onClick={handleBackspace}
              >
                <Delete size={19} />
              </button>
            );
          }
          if (key === "ok") {
            return (
              <button
                key={key}
                type="button"
                className={`gbc-key-btn ${pinReady ? "is-ok" : "is-muted"}`}
                aria-label="Войти"
                disabled={busy || !pinReady}
                onClick={() => void submitPin()}
              >
                <Check size={21} />
              </button>
            );
          }
          return (
            <button
              key={key}
              type="button"
              className="gbc-key-btn gbc-mono"
              disabled={busy}
              onClick={() => handleDigit(key)}
            >
              {key}
            </button>
          );
        })}
      </div>
    </div>
  );
}
