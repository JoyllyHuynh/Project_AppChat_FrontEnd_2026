import { joinRoom, createChatRoom, sendRoomChatMessage } from "./chatSocketService";

export const AVATAR_ROOM = "webchat_uploadAvatar_Group12_T2-T6";
export const AVATAR_PREFIX = "[avatar]";
export const AVATAR_NONE = "none";
const CLOUDINARY_URL = /^https:\/\/res\.cloudinary\.com\//;

let ensurePromise = null;

export const ensureAvatarRoom = () => {
    if (!ensurePromise) {
        ensurePromise = (async () => {
            try {
                await joinRoom(AVATAR_ROOM);
            } catch {
                try {
                    await createChatRoom(AVATAR_ROOM);
                } catch {
                    await joinRoom(AVATAR_ROOM);
                }
            }
        })().catch((error) => {
            ensurePromise = null;
            throw error;
        });
    }
    return ensurePromise;
};

export const publishAvatar = async (url) => {
    await ensureAvatarRoom();
    await sendRoomChatMessage(AVATAR_ROOM, `${AVATAR_PREFIX}${url || AVATAR_NONE}`);
};

export const parseAvatarMessage = (mes) => {
    if (typeof mes !== "string" || !mes.startsWith(AVATAR_PREFIX)) return undefined;
    const value = mes.slice(AVATAR_PREFIX.length).trim();
    if (value === AVATAR_NONE) return null;
    return CLOUDINARY_URL.test(value) ? value : undefined;
};

export const isAvatarRoom = (name) =>
    String(name || "").trim().toLowerCase() === AVATAR_ROOM.toLowerCase();