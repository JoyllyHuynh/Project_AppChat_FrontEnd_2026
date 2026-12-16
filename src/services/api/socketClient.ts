const WS_URL = import.meta.env.VITE_WS_URL || 'wss://chat.longapp.io.vn/chat/chat';
const REQUEST_TIMEOUT = 10000;
const MAX_BACKOFF = 15000;

interface SocketSession {
    user: string;
    code: string;
    [key: string]: unknown;
}

interface SocketHooks {
    onSessionCode: ((code: string) => void) | null;
    onSessionExpired: ((error: SocketError) => void) | null;
}

interface SocketError extends Error {
    server?: boolean;
    authRequired?: boolean;
    code?: string;
    requestEvent?: string;
}

interface PendingEntry {
    resolve: (value: unknown) => void;
    reject: (reason: unknown) => void;
    timer: ReturnType<typeof setTimeout> | null;
    seq: number;
}

interface IncomingPacket {
    event: string;
    status?: "success" | "error" | string;
    mes?: string;
    data?: unknown;
    [key: string]: unknown;
}

const isSocketError = (value: unknown): value is SocketError =>
    value instanceof Error;

let socket: WebSocket | null = null;
let connecting: Promise<void> | null = null;
let manualClose = false;
let retry = 0;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let session: SocketSession | null = null;
const hooks: SocketHooks = { onSessionCode: null, onSessionExpired: null };
const pending = new Map<string, PendingEntry[]>();
const listeners = new Map<string, Set<(packet: IncomingPacket) => void>>();
let requestSeq = 0;
let connectionStatus = 'closed';
const statusListeners = new Set<(status: string) => void>();

function setStatus(next: string): void {
    if (connectionStatus === next) return;
    connectionStatus = next;
    statusListeners.forEach((fn) => fn(next));
}

export const getConnectionStatus = () => connectionStatus;
export const onConnectionStatusChange = (handler: (status: string) => void) => {
    statusListeners.add(handler);
    return () => {
        statusListeners.delete(handler);
    };
};
const NO_AUTH_EVENTS = ["REGISTER", "LOGIN", "RE_LOGIN"];
const RESPONSE_EVENT_MAP = {
    CHAT_CHECK_USER_ONLINE: "CHECK_USER_ONLINE",
    CHAT_CHECK_USER_EXIST: "CHECK_USER_EXIST",
};
const isOpen = () => socket && socket.readyState === WebSocket.OPEN;
const buildPacket = (event, data) => ({ action: 'onchat', data: data === undefined ? { event } : { event, data } });

export const configure = (newHooks: Partial<SocketHooks>) => Object.assign(hooks, newHooks);
export const setSession = (value: SocketSession | null) => {
    session = value;
};
export const clearSession = () => {
    session = null;
};

function removePending(event, entry) {
    const queue = (pending.get(event) || []).filter(
        (e) => e !== entry
    );

    if (queue.length === 0) {
        pending.delete(event);
    } else {
        pending.set(event, queue);
    }
}

function failAllPending(error) {
    pending.forEach((queue) =>
        queue.forEach((entry) => {
            clearTimeout(entry.timer);
            entry.reject(error);
        })
    );
    pending.clear();
}

function rejectOldestAuthRequest(mes) {
    let oldest = null;
    pending.forEach((queue, event) => {
        if (NO_AUTH_EVENTS.includes(event)) return;
        queue.forEach((entry) => {
            if (!oldest || entry.seq < oldest.entry.seq) oldest = { event, entry };
        });
    });
    if (!oldest) return false;

    removePending(oldest.event, oldest.entry);
    clearTimeout(oldest.entry.timer);
    const error = new Error(mes || "User not Login") as SocketError;
    error.server = true;
    error.authRequired = true;
    oldest.entry.reject(error);
    return true;
}

function rejectOldestPendingRequest(message, errorCode) {
    let oldest = null;

    pending.forEach((queue, event) => {
        queue.forEach((entry) => {
            if (!oldest || entry.seq < oldest.entry.seq) {
                oldest = { event, entry };
            }
        });
    });

    if (!oldest) return false;

    removePending(oldest.event, oldest.entry);
    clearTimeout(oldest.entry.timer);

    const error = new Error(message || "Server rejected the request.") as SocketError;
    error.server = true;
    error.code = errorCode;
    error.requestEvent = oldest.event;

    oldest.entry.reject(error);

    return true;
}

