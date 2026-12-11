import { useEffect, useState, type FormEvent } from "react";
import { ArrowRight, Dices, KeyRound, QrCode, UserCheck } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  ApiClientError,
  apiClient,
  parseTransferCodeFromSearch,
} from "../../api/client.ts";
import { TactileButton } from "../../components/TactileButton.tsx";
import { useAuth } from "./AuthContext.tsx";

const LOCAL_FALLBACK_NICKNAMES = [
  "КосмоКот42",
  "РоботБип17",
  "БыстрыйЛис88",
  "МагЗвезд12",
  "КапитанБим5",
];

export function AuthScreen() {
  const { user, loginWithSession, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const initialTransferCode = parseTransferCodeFromSearch(location.search) ?? "";

  const [nickname, setNickname] = useState("");
  const [suggestLoading, setSuggestLoading] = useState(false);
  const [submitLoading, setSubmitLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [violations, setViolations] = useState<string[]>([]);
  const [suggestedNicknames, setSuggestedNicknames] = useState<string[]>([]);

  const [showTransferForm, setShowTransferForm] = useState(Boolean(initialTransferCode));
  const [transferCode, setTransferCode] = useState(initialTransferCode);
  const [transferLoading, setTransferLoading] = useState(false);
  const [transferError, setTransferError] = useState<string | null>(null);

  useEffect(() => {
    const codeFromUrl = parseTransferCodeFromSearch(location.search);
    if (codeFromUrl) {
      setShowTransferForm(true);
      setTransferCode(codeFromUrl);
    }
  }, [location.search]);

  const targetAfterLogin =
    (location.state as { from?: string } | null)?.from ?? "/create";

  const handleSuggestNickname = async () => {
    setSuggestLoading(true);
    setAuthError(null);
    setViolations([]);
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

  const submitNickname = async (value: string) => {
    const trimmed = value.trim();
    if (trimmed.length < 3 || trimmed.length > 20) {
      setAuthError("Никнейм должен содержать от 3 до 20 символов.");
      return;
    }

    setSubmitLoading(true);
    setAuthError(null);
    setViolations([]);
    setSuggestedNicknames([]);

    try {
      const session = await apiClient.registerNickname(trimmed);
      loginWithSession(session);
      navigate(targetAfterLogin, { replace: true });
    } catch (err) {
      if (err instanceof ApiClientError) {
        setAuthError(err.message);
        if (err.suggestedNicknames && err.suggestedNicknames.length > 0) {
          setSuggestedNicknames(err.suggestedNicknames);
        }
        if (err.violations && err.violations.length > 0) {
          setViolations(err.violations.map((v) => v.reason));
        }
      } else {
        setAuthError("Не удалось создать профиль. Попробуй ещё раз.");
      }
    } finally {
      setSubmitLoading(false);
    }
  };

  const handleRegisterSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submitNickname(nickname);
  };

  const handleRedeemTransfer = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = transferCode.trim();
    if (cleaned.length < 4) {
      setTransferError("Введи код переноса (минимум 4 символа).");
      return;
    }

    setTransferLoading(true);
    setTransferError(null);
    try {
      const session = await apiClient.redeemTransferCode(cleaned);
      loginWithSession(session);
      navigate("/create", { replace: true });
    } catch (err) {
      if (err instanceof ApiClientError) {
        setTransferError(err.message);
      } else {
        setTransferError("Не удалось активировать код переноса.");
      }
    } finally {
      setTransferLoading(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px", maxWidth: "520px", margin: "0 auto" }}>
      {user && (
        <div className="clay-alert clay-alert--success" style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 800 }}>
            <UserCheck size={17} color="var(--clay-mint)" />
            <span>Ты вошёл как {user.nickname}</span>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
            <TactileButton
              variant="butter"
              size="sm"
              onClick={() => navigate("/create")}
            >
              <span>К созданию игр</span>
              <ArrowRight size={15} />
            </TactileButton>
            <TactileButton variant="neutral" size="sm" onClick={logout}>
              <span>Сменить игрока</span>
            </TactileButton>
          </div>
        </div>
      )}

      <section className="clay-card" style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
        <div>
          <h1 style={{ margin: 0, fontSize: "21px" }}>Вход по никнейму</h1>
          <p style={{ margin: "6px 0 0", fontSize: "13.5px", color: "var(--clay-muted)", fontWeight: 700 }}>
            Без почты и пароля. Не указывай имя, телефон или ссылки.
          </p>
        </div>

        <form
          onSubmit={handleRegisterSubmit}
          style={{ display: "flex", flexDirection: "column", gap: "12px" }}
        >
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <input
              type="text"
              className="clay-input"
              placeholder="Например: КосмоКот42"
              value={nickname}
              minLength={3}
              maxLength={20}
              onChange={(e) => setNickname(e.target.value)}
              style={{ flex: "1 1 200px" }}
              aria-label="Игровой никнейм"
            />
            <TactileButton
              variant="neutral"
              loading={suggestLoading}
              onClick={() => void handleSuggestNickname()}
            >
              <Dices size={16} />
              <span>Придумать ник</span>
            </TactileButton>
          </div>

          {authError && (
            <div className="clay-alert clay-alert--error" style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              <div>{authError}</div>
              {violations.length > 0 && (
                <ul style={{ margin: 0, paddingLeft: "18px", fontSize: "12.5px" }}>
                  {violations.map((reason, idx) => (
                    <li key={idx}>{reason}</li>
                  ))}
                </ul>
              )}
              {suggestedNicknames.length > 0 && (
                <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                  <div style={{ fontSize: "12.5px" }}>Выбери свободный ник:</div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                    {suggestedNicknames.map((alt) => (
                      <button
                        key={alt}
                        type="button"
                        className="clay-chip"
                        onClick={() => {
                          setNickname(alt);
                          void submitNickname(alt);
                        }}
                      >
                        {alt}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <TactileButton
            type="submit"
            variant="butter"
            size="lg"
            fullWidth
            loading={submitLoading}
          >
            <span>Начать создавать игры</span>
            <ArrowRight size={17} />
          </TactileButton>
        </form>
      </section>

      <section className="clay-card" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "10px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 800, fontSize: "14px" }}>
            <QrCode size={18} color="var(--clay-sky)" />
            <span>Перенести профиль по коду</span>
          </div>
          <TactileButton
            variant="neutral"
            size="sm"
            onClick={() => setShowTransferForm((prev) => !prev)}
          >
            {showTransferForm ? "Скрыть" : "Ввести код"}
          </TactileButton>
        </div>

        {showTransferForm && (
          <form
            onSubmit={handleRedeemTransfer}
            style={{ display: "flex", flexDirection: "column", gap: "10px" }}
          >
            <p style={{ margin: 0, fontSize: "12.5px", color: "var(--clay-muted)", fontWeight: 700 }}>
              Введи 5-минутный код переноса из «Профиля» или отсканируй QR-код камерой.
            </p>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <input
                type="text"
                className="clay-input clay-mono"
                placeholder="Код переноса"
                value={transferCode}
                onChange={(e) => setTransferCode(e.target.value.toUpperCase())}
                style={{ flex: "1 1 180px", letterSpacing: "2px", fontWeight: 700 }}
                aria-label="Код переноса"
              />
              <TactileButton
                type="submit"
                variant="butter"
                loading={transferLoading}
              >
                <KeyRound size={15} />
                <span>Войти</span>
              </TactileButton>
            </div>

            {transferError && (
              <div className="clay-alert clay-alert--error">{transferError}</div>
            )}
          </form>
        )}
      </section>
    </div>
  );
}
