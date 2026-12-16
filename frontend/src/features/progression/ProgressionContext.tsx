import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type {
  ClaimQuestResponse,
  ProgressionEvent,
  ProgressionSummary,
} from "@kids-game/shared";
import { apiClient } from "../../api/client.ts";
import { playRetroSfx } from "../../engine/retroAudio.ts";
import { useAuth } from "../auth/AuthContext.tsx";

export interface ProgressionToastData {
  id: number;
  title: string;
  subtitle: string;
  kind: "quest" | "levelup";
}

interface ProgressionContextValue {
  progression: ProgressionSummary | null;
  loading: boolean;
  toast: ProgressionToastData | null;
  dismissToast: () => void;
  refreshProgression: () => Promise<void>;
  claimQuest: (questId: string) => Promise<ClaimQuestResponse>;
  notifyProgressionEvent: (ev?: ProgressionEvent | null) => void;
}

const ProgressionContext = createContext<ProgressionContextValue | null>(null);

export function ProgressionProvider({ children }: { children: ReactNode }) {
  const { user, applyCoinsUpdate } = useAuth();
  const [progression, setProgression] = useState<ProgressionSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<ProgressionToastData | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const clearToastTimer = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
  }, []);

  const dismissToast = useCallback(() => {
    clearToastTimer();
    setToast(null);
  }, [clearToastTimer]);

  const showToast = useCallback(
    (data: Omit<ProgressionToastData, "id">) => {
      clearToastTimer();
      setToast({ ...data, id: Date.now() });
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
        toastTimerRef.current = null;
      }, 2800);
    },
    [clearToastTimer]
  );

  useEffect(() => () => clearToastTimer(), [clearToastTimer]);

  const refreshProgression = useCallback(async () => {
    if (!user) {
      setProgression(null);
      return;
    }
    setLoading(true);
    try {
      const res = await apiClient.getProgression();
      setProgression(res);
    } catch {
      // Non-blocking background sync
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!user) {
      setProgression(null);
      dismissToast();
      return;
    }
    void refreshProgression();
  }, [user?.id, refreshProgression, dismissToast]);

  const notifyProgressionEvent = useCallback(
    (ev?: ProgressionEvent | null) => {
      if (!ev) return;
      if (ev.leveledUp && ev.levelBonusCoins > 0) {
        applyCoinsUpdate(ev.totalCoins);
      }
      void refreshProgression();

      if (ev.leveledUp) {
        playRetroSfx("levelClear", false);
        showToast({
          kind: "levelup",
          title: `Новый ранг: ${ev.rankTitle}!`,
          subtitle:
            ev.levelBonusCoins > 0
              ? `+${ev.levelBonusCoins} монет в профиль`
              : `Уровень ${ev.level}`,
        });
      } else if (ev.newlyReadyQuests.length > 0) {
        const q = ev.newlyReadyQuests[0]!;
        playRetroSfx("coin", false);
        showToast({
          kind: "quest",
          title: "Задание выполнено!",
          subtitle: `Забери +${q.rewardXp} XP и +${q.rewardCoins} монет`,
        });
      }
    },
    [applyCoinsUpdate, refreshProgression, showToast]
  );

  const claimQuest = useCallback(
    async (questId: string): Promise<ClaimQuestResponse> => {
      const res = await apiClient.claimQuest(questId);
      setProgression(res.progression);
      applyCoinsUpdate(res.totalCoins);
      playRetroSfx(res.leveledUp ? "levelClear" : "coin", false);
      return res;
    },
    [applyCoinsUpdate]
  );

  return (
    <ProgressionContext.Provider
      value={{
        progression,
        loading,
        toast,
        dismissToast,
        refreshProgression,
        claimQuest,
        notifyProgressionEvent,
      }}
    >
      {children}
    </ProgressionContext.Provider>
  );
}

export function useProgression(): ProgressionContextValue {
  const ctx = useContext(ProgressionContext);
  if (!ctx) {
    throw new Error("useProgression must be used within ProgressionProvider");
  }
  return ctx;
}
