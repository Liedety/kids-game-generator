import { useCallback, useEffect, useState } from "react";
import { Check, Copy, QrCode, RefreshCw, X } from "lucide-react";
import QRCode from "qrcode";
import { ApiClientError, apiClient, buildTransferUrl } from "../../api/client.ts";
import { TactileButton } from "../../components/TactileButton.tsx";

export interface TransferQrModalProps {
  open: boolean;
  onClose: () => void;
}

export function TransferQrModal({ open, onClose }: TransferQrModalProps) {
  const [code, setCode] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const loadCode = useCallback(async () => {
    setLoading(true);
    setError(null);
    setCopied(false);
    try {
      const res = await apiClient.createTransferCode();
      setCode(res.code);
      setSecondsLeft(res.ttlSeconds || 300);
      const url = buildTransferUrl(res.code);
      const dataUrl = await QRCode.toDataURL(url, {
        width: 220,
        margin: 2,
        color: { dark: "#1E293B", light: "#FFFFFF" },
      });
      setQrDataUrl(dataUrl);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError("Не удалось создать код переноса.");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      void loadCode();
    }
  }, [open, loadCode]);

  useEffect(() => {
    if (!open || secondsLeft <= 0) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [open, secondsLeft]);

  if (!open) return null;

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const secs = String(secondsLeft % 60).padStart(2, "0");

  const handleCopy = async () => {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard may be blocked in insecure contexts
    }
  };

  return (
    <div className="kg-modal-backdrop" role="dialog" aria-modal="true" aria-label="Вход с другого устройства">
      <div className="kg-modal-card" style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 800, fontSize: "17px" }}>
            <QrCode size={20} color="#4C97FF" />
            <span>Войти с другого устройства</span>
          </div>
          <button
            type="button"
            aria-label="Закрыть"
            onClick={onClose}
            style={{
              background: "transparent",
              border: "none",
              cursor: "pointer",
              color: "#64748B",
              padding: "4px",
            }}
          >
            <X size={20} />
          </button>
        </div>

        <p style={{ margin: 0, fontSize: "13px", color: "#64748B" }}>
          Отсканируй QR-код на телефоне или введи код на экране входа. Код действует 5 минут.
        </p>

        {loading && (
          <div className="kg-alert kg-alert--info" style={{ textAlign: "center" }}>
            Создаём одноразовый код...
          </div>
        )}

        {error && (
          <div className="kg-alert kg-alert--error">{error}</div>
        )}

        {!loading && !error && code && (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "10px" }}>
            {qrDataUrl && (
              <div
                style={{
                  border: "2px solid #D8E1EC",
                  borderRadius: "16px",
                  padding: "8px",
                  backgroundColor: "#FFFFFF",
                }}
              >
                <img
                  src={qrDataUrl}
                  alt="QR-код для переноса профиля"
                  width={200}
                  height={200}
                  style={{ display: "block" }}
                />
              </div>
            )}

            <div
              style={{
                backgroundColor: "#F1F5F9",
                border: "2px solid #D8E1EC",
                borderRadius: "14px",
                padding: "10px 18px",
                fontSize: "24px",
                fontWeight: 800,
                letterSpacing: "4px",
                color: "#1E293B",
              }}
            >
              {code}
            </div>

            <div style={{ fontSize: "13px", fontWeight: 700, color: secondsLeft > 0 ? "#38B764" : "#E54B4B" }}>
              {secondsLeft > 0 ? `Действует ещё ${mins}:${secs}` : "Срок действия кода истёк"}
            </div>
          </div>
        )}

        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          <TactileButton
            variant="neutral"
            onClick={() => void handleCopy()}
            disabled={!code}
            style={{ flex: "1 1 130px" }}
          >
            {copied ? <Check size={16} color="#38B764" /> : <Copy size={16} />}
            <span>{copied ? "Скопировано" : "Скопировать код"}</span>
          </TactileButton>

          <TactileButton
            variant="blue"
            onClick={() => void loadCode()}
            loading={loading}
            style={{ flex: "1 1 130px" }}
          >
            <RefreshCw size={16} />
            <span>Обновить код</span>
          </TactileButton>
        </div>
      </div>
    </div>
  );
}
