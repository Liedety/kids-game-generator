import { Trash2, X } from "lucide-react";
import { useAnimatedPresence } from "../hooks/useAnimatedPresence.ts";

export interface ConfirmDeleteModalProps {
  open: boolean;
  title: string;
  deleting: boolean;
  error?: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}

/** Compact Variant 3 Palette C confirmation dialog before deleting a game. */
export function ConfirmDeleteModal({
  open,
  title,
  deleting,
  error,
  onCancel,
  onConfirm,
}: ConfirmDeleteModalProps) {
  const { mounted, closing } = useAnimatedPresence(open, 200);
  if (!mounted) return null;

  return (
    <div
      className={`clay-modal-backdrop ${closing ? "is-closing" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label="Удалить игру"
    >
      <div className={`studio-v3-del-card ${closing ? "is-closing" : ""}`}>
        <div className="studio-v3-del-head">
          <span className="studio-v3-del-icon" aria-hidden="true">
            <Trash2 size={18} strokeWidth={2.4} />
          </span>
          <strong className="studio-v3-del-title">Удалить «{title}»?</strong>
        </div>

        {error && <div className="clay-alert clay-alert--error">{error}</div>}

        <div className="studio-v3-del-actions">
          <button
            type="button"
            className="studio-v3-btn is-neutral"
            disabled={deleting || closing}
            onClick={onCancel}
          >
            <X size={16} strokeWidth={2.5} />
            <span>Отмена</span>
          </button>

          <button
            type="button"
            className="studio-v3-btn is-danger"
            disabled={deleting || closing}
            onClick={onConfirm}
          >
            <Trash2 size={16} strokeWidth={2.4} />
            <span>{deleting ? "..." : "Удалить"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
