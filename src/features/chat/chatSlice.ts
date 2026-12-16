
import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";

import { getPeopleChatMessages, sendPeopleChatMessage, getRoomChatMessages, getRoomMembers, sendRoomChatMessage as sendRoomChatMessageService, } from "./services/chatSocketService";

interface ChatMessage {
    id?: string | number;
    name?: string;
    own?: string;
    senderId?: string;
    to?: string;
    mes?: string;
    type?: number;
    createAt?: string;
    _pending?: boolean;
    [key: string]: unknown;
}

interface ChatNameArg {
    name: string;
    page?: number;
}

interface ChatSendArg {
    to: string;
    mes: string;
    name: string;
}

interface ChatMember {
    id?: string | number;
    name?: string;
    username?: string;
    userName?: string;
    avatar?: string;
    avatarUrl?: string;
    [key: string]: unknown;
}

interface ChatThunkReject {
    name: string;
    message: string;
}

const parseMessageDate = (value: unknown): Date | null => {
    if (value == null) return null;

    if (typeof value === "number") {
        const date = new Date(value);
        return Number.isNaN(date.getTime()) ? null : date;
    }

    if (typeof value === "string") {
        const normalizedValue = value.trim();

        const hasTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(
            normalizedValue
        );

        const date = new Date(
            hasTimezone
                ? normalizedValue
                : normalizedValue.replace(" ", "T") + "Z"
        );

        return Number.isNaN(date.getTime()) ? null : date;
    }

    return null;
};

const hasMessageId = (message: ChatMessage): boolean =>
    message.id != null && String(message.id) !== "0";

const getMessageTimestamp = (message: ChatMessage): number => {
    const date = parseMessageDate(message.createAt);

    return date
        ? date.getTime()
        : Number.POSITIVE_INFINITY;
};

const normalizeText = (value) => String(value ?? "").trim().toLowerCase();
const getSender = (m: ChatMessage): string => normalizeText(m.name || m.own || m.senderId);

const areSameMessage = (first: ChatMessage, second: ChatMessage): boolean => {
    if (first._pending && second._pending) return false;

    const sameContent =
        getSender(first) === getSender(second) &&
        normalizeText(first.to) === normalizeText(second.to) &&
        String(first.mes ?? "").trim() === String(second.mes ?? "").trim();

    if (!sameContent) return false;

    const isPendingMatch = Boolean(first._pending) !== Boolean(second._pending);

    if (!isPendingMatch && hasMessageId(first) && hasMessageId(second)) {
        return String(first.id) === String(second.id);
    }

    const diff = Math.abs(
        getMessageTimestamp(first) - getMessageTimestamp(second)
    );

    if (!Number.isFinite(diff)) return false;

    return diff <= (isPendingMatch ? 60000 : 10000);
};

const mergeMessages = (currentMessages: ChatMessage[], newMessages: ChatMessage[]): ChatMessage[] => {
    const merged = [...currentMessages];

    newMessages.forEach((message) => {
        const duplicateIndex = merged.findIndex((current) =>
            areSameMessage(current, message)
        );

        if (duplicateIndex === -1) {
            const lookalike = merged.find(
                (c) =>
                    c.mes === message.mes &&
                    (c.name || c.own) === (message.name || message.own)
            );
            if (lookalike) {
                console.warn("[MERGE] near-duplicate kept", {
                    existing: lookalike,
                    incoming: message,
                    existingTs: getMessageTimestamp(lookalike),
                    incomingTs: getMessageTimestamp(message),
                });
            }
            merged.push(message);
            return;
        }

        const existingMessage = merged[duplicateIndex];

        if (existingMessage._pending && !message._pending) {
            merged[duplicateIndex] = {
                ...existingMessage,
                ...message,
                _pending: false,
            };
        } else if (!existingMessage._pending && message._pending) {
            merged[duplicateIndex] = {
                ...message,
                ...existingMessage,
                _pending: false,
            };
        } else {
            merged[duplicateIndex] = {
                ...existingMessage,
                ...message,
                _pending: message._pending ?? false,
            };
        }
    });

    return merged.sort((a, b) => {
        const ta = getMessageTimestamp(a);
        const tb = getMessageTimestamp(b);
        if (ta === tb) return 0;
        return ta < tb ? -1 : 1;
    });
};


