import { configureStore } from "@reduxjs/toolkit";
import notificationReducer from "../features/notifications/notificationSlice.ts";

import authReducer from "../store/authSlice";
import avatarReducer from "../store/avatarSlice";
import userReducer from "../features/user/userSlice";
import chatReducer from "../features/chat/chatSlice";
import settingsReducer from "../features/settings/settingsSlice.ts";
import presenceReducer from "../features/presence/presenceSlice.ts";
import visibilityReducer from "../store/visibilitySlice";
import profileReducer from "../store/profileSlice";

export const store = configureStore({
    reducer: {
        auth: authReducer,
        avatar: avatarReducer,
        user: userReducer,
        chat: chatReducer,
        notifications: notificationReducer,
        settings: settingsReducer,
        presence: presenceReducer,
        visibility: visibilityReducer,
        profiles: profileReducer,
    }
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;