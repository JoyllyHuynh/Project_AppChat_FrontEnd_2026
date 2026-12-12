import { joinRoom, createChatRoom, sendRoomChatMessage } from "./chatSocketService";

export const PROFILE_ROOM = "webchat_profile_Group12_T2-T6";
export const PROFILE_PREFIX = "[profile]";

let ensurePromise = null;

export const ensureProfileRoom = () => {
    if (!ensurePromise) {
        ensurePromise = (async () => {
            try {
                await joinRoom(PROFILE_ROOM);
            } catch {
                try {
                    await createChatRoom(PROFILE_ROOM);
                } catch {
                    await joinRoom(PROFILE_ROOM);
                }
            }
        })().catch((error) => {
            ensurePromise = null;
            throw error;
        });
    }
    return ensurePromise;
};

export const isProfileRoom = (name) =>
    String(name || "").trim().toLowerCase() === PROFILE_ROOM.toLowerCase();

const clip = (value, max) => String(value ?? "").trim().slice(0, max);

const normalize = (data) => ({
    fullName: clip(data?.fullName, 100),
    email: clip(data?.email, 100),
    phone: clip(data?.phone, 30),
    bio: clip(data?.bio, 160),
});

export const publishProfile = async (profile) => {
    await ensureProfileRoom();
    await sendRoomChatMessage(
        PROFILE_ROOM,
        `${PROFILE_PREFIX}${JSON.stringify(normalize(profile))}`
    );
};

export const parseProfileMessage = (mes) => {
    if (typeof mes !== "string" || !mes.startsWith(PROFILE_PREFIX)) return undefined;
    try {
        const data = JSON.parse(mes.slice(PROFILE_PREFIX.length));
        if (!data || typeof data !== "object") return undefined;
        return normalize(data);
    } catch {
        return undefined;
    }
};