export const fetchChatMessages = createAsyncThunk<
    { name: string; messages: ChatMessage[]; page: number },
    ChatNameArg,
    { rejectValue: ChatThunkReject }
>(
    "chat/fetchChatMessages",
    async ({ name, page = 1 }, { rejectWithValue }) => {
        try {
            const messages = await getPeopleChatMessages(name, page);

            return {
                name,
                messages,
                page,
            };
        } catch (error) {
            return rejectWithValue({
                name,
                message:
                    error.message || "Không thể tải lịch sử tin nhắn.",
            });
        }
    }
);

export const fetchRoomChatMessages = createAsyncThunk<
    { name: string; messages: ChatMessage[]; members: ChatMessage[] | null; owner: string; page: number },
    ChatNameArg,
    { rejectValue: ChatThunkReject }
>(
    "chat/fetchRoomChatMessages",
    async ({ name, page = 1 }, { rejectWithValue }) => {
        try {
            const result = await getRoomChatMessages(name, page);

            return {
                name,
                messages: result.messages,
                members: result.members,
                owner: result.owner,
                page,
            };
        } catch (error) {
            return rejectWithValue({
                name,
                message:
                    error.message || "Unable to load room messages.",
            });
        }
    }
);

export const fetchRoomMembers = createAsyncThunk<
    { name: string; members: ChatMessage[]; owner: string },
    { name: string },
    { rejectValue: ChatThunkReject }
>(
    "chat/fetchRoomMembers",
    async ({ name }, { rejectWithValue }) => {
        try {
            const { members, owner } = await getRoomMembers(name);

            return {
                name,
                members,
                owner,
            };
        } catch (error) {
            return rejectWithValue({
                name,
                message:
                    error.message ||
                    "Không thể tải danh sách thành viên nhóm.",
            });
        }
    }
);

export const sendRoomMessage = createAsyncThunk<
    ChatMessage,
    ChatSendArg,
    { rejectValue: string }
>(
    "chat/sendRoomMessage",
    async ({ to, mes, name }, { rejectWithValue }) => {
        try {
            const message = await sendRoomChatMessageService(to, mes);

            return {
                ...message,
                id: `temp-${Date.now()}-${Math.random()}`,
                name: name || "",
                own: name || "",
                senderId: name || "",
                to,
                type: 1,
                mes: mes.trim(),
                createAt: new Date().toISOString(),
                _pending: true,
            };
        } catch (error) {
            return rejectWithValue(
                error.message || "Unable to send room message."
            );
        }
    }
);

export const sendChatMessage = createAsyncThunk<
    ChatMessage,
    ChatSendArg,
    { rejectValue: string }
>(
    "chat/sendChatMessage",
    async ({ to, mes, name }, { rejectWithValue }) => {
        try {
            const message = await sendPeopleChatMessage(to, mes);

            return {
                ...message,
                id: `temp-${Date.now()}-${Math.random()}`,
                name: message.name || name || "",
                own: name || "",
                senderId: name || "",
                to: message.to || to,
                type: 0,
                mes: message.mes || mes.trim(),
                createAt: new Date().toISOString(),
                _pending: true,
            };
        } catch (error) {
            return rejectWithValue(
                error.message || "Không thể gửi tin nhắn."
            );
        }
    }
);

