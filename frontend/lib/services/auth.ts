import api from '@/lib/api';

export interface User {
    id: string;
    email: string;
    full_name?: string;
    role: string;
    status: string;
    current_plan?: string;
}

export interface AuthResponse {
    access_token: string;
    user: User;
}

export const authService = {
    async login(email: string, password: string): Promise<AuthResponse> {
        const response = await api.post<AuthResponse>('/auth/login', { email, password });
        return response.data;
    },

    async register(email: string, password: string, full_name: string): Promise<User> {
        const response = await api.post<User>('/auth/register', { email, password, full_name });
        return response.data;
    },

    async requestPasswordReset(email: string): Promise<{ detail: string }> {
        const response = await api.post<{ detail: string }>('/auth/request-password-reset', { email });
        return response.data;
    },

    async resetPassword(token: string, new_password: string): Promise<{ detail: string }> {
        const response = await api.post<{ detail: string }>('/auth/reset-password', { token, new_password });
        return response.data;
    },

    async logout(): Promise<void> {
        await api.post('/auth/logout');
        localStorage.removeItem('token');
        localStorage.removeItem('user');
    },

    getCurrentUser(): User | null {
        if (typeof window === 'undefined') return null;
        const userStr = localStorage.getItem('user');
        if (!userStr) return null;
        try {
            return JSON.parse(userStr);
        } catch (e) {
            return null;
        }
    },

    async refreshUserProfile(): Promise<User | null> {
        try {
            const response = await api.get<User>('/auth/me'); // Assuming /auth/me exists and returns user profile
            const user = response.data;
            if (user) {
                localStorage.setItem('user', JSON.stringify(user));
                return user;
            }
        } catch (error) {
            console.error("Failed to refresh user profile:", error);
        }
        return null;
    }
};
