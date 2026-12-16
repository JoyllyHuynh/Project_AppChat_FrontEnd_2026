import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import { PROFILE_ROOM, ensureProfileRoom, parseProfileMessage } from "../features/chat/services/profileRoomService";
import { getRoomChatMessages } from "../features/chat/services/chatSocketService";
import type { PayloadAction } from "@reduxjs/toolkit";

const PAGE_SIZE = 50;
const MAX_PAGES = 5;

const toTime = (value) => {
    if (!value) return 0;
    const text = String(value).trim();
    const hasZone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(text);
    const time = new Date(hasZone ? text : text.replace(" ", "T") + "Z").getTime();
    return Number.isNaN(time) ? 0 : time;
};

export const fetchProfiles = createAsyncThunk<Record<string, Record<string, unknown>>, void>("profiles/fetch", async () => {
    await ensureProfileRoom();

    const latest: Record<string, { time: number; profile: Record<string, unknown> }> = {};

    for (let page = 1; page <= MAX_PAGES; page += 1) {
        const data = await getRoomChatMessages(PROFILE_ROOM, page);
        const messages = Array.isArray(data?.messages) ? data.messages : [];

        messages.forEach((message) => {
            const profile = parseProfileMessage(message.mes);
            const sender = String(message.name || "").trim().toLowerCase();
            if (!profile || !sender) return;

            const time = toTime(message.createAt || message.createTime);
            if (!latest[sender] || time >= latest[sender].time) {
                latest[sender] = { time, profile };
            }
        });

        if (messages.length < PAGE_SIZE) break;
    }

    return Object.fromEntries(
        Object.entries(latest).map(([name, item]) => [name, item.profile])
    );
});

const profileSlice = createSlice({
    name: "profiles",
    initialState: { byUser: {} },
    reducers: {
        setProfile(state, { payload }: PayloadAction<{ username: string; profile: Record<string, unknown> }>) {
            state.byUser[payload.username] = payload.profile;
        },
    },
    extraReducers: (builder) => {
        builder.addCase(fetchProfiles.fulfilled, (state, { payload }) => {
            state.byUser = { ...payload, ...state.byUser };
        });
    },
});

export const { setProfile } = profileSlice.actions;
export default profileSlice.reducer;