const chatSlice = createSlice({
    name: "chat",

    initialState: {
        messagesByUser: {} as Record<string, ChatMessage[]>,
        loadingByUser: {} as Record<string, boolean>,
        errorByUser: {} as Record<string, string | null>,
        messagesByRoom: {} as Record<string, ChatMessage[]>,
        membersByRoom: {} as Record<string, ChatMember[]>,
        loadingByRoom: {} as Record<string, boolean>,
        errorByRoom: {} as Record<string, string | null>,
        sendingRoom: false,
        sendRoomError: null,
        sending: false,
        sendError: null,
        ownerByRoom: {},
    },

    reducers: {
        clearChatMessages: (state, action) => {
            const name = action.payload;

            delete state.messagesByUser[name];
            delete state.loadingByUser[name];
            delete state.errorByUser[name];
        },
        removeRoomData: (state, action) => {
            const name = action.payload;
            if (!name) return;

            delete state.messagesByRoom[name];
            delete state.membersByRoom[name];
            delete state.loadingByRoom[name];
            delete state.errorByRoom[name];
            delete state.ownerByRoom[name];
        },

        receiveChatMessage: (state, action) => {
            const { conversationName, message } = action.payload;

            if (!conversationName || !message) return;

            state.messagesByUser[conversationName] = mergeMessages(
                state.messagesByUser[conversationName] || [],
                [message]
            );
        },

        receiveRoomChatMessage: (state, action) => {
            const { roomName, message } = action.payload;

            if (!roomName || !message) return;

            state.messagesByRoom[roomName] = mergeMessages(
                state.messagesByRoom[roomName] || [],
                [message]
            );
        },
    },

    extraReducers: (builder) => {
        builder
            .addCase(fetchChatMessages.pending, (state, action) => {
                const { name } = action.meta.arg;

                state.loadingByUser[name] = true;
                state.errorByUser[name] = null;
            })

            .addCase(fetchChatMessages.fulfilled, (state, action) => {
                const { name, messages } = action.payload;

                state.loadingByUser[name] = false;
                state.messagesByUser[name] = mergeMessages(
                    state.messagesByUser[name] || [],
                    messages
                );
                state.errorByUser[name] = null;
            })

            .addCase(fetchChatMessages.rejected, (state, action) => {
                const name =
                    action.payload?.name || action.meta.arg.name;

                state.loadingByUser[name] = false;
                state.errorByUser[name] =
                    action.payload?.message ||
                    action.error.message ||
                    "Không thể tải lịch sử tin nhắn.";
            })

            .addCase(sendChatMessage.pending, (state) => {
                state.sending = true;
                state.sendError = null;
            })

            .addCase(sendChatMessage.fulfilled, (state, action) => {
                state.sending = false;
                state.sendError = null;

                const message = action.payload;

                if (!message?.to || !message?.mes) return;

                const conversationName = message.to;

                state.messagesByUser[conversationName] = mergeMessages(
                    state.messagesByUser[conversationName] || [],
                    [message]
                );
            })

            .addCase(sendChatMessage.rejected, (state, action) => {
                state.sending = false;
                state.sendError =
                    action.payload || "Không thể gửi tin nhắn.";
            })

            .addCase(fetchRoomChatMessages.pending, (state, action) => {
                const { name } = action.meta.arg;

                state.loadingByRoom[name] = true;
                state.errorByRoom[name] = null;
            })

            .addCase(fetchRoomChatMessages.fulfilled, (state, action) => {
                const { name, messages, members, owner } = action.payload;

                state.loadingByRoom[name] = false;

                state.messagesByRoom[name] = mergeMessages(
                    state.messagesByRoom[name] || [],
                    messages
                );

                if (Array.isArray(members)) {
                    state.membersByRoom[name] = members;
                }

                if (owner) {
                    state.ownerByRoom[name] = owner;
                }

                state.errorByRoom[name] = null;
            })

            .addCase(fetchRoomChatMessages.rejected, (state, action) => {
                const name = action.payload?.name || action.meta.arg.name;

                state.loadingByRoom[name] = false;
                state.errorByRoom[name] =
                    action.payload?.message ||
                    action.error.message ||
                    "Unable to load room messages.";
            })

            .addCase(fetchRoomMembers.fulfilled, (state, action) => {
                const { name, members, owner } = action.payload;

                state.membersByRoom[name] = members;
                if (owner) {
                    state.ownerByRoom[name] = owner;
                }
            })

            .addCase(fetchRoomMembers.rejected, (state, action) => {
                console.error(
                    `[Redux] Cannot load members of ${action.payload?.name}:`,
                    action.payload?.message
                );
            })

            .addCase(sendRoomMessage.pending, (state) => {
                state.sendingRoom = true;
                state.sendRoomError = null;
            })

            .addCase(sendRoomMessage.fulfilled, (state, action) => {
                state.sendingRoom = false;
                state.sendRoomError = null;

                const message = action.payload;

                if (!message?.to || !message?.mes) return;

                const roomName = message.to;

                state.messagesByRoom[roomName] = mergeMessages(
                    state.messagesByRoom[roomName] || [],
                    [message]
                );
            })

            .addCase(sendRoomMessage.rejected, (state, action) => {
                state.sendingRoom = false;
                state.sendRoomError =
                    action.payload || "Unable to send room message.";
            });
    },
});

export const {
    clearChatMessages,
    receiveChatMessage,
    receiveRoomChatMessage,
    removeRoomData,
} = chatSlice.actions;

export default chatSlice.reducer;