function handleMessage(message: MessageEvent<string>): void {
    let packet: IncomingPacket;

    try {
        packet = JSON.parse(message.data);
    } catch {
        return;
    }

    if (packet.event === "AUTH" && packet.status === "error") {
        rejectOldestAuthRequest(packet.mes);
        listeners.get("AUTH")?.forEach((fn) => fn(packet));
        return;
    }

    if (
        packet.event === "ACTION_NOT_EXIT" &&
        packet.status === "error"
    ) {
        rejectOldestPendingRequest(
            packet.mes || "Server does not recognize this event.",
            packet.event
        );

        listeners.get(packet.event)?.forEach((fn) => fn(packet));
        return;
    }

    const mappedRequestEvent =
        Object.keys(RESPONSE_EVENT_MAP).find(
            (event) => RESPONSE_EVENT_MAP[event] === packet.event
        );

    const requestEvent = pending.has(packet.event)
        ? packet.event
        : mappedRequestEvent || packet.event;

    const waiting = pending.get(requestEvent);

    if (waiting && waiting.length > 0) {
        const entry = waiting.shift();

        if (waiting.length === 0) {
            pending.delete(requestEvent);
        }

        clearTimeout(entry.timer);

        if (packet.status === "success") {
            entry.resolve(packet.data);
        } else {
            const error = new Error(packet.mes || "Request failed.") as SocketError;
            error.server = true;
            error.code = packet.event;

            entry.reject(error);
        }

        return;
    }

    listeners.get(packet.event)?.forEach((fn) => fn(packet));
}

export function connect(): Promise<void> {
    if (isOpen()) return Promise.resolve();
    if (connecting) return connecting;
    manualClose = false;
    connecting = new Promise<void>((resolve, reject) => {
        setStatus(connectionStatus === 'reconnecting' ? 'reconnecting' : 'connecting');
        const ws = new WebSocket(WS_URL);
        socket = ws;
        ws.onopen = () => {
            retry = 0;
            connecting = null;
            setStatus('open');
            resolve();
        };
        ws.onmessage = handleMessage;
        ws.onclose = () => {
            reject(new Error('Cannot connect to the chat server.'));
            if (socket !== ws) return;
            socket = null;
            connecting = null;
            setStatus(!manualClose && session ? 'reconnecting' : 'closed');
            failAllPending(new Error('Connection lost.'));
            if (!manualClose && session) scheduleReconnect();
        };
    });
    return connecting;
}

export function disconnect() {
    manualClose = true;
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
    setStatus('closed');
    const ws = socket;
    socket = null;
    connecting = null;
    failAllPending(new Error('Disconnected.'));
    ws?.close();
}

export async function request<T = unknown>(event: string, data?: unknown): Promise<T> {
    await connect();
    return new Promise<T>((resolve, reject) => {
        const entry: PendingEntry = { resolve: (value) => resolve(value as T), reject, timer: null, seq: (requestSeq += 1) };
        entry.timer = setTimeout(() => {
            removePending(event, entry);
            reject(new Error('The server did not respond. Try again.'));
        }, REQUEST_TIMEOUT);
        pending.set(event, [...(pending.get(event) || []), entry]);
        try {
            socket.send(JSON.stringify(buildPacket(event, data)));
        } catch (err) {
            clearTimeout(entry.timer);
            removePending(event, entry);
            reject(err);
        }
    });
}

export async function send(event: string, data?: unknown): Promise<void> {
    await connect();
    socket.send(JSON.stringify(buildPacket(event, data)));
}

export function on(event: string, handler: (packet: IncomingPacket) => void): () => void {
    if (!listeners.has(event)) listeners.set(event, new Set());
    listeners.get(event).add(handler);
    return () => listeners.get(event)?.delete(handler);
}

export async function reLogin() {
    if (!session) throw new Error('No session to restore.');
    try {
        const data = await request<{ RE_LOGIN_CODE: string }>('RE_LOGIN', { user: session.user, code: session.code });
        session = { ...session, code: data.RE_LOGIN_CODE };
        hooks.onSessionCode?.(session.code);
    } catch (err) {
        if (isSocketError(err) && err.server) {
            session = null;
            hooks.onSessionExpired?.(err);
        }
        throw err;
    }
}

export function reconnectNow() {
    if (!session || isOpen() || connecting) return;
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
    retry = 0;
    scheduleReconnect();
}

function scheduleReconnect() {
    if (reconnectTimer) return;
    const delay = Math.min(1000 * 2 ** retry, MAX_BACKOFF);
    retry += 1;
    reconnectTimer = setTimeout(async () => {
        reconnectTimer = null;
        try {
            await connect();
            await reLogin();
        } catch (err) {
            if (!isSocketError(err) || !err.server) {
                if (socket) socket.close();
            }
        }
    }, delay);
}