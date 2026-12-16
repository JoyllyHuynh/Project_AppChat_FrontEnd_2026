const STORAGE_KEY = "webchat_muted_conversations";

export const getConversationMuteKey = (nameOrConversation, type) => {
    if (!nameOrConversation) return "";

    if (typeof nameOrConversation === "object") {
        const isGroup = Number(nameOrConversation.type) === 1;
        const rawName = String(nameOrConversation.name || "").trim();
        if (!rawName) return "";
        return `${isGroup ? "room" : "user"}:${rawName.toLowerCase()}`;
    }

    const raw = String(nameOrConversation).trim();
    if (!raw) return "";
    if (raw.startsWith("room:") || raw.startsWith("user:")) {
        return raw.toLowerCase();
    }
    const isGroup = Number(type) === 1;
    return `${isGroup ? "room" : "user"}:${raw.toLowerCase()}`;
};

export const loadMutedConversations = () => {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed)
            ? parsed.map((item) => String(item).toLowerCase())
            : [];
    } catch {
        return [];
    }
};

export const saveMutedConversations = (mutedList) => {
    try {
        localStorage.setItem(
            STORAGE_KEY,
            JSON.stringify(Array.from(new Set((mutedList || []).map((x) => String(x).toLowerCase()))))
        );
    } catch {
    }
};

export const isConversationMuted = (nameOrConversation, type, mutedList = loadMutedConversations()) => {
    const key = getConversationMuteKey(nameOrConversation, type);
    if (!key) return false;
    return (mutedList || []).some((item) => String(item).toLowerCase() === key);
};