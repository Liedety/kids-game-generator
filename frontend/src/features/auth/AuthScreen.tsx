import { useEffect, useState, type FormEvent } from "react";
import { ArrowRight, KeyRound, QrCode, Sparkles, UserCheck } from "lucide-react";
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
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      {user && (
        <div className="kg-alert kg-alert--success" style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 700 }}>
            <UserCheck size={18} color="#268C48" />
            <span>Ты уже вошёл как {user.nickname}</span>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
            <TactileButton
              variant="emerald"
              size="sm"
              onClick={() => navigate("/create")}
            >
              <span>К созданию игр</span>
              <ArrowRight size={16} />
            </TactileButton>
            <TactileButton variant="neutral" size="sm" onClick={logout}>
              <span>Сменить игрока</span>
            </TactileButton>
          </div>
        </div>
      )}

      {/* 1-Step Nickname Card */}
      <section className="kg-card" style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
        <div>
          <h1 style={{ margin: 0, fontSize: "22px" }}>Добро пожаловать!</h1>
          <p style={{ margin: "6px 0 0", fontSize: "14px", color: "#64748B" }}>
            Придумай игровой никнейм без почты и пароля. Не указывай имя, телефон или ссылки.
          </p>
        </div>

        <form
          onSubmit={handleRegisterSubmit}
          style={{ display: "flex", flexDirection: "column", gap: "12px" }}
        >
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <input
              type="text"
              className="kg-input"
              placeholder="Например: КосмоКот42"
              value={nickname}
              minLength={3}
              maxLength={20}
              onChange={(e) => setNickname(e.target.value)}
              style={{ flex: "1 1 200px" }}
              aria-label="Игровой никнейм"
            />
            <TactileButton
              variant="amber"
              loading={suggestLoading}
              onClick={() => void handleSuggestNickname()}
            >
              <Sparkles size={17} />
              <span>Придумать ник</span>
            </TactileButton>
          </div>

          {authError && (
            <div className="kg-alert kg-alert--error" style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              <div style={{ fontWeight: 700 }}>{authError}</div>
              {violations.length > 0 && (
                <ul style={{ margin: 0, paddingLeft: "18px", fontSize: "13px" }}>
                  {violations.map((reason, idx) => (
                    <li key={idx}>{reason}</li>
                  ))}
                </ul>
              )}
              {suggestedNicknames.length > 0 && (
                <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                  <div style={{ fontSize: "13px", fontWeight: 700 }}>
                    Выбери свободный ник:
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                    {suggestedNicknames.map((alt) => (
                      <button
                        key={alt}
                        type="button"
                        className="kg-chip"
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
            variant="blue"
            size="lg"
            fullWidth
            loading={submitLoading}
          >
            <span>Начать создавать игры</span>
            <ArrowRight size={18} />
          </TactileButton>
        </form>
      </section>

      {/* Transfer Code Card */}
      <section className="kg-card" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "10px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 700 }}>
            <QrCode size={20} color="#4C97FF" />
            <span>Уже есть профиль на другом устройстве?</span>
          </div>
          <TactileButton
            variant="neutral"
            size="sm"
            onClick={() => setShowTransferForm((prev) => !prev)}
          >
            {showTransferForm ? "Скрыть" : "Войти по коду"}
          </TactileButton>
        </div>

        {showTransferForm && (
          <form
            onSubmit={handleRedeemTransfer}
            style={{ display: "flex", flexDirection: "column", gap: "10px" }}
          >
            <p style={{ margin: 0, fontSize: "13px", color: "#64748B" }}>
              Введи 5-минутный код переноса из раздела «Профиль» или отсканируй QR-код камерой.
            </p>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <input
                type="text"
                className="kg-input"
                placeholder="Код переноса"
                value={transferCode}
                onChange={(e) => setTransferCode(e.target.value.toUpperCase())}
                style={{ flex: "1 1 180px", letterSpacing: "2px", fontWeight: 700 }}
                aria-label="Код переноса"
              />
              <TactileButton
                type="submit"
                variant="emerald"
                loading={transferLoading}
              >
                <KeyRound size={17} />
                <span>Войти по коду</span>
              </TactileButton>
            </div>

            {transferError && (
              <div className="kg-alert kg-alert--error">{transferError}</div>
            )}
          </form>
        )}
      </section>
    </div>
  );
}
