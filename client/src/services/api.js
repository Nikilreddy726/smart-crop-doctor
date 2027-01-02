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

export const detectDisease = async (imageFile, location = null, crop = '', options = {}) => {
    const formData = new FormData();
    formData.append('image', imageFile);
    if (options.closeupFile) {
        formData.append('closeup', options.closeupFile);
    }
    if (crop && crop !== 'Auto-Detect') {
        formData.append('crop', crop);
    }
    if (options.plantPart) {
        formData.append('plantPart', options.plantPart);
    }
    if (Array.isArray(options.symptoms) && options.symptoms.length > 0) {
        formData.append('symptoms', JSON.stringify(options.symptoms));
    }
    if (options.weather) {
        formData.append('weather', options.weather);
    }
    if (options.userId) {
        formData.append('userId', options.userId);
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

export const submitDetectionFeedback = async (payload) => {
    const response = await api.post('/detect/feedback', payload);
    return response.data;
};

export const getHistory = async (userId = null) => {
    if (!userId) return [];
    const response = await api.get('/predictions', { params: { userId } });
    return response.data;
};

export const savePrediction = async (predictionData) => {
    const response = await api.post('/predictions', predictionData);
    return response.data;
};

export const deletePrediction = async (id, userId = null) => {
    const response = await api.delete(`/predictions/${id}`, {
        params: userId ? { userId } : undefined
    });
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

const wmoToCondition = (code) => {
    const c = Number(code);
    if (c === 0) return { label: 'Clear Sky', icon: 'sun' };
    if (c === 1 || c === 2) return { label: 'Partly Cloudy', icon: 'partly' };
    if (c === 3) return { label: 'Overcast', icon: 'cloud' };
    if (c === 45 || c === 48) return { label: 'Foggy', icon: 'fog' };
    if (c >= 51 && c <= 57) return { label: 'Drizzle', icon: 'drizzle' };
    if (c >= 61 && c <= 67) return { label: 'Rain', icon: 'rain' };
    if (c >= 71 && c <= 77) return { label: 'Snow', icon: 'cloud' };
    if (c >= 80 && c <= 82) return { label: 'Rain Showers', icon: 'rain' };
    if (c >= 95) return { label: 'Thunderstorm', icon: 'storm' };
    return { label: 'Cloudy', icon: 'cloud' };
};

const fetchOpenMeteoDirect = async (lat, lon) => {
    const parsedLat = Number.isFinite(parseFloat(lat)) ? parseFloat(lat) : 16.3067;
    const parsedLon = Number.isFinite(parseFloat(lon)) ? parseFloat(lon) : 80.4365;
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${parsedLat}&longitude=${parsedLon}`
        + `&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,cloud_cover,surface_pressure,wind_speed_10m`
        + `&hourly=temperature_2m,relative_humidity_2m,precipitation_probability,precipitation,wind_speed_10m,cloud_cover,weather_code,uv_index,dew_point_2m`
        + `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,uv_index_max,sunrise,sunset`
        + `&timezone=auto&forecast_days=7`;
    const res = await axios.get(url, { timeout: 12000 });
    const d = res.data;

    const currentTime = d.current?.time || '';
    const hourlyTimes = d.hourly?.time || [];
    let startIdx = hourlyTimes.findIndex(ts => ts >= currentTime.slice(0, 13));
    if (startIdx < 0) startIdx = 0;

    const hourly = [];
    for (let i = startIdx; i < Math.min(startIdx + 24, hourlyTimes.length); i++) {
        const cond = wmoToCondition(d.hourly.weather_code?.[i]);
        hourly.push({
            time: hourlyTimes[i],
            temp: Math.round(d.hourly.temperature_2m?.[i] ?? 0),
            humidity: Math.round(d.hourly.relative_humidity_2m?.[i] ?? 0),
            rainProb: Math.round(d.hourly.precipitation_probability?.[i] ?? 0),
            rainMm: Number((d.hourly.precipitation?.[i] ?? 0).toFixed(1)),
            windKmh: Math.round(d.hourly.wind_speed_10m?.[i] ?? 0),
            cloudCover: Math.round(d.hourly.cloud_cover?.[i] ?? 0),
            uv: Number((d.hourly.uv_index?.[i] ?? 0).toFixed(1)),
            dewPoint: Math.round(d.hourly.dew_point_2m?.[i] ?? 0),
            condition: cond.label,
            icon: cond.icon,
        });
    }

    const dailyTimes = d.daily?.time || [];
    const daily = dailyTimes.map((dateStr, i) => {
        const cond = wmoToCondition(d.daily.weather_code?.[i]);
        const maxWind = Math.round(d.daily.wind_speed_10m_max?.[i] ?? 0);
        const rainProb = Math.round(d.daily.precipitation_probability_max?.[i] ?? 0);
        const maxTemp = Math.round(d.daily.temperature_2m_max?.[i] ?? 0);
        const minTemp = Math.round(d.daily.temperature_2m_min?.[i] ?? 0);
        const rainSum = Number((d.daily.precipitation_sum?.[i] ?? 0).toFixed(1));
        const uvMax = Number((d.daily.uv_index_max?.[i] ?? 0).toFixed(1));

        let sprayRating = 'Optimal';
        let sprayReason = 'Low wind & rain risk';
        if (rainProb >= 60 || rainSum >= 5 || maxWind > 20) {
            sprayRating = 'Avoid';
            sprayReason = rainProb >= 60 || rainSum >= 5 ? 'High rain wash-off risk' : 'Strong wind drift risk';
        } else if (rainProb >= 30 || maxWind > 12 || maxTemp > 36) {
            sprayRating = 'Caution';
            sprayReason = maxTemp > 36 ? 'High heat evaporation risk' : maxWind > 12 ? 'Moderate wind drift' : 'Possible light showers';
        }

        return {
            date: dateStr,
            tempMax: maxTemp,
            tempMin: minTemp,
            rainProb,
            rainMm: rainSum,
            windMaxKmh: maxWind,
            uvMax,
            sunrise: d.daily.sunrise?.[i] || null,
            sunset: d.daily.sunset?.[i] || null,
            condition: cond.label,
            icon: cond.icon,
            sprayRating,
            sprayReason,
        };
    });

    const curCond = wmoToCondition(d.current?.weather_code);
    return {
        coord: { lat: parsedLat, lon: parsedLon },
        timezone: d.timezone || 'Asia/Kolkata',
        current: {
            temp: Math.round(d.current?.temperature_2m ?? 0),
            feelsLike: Math.round(d.current?.apparent_temperature ?? 0),
            humidity: Math.round(d.current?.relative_humidity_2m ?? 0),
            windKmh: Math.round(d.current?.wind_speed_10m ?? 0),
            cloudCover: Math.round(d.current?.cloud_cover ?? 0),
            pressure: Math.round(d.current?.surface_pressure ?? 0),
            rainMm: Number((d.current?.precipitation ?? 0).toFixed(1)),
            condition: curCond.label,
            icon: curCond.icon,
        },
        hourly,
        daily,
        source: 'live',
        fetchedAt: new Date().toISOString(),
    };
};

export const getWeatherForecast = async (lat, lon, force = false) => {
    try {
        const params = { lat, lon };
        if (force) params.force = 1;
        const response = await api.get('/weather/forecast', { params, timeout: 10000 });
        if (response.data && Array.isArray(response.data.daily) && response.data.daily.length > 0) {
            return response.data;
        }
    } catch {
        // Backend rate-limited / unavailable (e.g. Render shared IP) — fall through to direct Open-Meteo
    }
    return fetchOpenMeteoDirect(lat, lon);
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

export const createShop = async (shopData) => {
    const response = await api.post('/shops', shopData);
    return response.data;
};

export const getNearbyShops = async (lat, lon, radius = 10) => {
    const response = await api.get('/shops/nearby', { params: { lat, lon, radius }, timeout: 20000 });
    return response.data;
};

export const getProducts = async () => {
    const response = await api.get('/products');
    return response.data;
};

export const getProfitCycles = async (userId) => {
    const response = await api.get('/profit-cycles', { params: { userId } });
    return response.data;
};

export const saveProfitCycle = async (cycle) => {
    const response = await api.post('/profit-cycles', cycle);
    return response.data;
};

export const deleteProfitCycle = async (id, userId) => {
    const response = await api.delete(`/profit-cycles/${encodeURIComponent(id)}`, { params: { userId } });
    return response.data;
};

// Cross-device User Preferences Sync
export const getUserPrefs = async (uid) => {
    const response = await api.get(`/user-prefs/${encodeURIComponent(uid)}`);
    return response.data;
};

export const saveUserPrefs = async (uid, prefs) => {
    const response = await api.put(`/user-prefs/${encodeURIComponent(uid)}`, prefs);
    return response.data;
};

// Secure Admin API Helpers (require Firebase ID token of whitelisted admin email)
const authHeaders = (idToken) => ({ headers: { Authorization: `Bearer ${idToken}` } });

export const getAdminOverview = async (idToken) => {
    const response = await api.get('/admin/overview', authHeaders(idToken));
    return response.data;
};

export const getAdminUsers = async (idToken) => {
    const response = await api.get('/admin/users', authHeaders(idToken));
    return response.data;
};

export const toggleAdminUserDisabled = async (idToken, uid, disabled) => {
    const response = await api.post(`/admin/users/${encodeURIComponent(uid)}/toggle`, { disabled }, authHeaders(idToken));
    return response.data;
};

export const recycleAdminUser = async (idToken, uid) => {
    const response = await api.post(`/admin/users/${encodeURIComponent(uid)}/recycle`, {}, authHeaders(idToken));
    return response.data;
};

export const restoreAdminUser = async (idToken, uid) => {
    const response = await api.post(`/admin/users/${encodeURIComponent(uid)}/restore`, {}, authHeaders(idToken));
    return response.data;
};

export const permanentDeleteAdminUser = async (idToken, uid) => {
    const response = await api.delete(`/admin/users/${encodeURIComponent(uid)}/permanent`, authHeaders(idToken));
    return response.data;
};

export const getAdminShops = async (idToken) => {
    const response = await api.get('/admin/shops', authHeaders(idToken));
    return response.data;
};

export const deleteAdminShop = async (idToken, id) => {
    const response = await api.delete(`/admin/shops/${encodeURIComponent(id)}`, authHeaders(idToken));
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

export const askCropBot = async ({ message, lang = 'en', history = [], page = '', userName = '', userId = '', lat = null, lon = null, weatherSnapshot = null }) => {
    const response = await api.post('/chat', { message, lang, history, page, userName, userId, lat, lon, weatherSnapshot }, { timeout: 20000 });
    return response.data;
};

export const forgotPasswordEmail = async (email) => {
    const response = await api.post('/auth/forgot-password-email', { email }, { timeout: 6000 });
    return response.data;
};

export default api;

