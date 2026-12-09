const storageKey = (username) =>
    `webchat_pinned_${String(username || "guest").trim().toLowerCase()}`;

export const getPinKey = (convOrName, type) => {
    const name = typeof convOrName === "object" ? convOrName?.name : convOrName;
    const kind = typeof convOrName === "object" ? convOrName?.type : type;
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