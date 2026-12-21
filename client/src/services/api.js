import axios from 'axios';

const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
const API_BASE_URL = import.meta.env.VITE_API_URL ||
    (isLocal ? 'http://localhost:5000/api' : 'https://crop-backend-avko.onrender.com/api');

const api = axios.create({
    baseURL: API_BASE_URL,
    headers: {
        'Content-Type': 'application/json',
    },
});

export const detectDisease = async (imageFile, location = null, crop = '') => {
    const formData = new FormData();
    formData.append('image', imageFile);
    if (crop && crop !== 'Auto-Detect') {
        formData.append('crop', crop);
    }
    if (location) {
        formData.append('lat', location.lat);
        formData.append('lon', location.lon);
    }

    const performDetection = async () => {
        try {
            const response = await api.post('/detect', formData, {
                headers: { 'Content-Type': 'multipart/form-data' },
                timeout: 180000 // 180s for job submission allow backend to wake AI up
            });
            return response.data;
        } catch (error) {
            console.error("Detection submission failed:", error.message);
            throw error;
        }
    };

    return performDetection();
};

export const getHistory = async () => {
    const response = await api.get('/predictions');
    return response.data;
};

export const savePrediction = async (predictionData) => {
    const response = await api.post('/predictions', predictionData);
    return response.data;
};

export const deletePrediction = async (id) => {
    const response = await api.delete(`/predictions/${id}`);
    return response.data;
};

export const getPosts = async () => {
    const response = await api.get('/community');
    return response.data;
};

export const createPost = async (content, author, avatar, metadata = {}) => {
    const response = await api.post('/community', { content, author, avatar, ...metadata });
    return response.data;
};

export const normalizeConfidencePct = (raw) => {
    const num = Number(raw);
    if (!Number.isFinite(num) || num < 0) return null;
    const pct = num <= 1 ? num * 100 : num;
    return Math.min(100, Math.round(pct * 100) / 100);
};

export const updatePost = async (id, content, userId) => {
    const response = await api.put(`/community/${id}`, { content, userId });
    return response.data;
};

export const deletePost = async (id) => {
    const response = await api.delete(`/community/${id}`);
    return response.data;
};

export const likePost = async (id, userId = null) => {
    const response = await api.post(`/community/${id}/like`, { userId });
    return response.data;
};

export const commentPost = async (id, text, author, userId = null) => {
    const response = await api.post(`/community/${id}/comment`, { text, author, userId });
    return response.data;
};

export const updateComment = async (postId, commentIndex, text, userId = null) => {
    const response = await api.put(`/community/${postId}/comment/${commentIndex}`, { text, userId });
    return response.data;
};

export const deleteComment = async (postId, commentIndex, userId = null) => {
    const response = await api.delete(`/community/${postId}/comment/${commentIndex}`, { data: { userId } });
    return response.data;
};

export const toggleSolvedPost = async (id, commentIndex, userId = null) => {
    const response = await api.post(`/community/${id}/solve`, { commentIndex, userId });
    return response.data;
};

export const reportPost = async (id) => {
    const response = await api.post(`/community/${id}/report`);
    return response.data;
};

export const cleanLocationName = (name) => {
    if (!name || typeof name !== 'string') return name;
    const parts = name.split(',').map(p => p.trim());
    const seen = new Set();
    const final = [];
    parts.forEach(p => {
        const norm = p.toLowerCase().replace(/\s/g, '');
        if (!norm || norm === 'india') return;
        let isDup = false;
        seen.forEach(s => {
            if (norm.includes(s) || s.includes(norm)) isDup = true;
            // Also dedupe common mandal/district keywords
            if (norm.includes('mandal') || norm.includes('tehsil') || norm.includes('district')) {
                const base = norm.replace('mandal', '').replace('tehsil', '').replace('district', '');
                if (s.includes(base) || base.includes(s)) isDup = true;
            }
        });
        if (!isDup) {
            final.push(p);
            seen.add(norm);
        }
    });
    return final.slice(0, 4).join(", ");
};

export const getWeather = async (lat, lon, cb = null) => {
    const params = { lat, lon };
    if (cb) params.cb = cb;
    const response = await api.get('/weather', { params });
    const data = response.data;
    if (data.name) data.name = cleanLocationName(data.name);
    return data;
};

export const getWeatherForecast = async (lat, lon, force = false) => {
    const params = { lat, lon };
    if (force) params.force = 1;
    const response = await api.get('/weather/forecast', { params });
    return response.data;
};

export const getMandiPrices = async (withMeta = false, force = false) => {
    const params = {};
    if (withMeta) params.meta = 1;
    if (force) params.force = 1;
    const response = await api.get('/mandi', { params: Object.keys(params).length ? params : undefined });
    return response.data;
};

export const getOutbreaks = async () => {
    const response = await api.get('/outbreaks');
    return response.data;
};

export const getShops = async () => {
    const response = await api.get('/shops');
    return response.data;
};

export const getProducts = async () => {
    const response = await api.get('/products');
    return response.data;
};

export const getHealth = async () => {
    try {
        const response = await api.get('/health');
        return response.data;
    } catch {
        return { server: 'offline', ai: 'offline' };
    }
};

export const getSchemes = async () => {
    try {
        const response = await api.get('/schemes');
        return response.data;
    } catch {
        return [];
    }
};

export const resetPasswordPhone = async (token, phone, newPassword) => {
    const response = await api.post('/auth/reset-password-phone', { token, phone, newPassword });
    return response.data;
};

export const forgotPasswordPhone = async (phone) => {
    const response = await api.post('/auth/forgot-password-phone', { phone });
    return response.data;
};

export default api;

