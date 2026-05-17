import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

/** Supabase Auth expects sync-looking async storage (getItem/setItem/removeItem). */
export type KeyValueStorage = {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
};

const webStorage: KeyValueStorage = {
  getItem: async (key) => {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(key);
  },
  setItem: async (key, value) => {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(key, value);
  },
  removeItem: async (key) => {
    if (typeof localStorage === 'undefined') return;
    localStorage.removeItem(key);
  },
};

const nativeStorage: KeyValueStorage = {
  getItem: (key) => AsyncStorage.getItem(key),
  setItem: (key, value) => AsyncStorage.setItem(key, value),
  removeItem: (key) => AsyncStorage.removeItem(key),
};

/** Works in Expo Go (iOS/Android) and web. */
export const appStorage: KeyValueStorage =
  Platform.OS === 'web' ? webStorage : nativeStorage;
