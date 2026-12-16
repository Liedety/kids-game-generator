import { Award, ChevronRight } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useProgression } from "./ProgressionContext.tsx";

export function ProgressionToast() {
  const { toast, dismissToast } = useProgression();
  const navigate = useNavigate();

  if (!toast) return null;

  return (
    <button
      type="button"
      className={`prog-toast ${toast.kind === "levelup" ? "is-levelup" : ""}`}
      onClick={() => {
        dismissToast();
        navigate("/profile?quests=1");
      }}
      aria-label={`${toast.title} ${toast.subtitle}`}
    >
      <span className="prog-toast-ico" aria-hidden="true">
        <Award size={16} strokeWidth={2.4} />
      </span>
      <span className="prog-toast-copy">
        <span className="prog-toast-title">{toast.title}</span>
        <span className="prog-toast-sub">{toast.subtitle}</span>
      </span>
      <ChevronRight size={15} className="prog-toast-arrow" aria-hidden="true" />
    </button>
  );
}
