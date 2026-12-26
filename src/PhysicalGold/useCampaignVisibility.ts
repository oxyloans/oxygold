import { useEffect, useState } from "react";
import { CAMPAIGN_VISIBILITY, canViewCampaigns } from "../Config";
import { getUserProfile } from "./physicalGoldService";

const testUserCache = new Map<number, boolean>();
const inFlightProfileChecks = new Map<number, Promise<boolean>>();

function readStoredUserMeta(): { userId: number | null; cachedTestUser: boolean | null } {
  try {
    const raw = localStorage.getItem("user");
    if (!raw) return { userId: null, cachedTestUser: null };
    const parsed = JSON.parse(raw);
    const data = parsed?.data ?? parsed;
    const rawId = data?.userId ?? data?.id ?? parsed?.userId ?? parsed?.id;
    const userId = rawId !== undefined && rawId !== null && Number.isFinite(Number(rawId))
      ? Number(rawId)
      : null;
    const rawTestUser = data?.testUser ?? parsed?.testUser;
    const cachedTestUser = typeof rawTestUser === "boolean" ? rawTestUser : null;
    return { userId, cachedTestUser };
  } catch {
    return { userId: null, cachedTestUser: null };
  }
}

async function resolveIsTestUser(userId: number): Promise<boolean> {
  if (testUserCache.has(userId)) {
    return testUserCache.get(userId)!;
  }
  const existing = inFlightProfileChecks.get(userId);
  if (existing) {
    return existing;
  }
  const promise = getUserProfile(userId)
    .then((res) => {
      const profile = res?.data ?? res;
      const flag = Boolean(profile?.testUser);
      testUserCache.set(userId, flag);
      return flag;
    })
    .catch(() => false)
    .finally(() => {
      inFlightProfileChecks.delete(userId);
    });
  inFlightProfileChecks.set(userId, promise);
  return promise;
}

export function useCampaignVisibility() {
  const needsUserCheck = CAMPAIGN_VISIBILITY !== "both";
  const initialMeta = readStoredUserMeta();
  const initialTestUser =
    initialMeta.userId !== null
      ? (testUserCache.get(initialMeta.userId) ?? initialMeta.cachedTestUser ?? false)
      : false;
  const needsFetchOnMount =
    needsUserCheck &&
    initialMeta.userId !== null &&
    !testUserCache.has(initialMeta.userId) &&
    initialMeta.cachedTestUser === null;

  const [isTestUser, setIsTestUser] = useState<boolean>(initialTestUser);
  const [loading, setLoading] = useState<boolean>(needsFetchOnMount);

  useEffect(() => {
    let active = true;

    const sync = async () => {
      if (!needsUserCheck) {
        if (active) {
          setIsTestUser(false);
          setLoading(false);
        }
        return;
      }

      const { userId, cachedTestUser } = readStoredUserMeta();
      if (userId === null) {
        if (active) {
          setIsTestUser(false);
          setLoading(false);
        }
        return;
      }

      if (testUserCache.has(userId)) {
        if (active) {
          setIsTestUser(testUserCache.get(userId)!);
          setLoading(false);
        }
        return;
      }

      if (cachedTestUser !== null) {
        testUserCache.set(userId, cachedTestUser);
        if (active) {
          setIsTestUser(cachedTestUser);
          setLoading(false);
        }
        return;
      }

      if (active) setLoading(true);
      const resolved = await resolveIsTestUser(userId);
      if (active) {
        setIsTestUser(resolved);
        setLoading(false);
      }
    };

    const handleAuthChange = () => {
      testUserCache.clear();
      void sync();
    };

    void sync();
    window.addEventListener("storage", handleAuthChange);
    window.addEventListener("userLoggedIn", handleAuthChange);
    window.addEventListener("userLoggedOut", handleAuthChange);
    return () => {
      active = false;
      window.removeEventListener("storage", handleAuthChange);
      window.removeEventListener("userLoggedIn", handleAuthChange);
      window.removeEventListener("userLoggedOut", handleAuthChange);
    };
  }, [needsUserCheck]);

  return {
    isTestUser,
    campaignsVisible: canViewCampaigns(isTestUser),
    loading,
  };
}
