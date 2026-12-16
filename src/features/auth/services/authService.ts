import * as mock from './authMockService';
import * as socket from './authSocketApi';

const mode = import.meta.env.VITE_API_MODE || 'mock';

type AuthService = typeof mock & typeof socket;

const authService = (mode === 'socket' ? socket : mock) as AuthService;

export default authService;