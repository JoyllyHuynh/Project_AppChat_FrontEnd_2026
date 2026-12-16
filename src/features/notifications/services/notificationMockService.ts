import { loadNotifications, saveNotifications } from "./notificationStorage";
import { mergeMessageNotification } from "./messageNotification";

export const fetchNotifications = async ({ username }) => {
    const stored = loadNotifications(username);

    return Array.isArray(stored) ? stored : [];
};

export const addNotification = async (notification, { username }) => {
    const items = loadNotifications(username) || [];

    const { items: next, notification: saved } =
        mergeMessageNotification(items, notification);

    saveNotifications(username, next);
    return saved;
};

export const markAsRead = async (id, { username }) => {
    const items = (loadNotifications(username) || []).map((item) =>
        item.id === id ? { ...item, read: true } : item
    );
    saveNotifications(username, items);
    return id;
};

export const markAllAsRead = async ({ username }) => {
    const items = (loadNotifications(username) || []).map((item) => ({
        ...item,
        read: true,
    }));

    saveNotifications(username, items);
    return true;
};

export const removeNotification = async (id, { username }) => {
    const items = (loadNotifications(username) || []).filter((n) => n.id !== id);
    saveNotifications(username, items);
    return id;
};

export const clearNotifications = async ({ username }) => {
    saveNotifications(username, []);
    return true;
};