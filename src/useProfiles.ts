import { useState, useEffect, useCallback } from "react";
import { load, Store } from "@tauri-apps/plugin-store";

export interface Profile {
  id: string;
  name: string;
  envVars: Record<string, string>;
}

const STORE_KEY = "profiles";
let storePromise: Promise<Store> | null = null;

function getStore() {
  if (!storePromise) {
    storePromise = load("profiles.json", { autoSave: true, defaults: {} });
  }
  return storePromise;
}

export function useProfiles() {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [activeProfileId, setActiveProfileId] = useState<string | null>(null);

  useEffect(() => {
    getStore().then(async (store) => {
      const saved = await store.get<Profile[]>(STORE_KEY);
      if (saved) setProfiles(saved);
      const activeId = await store.get<string>("activeProfileId");
      if (activeId) setActiveProfileId(activeId);
    });
  }, []);

  const save = useCallback(async (updated: Profile[]) => {
    setProfiles(updated);
    const store = await getStore();
    await store.set(STORE_KEY, updated);
  }, []);

  const saveProfile = useCallback(
    async (profile: Profile) => {
      const updated = profiles.some((p) => p.id === profile.id)
        ? profiles.map((p) => (p.id === profile.id ? profile : p))
        : [...profiles, profile];
      await save(updated);
    },
    [profiles, save]
  );

  const deleteProfile = useCallback(
    async (id: string) => {
      await save(profiles.filter((p) => p.id !== id));
      if (activeProfileId === id) {
        setActiveProfileId(null);
        const store = await getStore();
        await store.delete("activeProfileId");
      }
    },
    [profiles, activeProfileId, save]
  );

  const selectProfile = useCallback(async (id: string | null) => {
    setActiveProfileId(id);
    const store = await getStore();
    if (id) {
      await store.set("activeProfileId", id);
    } else {
      await store.delete("activeProfileId");
    }
  }, []);

  const activeProfile = profiles.find((p) => p.id === activeProfileId) ?? null;

  return { profiles, activeProfile, activeProfileId, saveProfile, deleteProfile, selectProfile };
}
