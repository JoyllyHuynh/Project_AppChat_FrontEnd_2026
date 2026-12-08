const norm = (value) => String(value || "").trim().toLowerCase();

const toDate = (value) => {
    if (!value) return new Date();
    const raw = String(value).trim();
    const hasZone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw);
    const date = new Date(hasZone ? raw : raw.replace(" ", "T") + "Z");
    return Number.isNaN(date.getTime()) ? new Date() : date;
};

export const applyIncomingMessageToCache = ({ username, message }) => {
    if (!username || !message?.mes) return;

    const isMine = norm(message.name) === norm(username);
    const isRoom = message.type === "room" || Number(message.type) === 1;
    const conversationName = isRoom || isMine ? message.to : message.name;
    if (!conversationName) return;

    const storageKey = `webchat_conversations_${norm(username)}`;

    try {
        const raw = localStorage.getItem(storageKey);
        const list = raw ? JSON.parse(raw) : [];
        if (!Array.isArray(list)) return;

        const date = toDate(message.createAt || message.createTime);
        let changed = false;

        const updated = list
            .map((conversation) => {
                if (norm(conversation.name) !== norm(conversationName)) return conversation;

                changed = true;
                return {
                    ...conversation,
                    lastMessage: isMine
                        ? `You: ${message.mes}`
                        : `${message.name || "Someone"}: ${message.mes}`,
                    time: date.toLocaleTimeString("en-US", {
                        hour: "2-digit",
                        minute: "2-digit",
                    }),
                    timestamp: date.getTime(),
                    unread: isMine ? conversation.unread : (conversation.unread || 0) + 1,
                };
            })
            .sort((a, b) => b.timestamp - a.timestamp);

        if (changed) localStorage.setItem(storageKey, JSON.stringify(updated));
    } catch (error) {
        console.error("Cannot update conversation cache:", error);
    }
};