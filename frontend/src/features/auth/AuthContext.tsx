import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import type { AuthSessionResponse, HeroSpriteId, UserProfile } from "@kids-game/shared";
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
  loading: boolean;
  savedAccounts: SavedDeviceAccount[];
  activeAvatar: HeroSpriteId;
  loginWithSession: (session: AuthSessionResponse, preferredAvatar?: HeroSpriteId) => void;
  switchAccount: (userId: string) => Promise<SwitchAccountResult>;
  updateAvatar: (heroId: HeroSpriteId) => void;
  removeSavedAccount: (userId: string) => Promise<void>;
  deleteCurrentAccount: (pin: string) => Promise<void>;
  logout: () => void;
  refreshMe: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(() => Boolean(getAuthToken()));
  const [savedAccounts, setSavedAccounts] = useState<SavedDeviceAccount[]>(() =>
    loadSavedAccounts()
  );
  const [activeAvatar, setActiveAvatar] = useState<HeroSpriteId>(() =>
    readSelectedHero()
  );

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
      const avatarId = matched?.avatarId ?? readSelectedHero();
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
      const avatarId = preferredAvatar ?? existing?.avatarId ?? readSelectedHero();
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
      setUser(session.user);
      setLoading(false);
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
      persistSelectedHero(target.avatarId);
      setActiveAvatar(target.avatarId);
      setUser({
        id: target.userId,
        nickname: target.nickname,
        createdAt: target.lastUsedAt,
      });

      try {
        const res = await apiClient.getMe();
        setUser(res.user);
        setSavedAccounts(
          upsertSavedAccount({
            userId: res.user.id,
            nickname: res.user.nickname,
            token: target.token,
            avatarId: target.avatarId,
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
        setSavedAccounts(updateSavedAccountAvatar(user.id, heroId));
      }
    },
    [user]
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
        loading,
        savedAccounts,
        activeAvatar,
        loginWithSession,
        switchAccount,
        updateAvatar,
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
