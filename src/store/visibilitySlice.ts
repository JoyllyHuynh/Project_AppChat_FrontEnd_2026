import { createAsyncThunk, createSlice } from "@reduxjs/toolkit";
import { AVATAR_ROOM, ensureAvatarRoom } from "../features/chat/services/avatarRoomService";
import { getRoomChatMessages } from "../features/chat/services/chatSocketService";
import { parseVisibilityMessage } from "../features/presence/services/visibilityService.ts";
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

export const fetchVisibility = createAsyncThunk<Record<string, boolean>, void>("visibility/fetch", async () => {
    await ensureAvatarRoom();

    const latest: Record<string, { time: number; visible: boolean }> = {};

    for (let page = 1; page <= MAX_PAGES; page += 1) {
        const data = await getRoomChatMessages(AVATAR_ROOM, page);
        const messages = Array.isArray(data?.messages) ? data.messages : [];

        messages.forEach((message) => {
            const visible = parseVisibilityMessage(message.mes);
            const sender = String(message.name || "").trim().toLowerCase();
            if (visible === undefined || !sender) return;

            const time = toTime(message.createAt || message.createTime);
            if (!latest[sender] || time >= latest[sender].time) {
                latest[sender] = { time, visible };
            }
        });

        if (messages.length < PAGE_SIZE) break;
    }

    return Object.fromEntries(
        Object.entries(latest).map(([name, item]) => [name, !item.visible])
    );
});

const visibilitySlice = createSlice({
    name: "visibility",
    initialState: { hiddenByUser: {} },
    reducers: {
        setVisibility(state, { payload }: PayloadAction<{ username: string; visible: boolean }>) {
            state.hiddenByUser[payload.username] = !payload.visible;
        },
    },
    extraReducers: (builder) => {
        builder.addCase(fetchVisibility.fulfilled, (state, { payload }) => {
            state.hiddenByUser = { ...payload, ...state.hiddenByUser };
        });
    },
});

export const { setVisibility } = visibilitySlice.actions;
export default visibilitySlice.reducer;