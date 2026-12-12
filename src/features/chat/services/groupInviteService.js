const INVITE_STORAGE_PREFIX = "webchat_group_invites_";
export const GROUP_INVITE_MARKER = "__GROUP_INVITE__:";

const normalizeUsername = (value) => String(value || "").trim().toLowerCase();
const normalizeRoomName = (value) => String(value || "").trim().toLowerCase();

const RESOLVED_STORAGE_PREFIX = "webchat_resolved_group_invites_";

const loadResolvedRooms = (username) => {
    const keyUser = normalizeUsername(username);
    if (!keyUser) return [];
    try {
        const raw = localStorage.getItem(`${RESOLVED_STORAGE_PREFIX}${keyUser}`);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
};

const markRoomResolved = (username, roomName) => {
    const keyUser = normalizeUsername(username);
    const roomKey = normalizeRoomName(roomName);
    if (!keyUser || !roomKey) return;
    const current = loadResolvedRooms(keyUser);
    if (!current.includes(roomKey)) {
        localStorage.setItem(
            `${RESOLVED_STORAGE_PREFIX}${keyUser}`,
            JSON.stringify([...current, roomKey])
        );
    }
};

export const loadGroupInvites = (username) => {
    const keyUser = normalizeUsername(username);
    if (!keyUser) return [];

    try {
        const raw = localStorage.getItem(`${INVITE_STORAGE_PREFIX}${keyUser}`);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
        console.error("[GROUP INVITE] Cannot load invites:", error);
        return [];
    }
};

export const saveGroupInvites = (username, invites) => {
    const keyUser = normalizeUsername(username);
    if (!keyUser) return;

    try {
        localStorage.setItem(
            `${INVITE_STORAGE_PREFIX}${keyUser}`,
            JSON.stringify(invites)
        );
    } catch (error) {
        console.error("[GROUP INVITE] Cannot save invites:", error);
    }
};

export const createGroupInvite = ({ targetUsername, roomName, invitedBy }) => {
    const target = normalizeUsername(targetUsername);
    const room = String(roomName || "").trim();
    const inviter = String(invitedBy || "").trim();

    if (!target || !room) return null;
    const resolvedRooms = loadResolvedRooms(target);
    if (resolvedRooms.includes(normalizeRoomName(room))) {
        return null;
    }

    const currentInvites = loadGroupInvites(target);
    const duplicated = currentInvites.some(
        (item) =>
            normalizeRoomName(item.roomName) === normalizeRoomName(room) &&
            item.status === "pending"
    );

    if (duplicated) {
        return currentInvites.find(
            (item) =>
                normalizeRoomName(item.roomName) === normalizeRoomName(room) &&
                item.status === "pending"
        );
    }

    const newInvite = {
        id: `ginv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        roomName: room,
        invitedBy: inviter,
        targetUsername: target,
        createdAt: new Date().toISOString(),
        status: "pending",
    };

    const nextInvites = [newInvite, ...currentInvites];
    saveGroupInvites(target, nextInvites);
    return newInvite;
};

export const removeGroupInvite = (username, inviteId) => {
    const currentInvites = loadGroupInvites(username);
    const targetInvite = currentInvites.find((item) => item.id === inviteId);

    if (targetInvite?.roomName) {
        markRoomResolved(username, targetInvite.roomName);
    }

    const nextInvites = currentInvites.filter((item) => item.id !== inviteId);
    saveGroupInvites(username, nextInvites);
    return nextInvites;
};

export const encodeGroupInviteMessage = ({ roomName, invitedBy, targetUsername }) =>
    `${GROUP_INVITE_MARKER}${JSON.stringify({
        roomName: String(roomName || "").trim(),
        invitedBy: String(invitedBy || "").trim(),
        targetUsername: normalizeUsername(targetUsername),
        sentAt: new Date().toISOString(),
    })}`;

export const parseGroupInviteMessage = (rawContent) => {
    if (typeof rawContent !== "string") return null;
    if (!rawContent.startsWith(GROUP_INVITE_MARKER)) return null;

    try {
        const jsonPart = rawContent.slice(GROUP_INVITE_MARKER.length);
        const parsed = JSON.parse(jsonPart);
        if (!parsed?.roomName) return null;
        return {
            roomName: String(parsed.roomName).trim(),
            invitedBy: String(parsed.invitedBy || "").trim(),
            targetUsername: normalizeUsername(parsed.targetUsername),
        };
    } catch {
        return null;
    }
};