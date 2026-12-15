import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  DEFAULT_UNLOCKED_AVATARS,
  type AuthSessionResponse,
  type HeroSpriteId,
  type PurchaseAvatarResponse,
  type UserProfile,
} from "@kids-game/shared";
import { ApiClientError, apiClient, getAuthToken, setAuthToken } from "../../api/client.ts";
import { readSelectedHero } from "../../constants/avatars.ts";
import {
  loadSavedAccounts,
  persistSelectedHero,
  removeSavedAccountById,
  updateSavedAccountAvatar,
  upsertSavedAccount,
  type SavedDeviceAccount,
} from "./savedAccounts.ts";

export type SwitchAccountResult =
  | { ok: true }
  | { ok: false; nickname: string };

interface AuthContextValue {
  user: UserProfile | null;
  coins: number;
  unlockedAvatars: readonly HeroSpriteId[];
  allowPinLogin: boolean;
  loading: boolean;
  savedAccounts: SavedDeviceAccount[];
  activeAvatar: HeroSpriteId;
  loginWithSession: (session: AuthSessionResponse, preferredAvatar?: HeroSpriteId) => void;
  switchAccount: (userId: string) => Promise<SwitchAccountResult>;
  updateAvatar: (heroId: HeroSpriteId) => void;
  applyCoinsUpdate: (totalCoins: number) => void;
  purchaseAvatar: (avatarId: HeroSpriteId) => Promise<PurchaseAvatarResponse>;
  updateAllowPinLogin: (allow: boolean) => Promise<boolean>;
  removeSavedAccount: (userId: string) => Promise<void>;
  deleteCurrentAccount: (pin: string) => Promise<void>;
  logout: () => void;
  refreshMe: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function resolveUnlockedAvatar(
  desired: HeroSpriteId,
  unlocked?: readonly HeroSpriteId[]
): HeroSpriteId {
  const allowed = unlocked && unlocked.length > 0 ? unlocked : DEFAULT_UNLOCKED_AVATARS;
  return allowed.includes(desired) ? desired : "unicorn";
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(() => Boolean(getAuthToken()));
  const [savedAccounts, setSavedAccounts] = useState<SavedDeviceAccount[]>(() =>
    loadSavedAccounts()
  );
  const [activeAvatar, setActiveAvatar] = useState<HeroSpriteId>(() =>
    resolveUnlockedAvatar(readSelectedHero())
  );

  const coins = user?.coins ?? 0;
  const unlockedAvatars = user?.unlockedAvatars ?? DEFAULT_UNLOCKED_AVATARS;
  const allowPinLogin = Boolean(user?.allowPinLogin);

  const refreshMe = useCallback(async () => {
    const token = getAuthToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const res = await apiClient.getMe();
      setUser(res.user);
      const currentSaved = loadSavedAccounts();
      const matched = currentSaved.find((a) => a.userId === res.user.id);
      const rawAvatar =
        res.user.avatarId ?? matched?.avatarId ?? readSelectedHero();
      const avatarId = resolveUnlockedAvatar(rawAvatar, res.user.unlockedAvatars);
      persistSelectedHero(avatarId);
      setActiveAvatar(avatarId);
      setSavedAccounts(
        upsertSavedAccount({
          userId: res.user.id,
          nickname: res.user.nickname,
          token,
          avatarId,
        })
      );
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        setAuthToken(null);
        setUser(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshMe();
  }, [refreshMe]);

  const loginWithSession = useCallback(
    (session: AuthSessionResponse, preferredAvatar?: HeroSpriteId) => {
      setAuthToken(session.token);
      const currentSaved = loadSavedAccounts();
      const existing = currentSaved.find((a) => a.userId === session.user.id);
      const rawAvatar =
        preferredAvatar ??
        session.user.avatarId ??
        existing?.avatarId ??
        readSelectedHero();
      const avatarId = resolveUnlockedAvatar(rawAvatar, session.user.unlockedAvatars);
      persistSelectedHero(avatarId);
      setActiveAvatar(avatarId);
      setSavedAccounts(
        upsertSavedAccount({
          userId: session.user.id,
          nickname: session.user.nickname,
          token: session.token,
          avatarId,
        })
      );
      setUser({ ...session.user, avatarId });
      setLoading(false);
      if (avatarId !== (session.user.avatarId ?? "unicorn")) {
        void apiClient.updateMyAvatar(avatarId).catch(() => {});
      }
    },
    []
  );

  const switchAccount = useCallback(
    async (userId: string): Promise<SwitchAccountResult> => {
      const target = loadSavedAccounts().find((a) => a.userId === userId);
      if (!target) {
        return { ok: false, nickname: "" };
      }

      setAuthToken(target.token);
      const fallbackAvatar = resolveUnlockedAvatar(target.avatarId);
      persistSelectedHero(fallbackAvatar);
      setActiveAvatar(fallbackAvatar);
      setUser({
        id: target.userId,
        nickname: target.nickname,
        createdAt: target.lastUsedAt,
        coins: 0,
        unlockedAvatars: [...DEFAULT_UNLOCKED_AVATARS],
      });

      try {
        const res = await apiClient.getMe();
        setUser(res.user);
        const resolvedAvatar = resolveUnlockedAvatar(
          res.user.avatarId ?? target.avatarId,
          res.user.unlockedAvatars
        );
        persistSelectedHero(resolvedAvatar);
        setActiveAvatar(resolvedAvatar);
        setSavedAccounts(
          upsertSavedAccount({
            userId: res.user.id,
            nickname: res.user.nickname,
            token: target.token,
            avatarId: resolvedAvatar,
          })
        );
        return { ok: true };
      } catch (err) {
        if (err instanceof ApiClientError && err.status === 401) {
          setSavedAccounts(removeSavedAccountById(userId));
          setAuthToken(null);
          setUser(null);
          return { ok: false, nickname: target.nickname };
        }
        return { ok: true };
      }
    },
    []
  );

  const updateAvatar = useCallback(
    (heroId: HeroSpriteId) => {
      persistSelectedHero(heroId);
      setActiveAvatar(heroId);
      if (user) {
        setUser((prev) => (prev ? { ...prev, avatarId: heroId } : prev));
        setSavedAccounts(updateSavedAccountAvatar(user.id, heroId));
        void apiClient.updateMyAvatar(heroId).catch(() => {});
      }
    },
    [user]
  );

  const applyCoinsUpdate = useCallback((totalCoins: number) => {
    const safeCoins = Math.max(0, Math.floor(totalCoins));
    setUser((prev) => (prev ? { ...prev, coins: safeCoins } : prev));
  }, []);

  const purchaseAvatar = useCallback(
    async (avatarId: HeroSpriteId): Promise<PurchaseAvatarResponse> => {
      const res = await apiClient.purchaseAvatar(avatarId);
      setUser((prev) =>
        prev
          ? {
              ...prev,
              coins: res.coins,
              unlockedAvatars: res.unlockedAvatars,
            }
          : prev
      );
      updateAvatar(avatarId);
      return res;
    },
    [updateAvatar]
  );

  const updateAllowPinLogin = useCallback(
    async (allow: boolean): Promise<boolean> => {
      const res = await apiClient.updateSecuritySettings(allow);
      setUser((prev) =>
        prev ? { ...prev, allowPinLogin: res.allowPinLogin } : prev
      );
      return res.allowPinLogin;
    },
    []
  );

  const removeSavedAccount = useCallback(
    async (userId: string) => {
      const updated = removeSavedAccountById(userId);
      setSavedAccounts(updated);
      if (user?.id === userId) {
        if (updated.length > 0) {
          await switchAccount(updated[0].userId);
        } else {
          setAuthToken(null);
          setUser(null);
        }
      }
    },
    [user, switchAccount]
  );

  const deleteCurrentAccount = useCallback(
    async (pin: string) => {
      if (!user) return;
      const targetId = user.id;
      await apiClient.deleteAccount(pin);
      await removeSavedAccount(targetId);
    },
    [user, removeSavedAccount]
  );

  const logout = useCallback(() => {
    setAuthToken(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        coins,
        unlockedAvatars,
        allowPinLogin,
        loading,
        savedAccounts,
        activeAvatar,
        loginWithSession,
        switchAccount,
        updateAvatar,
        applyCoinsUpdate,
        purchaseAvatar,
        updateAllowPinLogin,
        removeSavedAccount,
        deleteCurrentAccount,
        logout,
        refreshMe,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
