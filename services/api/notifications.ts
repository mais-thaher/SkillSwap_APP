import { appStorage } from '@/lib/storage';

type NotificationListener = () => void;
const STORAGE_KEY = 'skillswap.notifications';

export type NotificationRecord = {
  id: string;
  recipient_id: string | null;
  title: string;
  body: string | null;
  reference_type: string | null;
  reference_id: string | null;
  is_read?: boolean | null;
  created_at?: string | null;
};

export type CreateNotificationInput = {
  recipient_id?: string | null;
  title: string;
  body?: string | null;
  reference_type?: string | null;
  reference_id?: string | null;
};

const readStore = async (): Promise<NotificationRecord[]> => {
  try {
    const raw = await appStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as NotificationRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const writeStore = async (items: NotificationRecord[]) => {
  try {
    await appStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    /* ignore */
  }
};

let mockNotifications: NotificationRecord[] = [];
const listeners = new Set<NotificationListener>();

const emitChange = () => {
  listeners.forEach((listener) => listener());
};

const ensureLoaded = async () => {
  if (mockNotifications.length === 0) {
    mockNotifications = await readStore();
  }
};

export const notificationsAPI = {
  createNotification: async (input: CreateNotificationInput) => {
    await ensureLoaded();
    const newNotification: NotificationRecord = {
      id: Date.now().toString(),
      recipient_id: input.recipient_id ?? null,
      title: input.title,
      body: input.body ?? null,
      reference_type: input.reference_type ?? null,
      reference_id: input.reference_id ?? null,
      is_read: false,
      created_at: new Date().toISOString(),
    };
    mockNotifications.unshift(newNotification);
    await writeStore(mockNotifications);
    emitChange();
    return { error: null };
  },

  getNotificationsForUser: async (userId: string, limit = 50) => {
    await ensureLoaded();
    const data = mockNotifications
      .filter((n) => n.recipient_id === userId || n.recipient_id === null)
      .slice(0, limit);
    return { data, error: null };
  },

  getUnreadCount: async (userId: string) => {
    await ensureLoaded();
    const count = mockNotifications.filter(
      (n) => (n.recipient_id === userId || n.recipient_id === null) && !n.is_read
    ).length;
    return { count, error: null };
  },

  markAsRead: async (notificationId: string) => {
    await ensureLoaded();
    const notification = mockNotifications.find((n) => n.id === notificationId);
    if (notification) {
      notification.is_read = true;
      await writeStore(mockNotifications);
      emitChange();
    }
    return { error: null };
  },

  markAllAsRead: async (userId: string) => {
    await ensureLoaded();
    mockNotifications.forEach((n) => {
      if (n.recipient_id === userId) n.is_read = true;
    });
    await writeStore(mockNotifications);
    emitChange();
    return { error: null };
  },

  deleteNotification: async (notificationId: string) => {
    await ensureLoaded();
    mockNotifications = mockNotifications.filter((n) => n.id !== notificationId);
    await writeStore(mockNotifications);
    emitChange();
    return { error: null };
  },

  subscribeToNotifications: (listener: NotificationListener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};
