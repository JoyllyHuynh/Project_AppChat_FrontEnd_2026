import { loadNotifications, saveNotifications } from "./notificationStorage";
import { buildTitle } from "./messageNotification";

const PREVIEW_LENGTH = 80;

const truncate = (text) => text.length > PREVIEW_LENGTH ? `${text.slice(0, PREVIEW_LENGTH - 1)}…` : text;
const splitPreview = (preview) => {
    const index = preview.indexOf(": ");
    return index === -1
        ? { sender: null, text: preview }
        : { sender: preview.slice(0, index), text: preview.slice(index + 2) };
};

export const syncUnreadNotifications = ({
                                            username,
                                            conversations,
                                            isMuted,
                                            showPreview = true,
                                        }) => {
    if (!username || !Array.isArray(conversations)) return false;

    const rawItems = loadNotifications(username) ?? [];
    const items = rawItems.filter(
        (n) => !String(n?.body || "").includes("__GROUP_INVITE__:")
    );
    let changed = items.length !== rawItems.length;
    let counter = 0;

    conversations.forEach((conversation) => {
        const unread = Number(conversation.unread) || 0;
        const preview = String(conversation.lastMessage || "");

        if (
            unread <= 0 ||
            !preview ||
            preview.startsWith("You: ") ||
            preview.includes("__GROUP_INVITE__:")
        ) {
            return;
        }

        const isRoom = Number(conversation.type) === 1;
        const name = conversation.name;
        const kind = isRoom ? "room" : "user";
        const key = `${kind}:${name}`;

        if (isMuted?.(`${kind}:${String(name).trim().toLowerCase()}`)) return;

        const { sender: parsedSender, text } = splitPreview(preview);
        const sender = isRoom ? parsedSender || "Someone" : name;
        const messageTime = Number(conversation.timestamp) || Date.now();
        const body = showPreview ? truncate(text) : "New message";
        const createdAt = new Date(messageTime).toISOString();

        const existingIndex = items.findIndex(
            (n) => n.type === "message" && n.conversation === key
        );
        const existing = existingIndex === -1 ? null : items[existingIndex];

        if (existing && !existing.read) {
            const oldCount = existing.count || 1;
            const count = Math.max(oldCount, unread);
            const isNewer =
                messageTime > new Date(existing.createdAt).getTime() + 1000;

            if (count === oldCount && !isNewer) return;

            items[existingIndex] = {
                ...existing,
                ...(isNewer ? { body, createdAt } : {}),
                count,
                title: buildTitle({
                    isRoom,
                    sender: existing.sender || sender,
                    room: name,
                    count,
                }),
            };
            changed = true;
            return;
        }

        if (
            existing &&
            messageTime <= new Date(existing.createdAt).getTime() + 1000
        ) {
            return;
        }

        counter += 1;
        items.unshift({
            id: `msg_${Date.now()}_off${counter}`,
            type: "message",
            title: buildTitle({ isRoom, sender, room: name, count: unread }),
            body,
            createdAt,
            read: false,
            conversation: key,
            count: unread,
            sender,
            room: isRoom ? name : null,
        });
        changed = true;
    });

    if (changed) saveNotifications(username, items);
    return changed;
};

export const markConversationNotificationsRead = ({ username, conversation }) => {
    if (!username || !conversation?.name) return false;

    const kind = Number(conversation.type) === 1 ? "room" : "user";
    const key = `${kind}:${String(conversation.name).trim().toLowerCase()}`;

    const items = loadNotifications(username);
    if (!Array.isArray(items)) return false;

    let changed = false;
    const next = items.map((n) => {
        if (
            n.type === "message" &&
            !n.read &&
            String(n.conversation || "").trim().toLowerCase() === key
        ) {
            changed = true;
            return { ...n, read: true };
        }
        return n;
    });

    if (changed) saveNotifications(username, next);
    return changed;
};