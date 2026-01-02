import api from '@/lib/api';

export interface Voice {
    id: string;
    provider: string;
    provider_voice_id: string;
    name: string;
    description?: string;
    kind: string;
    language_code?: string;
    is_active: boolean;
}

export const voiceService = {
    async getVoices(): Promise<Voice[]> {
        // Get both system default and user's cloned voices
        const response = await api.get<Voice[]>('/voices/me');
        return response.data;
    },

    async cloneVoice(data: {
        name: string;
        file: File;
        description?: string;
        language_code?: string;
    }): Promise<Voice> {
        const formData = new FormData();
        formData.append('name', data.name);
        formData.append('file', data.file);

        if (data.description) {
            formData.append('description', data.description);
        }

        if (data.language_code) {
            formData.append('language_code', data.language_code);
        }

        const response = await api.post<Voice>('/voices/clone', formData, {
            headers: {
                'Content-Type': 'multipart/form-data',
            },
        });

        return response.data;
    },

    async deleteVoice(voiceId: string): Promise<void> {
        await api.delete(`/voices/${voiceId}`);
    }
};
