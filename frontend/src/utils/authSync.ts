export type AuthSyncEventType = "LOGOUT" | "LOGIN" | "PROFILE_UPDATED";

interface AuthSyncMessage {
  type: AuthSyncEventType;
  senderId: string;
  ts: number;
}

const CHANNEL_NAME = "travel_ai_auth_sync";
const STORAGE_PING_KEY = "travel_ai_auth_sync_ping";
const TAB_SENDER_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

/**
 * Đồng bộ sự kiện đăng xuất/đăng nhập giữa các tab cùng trình duyệt.
 * Không lưu token, cookie hay dữ liệu cá nhân vào localStorage (chỉ phát tín hiệu tức thời rồi xóa ngay).
 */
export function broadcastAuthSync(type: AuthSyncEventType): void {
  const payload: AuthSyncMessage = {
    type,
    senderId: TAB_SENDER_ID,
    ts: Date.now(),
  };

  if (typeof BroadcastChannel !== "undefined") {
    try {
      const channel = new BroadcastChannel(CHANNEL_NAME);
      channel.postMessage(payload);
      channel.close();
    } catch {
      // Bỏ qua nếu trình duyệt chặn BroadcastChannel
    }
  }

  try {
    window.localStorage.setItem(STORAGE_PING_KEY, JSON.stringify(payload));
    window.localStorage.removeItem(STORAGE_PING_KEY);
  } catch {
    // Bỏ qua nếu trình duyệt chặn localStorage
  }
}

export function subscribeAuthSync(
  handler: (type: AuthSyncEventType) => void
): () => void {
  let channel: BroadcastChannel | null = null;
  let lastHandledTs = 0;

  const dispatch = (msg: Partial<AuthSyncMessage> | null) => {
    if (!msg || !msg.type || msg.senderId === TAB_SENDER_ID) return;
    if (typeof msg.ts === "number" && msg.ts <= lastHandledTs) return;
    if (typeof msg.ts === "number") lastHandledTs = msg.ts;
    handler(msg.type);
  };

  if (typeof BroadcastChannel !== "undefined") {
    try {
      channel = new BroadcastChannel(CHANNEL_NAME);
      channel.onmessage = (event) => {
        dispatch(event.data as Partial<AuthSyncMessage>);
      };
    } catch {
      channel = null;
    }
  }

  const onStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_PING_KEY || !event.newValue) return;
    try {
      dispatch(JSON.parse(event.newValue) as Partial<AuthSyncMessage>);
    } catch {
      // Bỏ qua payload lỗi
    }
  };

  window.addEventListener("storage", onStorage);

  return () => {
    window.removeEventListener("storage", onStorage);
    try {
      channel?.close();
    } catch {
      // Bỏ qua
    }
  };
}

