import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import { AVATAR_ROOM, ensureAvatarRoom, parseAvatarMessage } from "../features/chat/services/avatarRoomService";
import { getRoomChatMessages } from "../features/chat/services/chatSocketService";
import type { PayloadAction } from "@reduxjs/toolkit";

const PAGE_SIZE = 50;
const MAX_PAGES = 5;

const toTime = (message) => {
    const raw = String(message.createAt || message.createTime || "").trim();
    if (!raw) return 0;
    const hasZone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw);
    const time = new Date(hasZone ? raw : raw.replace(" ", "T") + "Z").getTime();
    return Number.isNaN(time) ? 0 : time;
};

export const fetchAvatars = createAsyncThunk<Record<string, string>, void, { rejectValue: string }>(
    "avatar/fetchAll",
    async (_, { rejectWithValue }) => {
        try {
            await ensureAvatarRoom();

            const latest: Record<string, { time: number; url: string }> = {};

            for (let page = 1; page <= MAX_PAGES; page++) {
                const { messages } = await getRoomChatMessages(AVATAR_ROOM, page);

                messages.forEach((message) => {
                    const url = parseAvatarMessage(message.mes);
                    const user = String(message.name || "").trim().toLowerCase();
                    if (url === undefined || !user) return;

                    const time = toTime(message);
                    if (!latest[user] || time > latest[user].time) {
                        latest[user] = { time, url };
                    }
                });

                if (messages.length < PAGE_SIZE) break;
            }

            const result = Object.fromEntries(
                Object.entries(latest).map(([user, item]) => [user, item.url])
            );
            console.log("[AVATAR] Loaded:", result);
            return result;
        } catch (error) {
            console.error("[AVATAR] Load failed:", error);
            return rejectWithValue(error.message);
        }
    }
);

const avatarSlice = createSlice({
    name: "avatar",
    initialState: { byUser: {}, loaded: false },
    reducers: {
        setAvatar(state, { payload }: PayloadAction<{ username: string; url: string }>) {
            state.byUser[payload.username] = payload.url;
        },
    },
    extraReducers: (builder) => {
        builder.addCase(fetchAvatars.fulfilled, (state, { payload }) => {
            state.byUser = { ...payload, ...state.byUser };
            state.loaded = true;
        });
    },
});

export const { setAvatar } = avatarSlice.actions;
export default avatarSlice.reducer;