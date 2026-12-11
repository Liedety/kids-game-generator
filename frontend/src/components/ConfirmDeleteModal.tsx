import { Trash2, X } from "lucide-react";
import { TactileButton } from "./TactileButton.tsx";

export interface ConfirmDeleteModalProps {
  open: boolean;
  title: string;
  deleting: boolean;
  error?: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}

/** Teal Pebble confirmation dialog before permanently deleting a game. */
export function ConfirmDeleteModal({
  open,
  title,
  deleting,
  error,
  onCancel,
  onConfirm,
}: ConfirmDeleteModalProps) {
  if (!open) return null;

  return (
    <div
      className="clay-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Удалить игру"
    >
      <div
        className="clay-modal-card"
        style={{ display: "flex", flexDirection: "column", gap: "14px" }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              fontWeight: 900,
              fontSize: "16px",
            }}
          >
            <Trash2 size={18} color="var(--gbc-danger)" />
            <span>Удалить игру?</span>
          </div>

          <button
            type="button"
            aria-label="Закрыть"
            disabled={deleting}
            onClick={onCancel}
            className="clay-icon-btn"
          >
            <X size={16} />
          </button>
        </div>

        <p
          style={{
            margin: 0,
            fontSize: "13.5px",
            color: "var(--gbc-muted)",
            fontWeight: 700,
            lineHeight: 1.45,
          }}
        >
          Игра «{title}» исчезнет из твоих игр и ленты навсегда.
        </p>

        {error && <div className="clay-alert clay-alert--error">{error}</div>}

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
            gap: "10px",
          }}
        >
          <TactileButton
            variant="neutral"
            disabled={deleting}
            onClick={onCancel}
            style={{ minHeight: "42px" }}
          >
            Отмена
          </TactileButton>

          <TactileButton
            variant="coral"
            loading={deleting}
            onClick={onConfirm}
            style={{ minHeight: "42px" }}
          >
            <Trash2 size={15} />
            <span>{deleting ? "Удаляю..." : "Удалить"}</span>
          </TactileButton>
        </div>
      </div>
    </div>
  );
}
