import { AVATAR_ROOM, ensureAvatarRoom } from "../../chat/services/avatarRoomService";
import { sendRoomChatMessage } from "../../chat/services/chatSocketService";

export const VISIBILITY_PREFIX = "[presence]";

export const parseVisibilityMessage = (mes) => {
    if (typeof mes !== "string" || !mes.startsWith(VISIBILITY_PREFIX)) return undefined;
    const value = mes.slice(VISIBILITY_PREFIX.length).trim();
    if (value === "hidden") return false;
    if (value === "visible") return true;
    return undefined;
};

export const publishVisibility = async (visible) => {
    await ensureAvatarRoom();
    await sendRoomChatMessage(
        AVATAR_ROOM,
        `${VISIBILITY_PREFIX}${visible ? "visible" : "hidden"}`
    );
};