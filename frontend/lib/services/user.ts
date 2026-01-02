import api from '@/lib/api';

export interface UserProfile {
    id: string;
    email: string;
    full_name?: string;
    role: string;
    status: string;
    created_at: string;
    remaining_seconds: number;
    remaining_minutes: number;
    current_plan?: string;
    cancel_at_period_end?: boolean;
}

export const userService = {
    async getMe(): Promise<UserProfile> {
        const response = await api.get<UserProfile>('/auth/me');
        return response.data;
    },

    async updateMe(data: { full_name?: string }): Promise<UserProfile> {
        const response = await api.patch<UserProfile>('/users/me', data);
        return response.data;
    },

    async deleteAccount(reason?: string): Promise<void> {
        // Try soft delete first
        await api.delete('/users/me');
    },

    async requestPasswordReset(email: string): Promise<{ reset_token: string }> {
        const response = await api.post('/auth/request-password-reset', { email });
        return response.data;
    },

    async resetPassword(token: string, newPassword: string): Promise<void> {
        await api.post('/auth/reset-password', {
            token,
            new_password: newPassword,
            confirm_password: newPassword
        });
    }
};
