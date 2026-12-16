const storageKey = (username) =>
    `webchat_pinned_${String(username || "guest").trim().toLowerCase()}`;

export const getPinKey = (convOrName: unknown, type?: number): string | null => {
    const record = typeof convOrName === "object" && convOrName !== null
        ? convOrName as { name?: unknown; type?: unknown }
        : null;
    const name = record ? record.name : convOrName;
    const kind = record ? record.type : type;
    const clean = String(name || "").trim().toLowerCase();
    if (!clean) return null;
    return `${Number(kind) === 1 ? "room" : "user"}:${clean}`;
};

export const loadPinnedConversations = (username) => {
    try {
        const parsed = JSON.parse(localStorage.getItem(storageKey(username)));
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
};

export const savePinnedConversations = (username, keys) => {
    try {
        localStorage.setItem(storageKey(username), JSON.stringify(keys));
    } catch {}
};

export const isConversationPinned = (convOrName, type, pinned = []) => {
    const key = getPinKey(convOrName, type);
    return key ? pinned.includes(key) : false;
};