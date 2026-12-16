import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import authService from '../features/auth/services/authService';

interface AuthUser {
    id?: string;
    username?: string;
    fullName?: string;
    email?: string;
    phone?: string;
    bio?: string;
    avatar?: string | null;
    status?: string;
    [key: string]: unknown;
}

interface AuthCredentials {
    username: string;
    password: string;
    remember?: boolean;
}

interface PasswordChangePayload {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
}

interface AuthState {
    user: AuthUser | null;
    initializing: boolean;
    loading: boolean;
    saving: boolean;
    error: string | null;
}

export const login = createAsyncThunk<AuthUser, AuthCredentials, { rejectValue: string }>(
    'auth/login',
    async (data, { rejectWithValue }) => {
        try {
            return await authService.login({ ...data, remember: data.remember ?? false });
        } catch (err) {
            return rejectWithValue(err instanceof Error ? err.message : 'Something went wrong. Try again.');
        }
    }
);
export const register = createAsyncThunk<AuthUser, AuthCredentials & { confirmPassword: boolean | string; agree: boolean }, { rejectValue: string }>(
    'auth/register',
    async (data, { rejectWithValue }) => {
        try {
            return await authService.register(data);
        } catch (err) {
            return rejectWithValue(err instanceof Error ? err.message : 'Something went wrong. Try again.');
        }
    }
);
export const logout = createAsyncThunk<boolean, void, { rejectValue: string }>(
    'auth/logout',
    async (_, { rejectWithValue }) => {
        try {
            return await authService.logout();
        } catch (err) {
            return rejectWithValue(err instanceof Error ? err.message : 'Something went wrong. Try again.');
        }
    }
);
export const restoreSession = createAsyncThunk<AuthUser | null, void, { rejectValue: string }>(
    'auth/restoreSession',
    async (_, { rejectWithValue }) => {
        try {
            return await authService.restoreSession();
        } catch (err) {
            return rejectWithValue(err instanceof Error ? err.message : 'Something went wrong. Try again.');
        }
    }
);
export const updateProfile = createAsyncThunk<AuthUser, Record<string, unknown>, { rejectValue: string }>(
    'auth/updateProfile',
    async (patch, { getState, rejectWithValue }) => {
        try {
            const state = getState() as { auth: AuthState };
            if (!state.auth.user) throw new Error('No active session.');
            return await authService.updateProfile(state.auth.user.id, patch);
        } catch (err) {
            return rejectWithValue(err instanceof Error ? err.message : 'Something went wrong. Try again.');
        }
    }
);
export const setUserStatus = createAsyncThunk<AuthUser, string, { rejectValue: string }>(
    'auth/setUserStatus',
    async (status, { getState, rejectWithValue }) => {
        try {
            const state = getState() as { auth: AuthState };
            if (!state.auth.user) throw new Error('No active session.');
            return await authService.setStatus(state.auth.user.id, status);
        } catch (err) {
            return rejectWithValue(err instanceof Error ? err.message : 'Something went wrong. Try again.');
        }
    }
);
export const changePassword = createAsyncThunk<boolean, PasswordChangePayload, { rejectValue: string }>(
    'auth/changePassword',
    async (data, { getState, rejectWithValue }) => {
        try {
            const state = getState() as { auth: AuthState };
            if (!state.auth.user) throw new Error('No active session.');
            return await authService.changePassword(state.auth.user.id, data);
        } catch (err) {
            return rejectWithValue(err instanceof Error ? err.message : 'Something went wrong. Try again.');
        }
    }
);

const initialUser = authService.getSession();
const initialState = {
    user: initialUser,
    initializing: Boolean(initialUser),
    loading: false,
    saving: false,
    error: null,
};

const authSlice = createSlice({
    name: 'auth',
    initialState,
    reducers: {
        clearAuthFeedback(state) {
            state.error = null;
        },
        sessionExpired(state) {
            state.user = null;
        },
    },
    extraReducers: (builder) => {
        [login, register, logout].forEach((thunk) => {
            builder
                .addCase(thunk.pending, (s) => {
                    s.loading = true;
                    s.error = null;
                })
                .addCase(thunk.rejected, (s, a) => {
                    s.loading = false;
                    s.error = a.payload;
                });
        });

        [updateProfile, changePassword].forEach((thunk) => {
            builder
                .addCase(thunk.pending, (s) => {
                    s.saving = true;
                })
                .addCase(thunk.rejected, (s) => {
                    s.saving = false;
                });
        });

        builder
            .addCase(login.fulfilled, (s, a) => {
                s.loading = false;
                s.user = a.payload;
            })
            .addCase(register.fulfilled, (s, a) => {
                s.loading = false;
                s.user = a.payload;
            })
            .addCase(logout.fulfilled, (s) => {
                s.loading = false;
                s.user = null;
            })
            .addCase(restoreSession.pending, (s) => {
                s.initializing = true;
                s.error = null;
            })
            .addCase(restoreSession.fulfilled, (s, a) => {
                s.initializing = false;
                s.user = a.payload;
            })
            .addCase(restoreSession.rejected, (s, a) => {
                s.initializing = false;
                s.user = null;
                s.error = a.payload;
            })
            .addCase(updateProfile.fulfilled, (s, a) => {
                s.saving = false;
                s.user = a.payload;
            })
            .addCase(changePassword.fulfilled, (s) => {
                s.saving = false;
            })
            .addCase(setUserStatus.fulfilled, (s, a) => {
                s.user = a.payload;
            });
    },
});

export const { clearAuthFeedback, sessionExpired } = authSlice.actions;
export default authSlice.reducer;