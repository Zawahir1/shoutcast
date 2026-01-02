import api from '@/lib/api';

export interface SessionSummary {
    id: string;
    mode: string;
    status: string;
    source_language: string;
    target_language: string;
    started_at: string;
    ended_at?: string;
    total_input_seconds?: number;
    total_output_seconds?: number;
    total_segments?: number;
}

export interface SessionDetail extends SessionSummary {
    source_voice_id?: string;
    target_voice_id?: string;
}

export interface TranscriptSegment {
    id: number;
    index_in_session: number;
    start_ms?: number;
    end_ms?: number;
    original_text: string;
    original_lang: string;
    translated_text?: string;
    translated_lang?: string;
    created_at: string;
}

export interface AudioFile {
    id: string;
    role: string;
    storage_provider: string;
    bucket: string;
    object_key: string;
    duration_seconds?: number;
    mime_type?: string;
    sample_rate?: number;
    language?: string;
    created_at: string;
}

export interface UsageSummary {
    granted_seconds: number;
    used_seconds: number;
    remaining_seconds: number;
    remaining_minutes: number;
    total_sessions: number;
    total_sessions_this_month: number;
    total_input_seconds: number;
    total_input_seconds_this_month: number;
}

export const sessionService = {
    async getSessions(limit: number = 50, offset: number = 0): Promise<SessionSummary[]> {
        const response = await api.get<SessionSummary[]>('/sessions', {
            params: { limit, offset }
        });
        return response.data;
    },

    async getSession(id: string): Promise<SessionDetail> {
        const response = await api.get<SessionDetail>(`/sessions/${id}`);
        return response.data;
    },

    async getSessionSegments(id: string): Promise<TranscriptSegment[]> {
        const response = await api.get<TranscriptSegment[]>(`/sessions/${id}/segments`);
        return response.data;
    },

    async getSessionAudio(id: string): Promise<AudioFile[]> {
        const response = await api.get<AudioFile[]>(`/sessions/${id}/audio`);
        return response.data;
    },

    async deleteSession(id: string): Promise<void> {
        await api.delete(`/sessions/${id}`);
    },

    async getUsage(): Promise<UsageSummary> {
        const response = await api.get<UsageSummary>('/usage/me');
        return response.data;
    }
};
