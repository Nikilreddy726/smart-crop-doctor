const express = require('express');
const cors = require('cors');
const multer = require('multer');
const admin = require('firebase-admin');
const axios = require('axios');
const FormData = require('form-data');
require('dotenv').config();

const app = express();
const port = process.env.PORT || 5000;

let firebaseInitialized = false;
try {
    let serviceAccount;
    if (process.env.FIREBASE_SERVICE_ACCOUNT_BASE64) {
        serviceAccount = JSON.parse(Buffer.from(process.env.FIREBASE_SERVICE_ACCOUNT_BASE64, 'base64').toString('utf8'));
    } else if (process.env.FIREBASE_SERVICE_ACCOUNT) {
        serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
    } else {
        serviceAccount = require('./serviceAccountKey.json');
    }
    admin.initializeApp({
        credential: admin.credential.cert(serviceAccount),
        storageBucket: "smart-doctor-crop.firebasestorage.app"
    });
    firebaseInitialized = true;
} catch (e) {
    console.error("Firebase Service Account not found or invalid:", e.message);
}

const db = firebaseInitialized ? admin.firestore() : null;

app.use(cors());
app.use(express.json({ limit: '5mb' }));

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:8000';

app.get('/api/health', async (req, res) => {
    let aiStatus = 'offline';
    try {
        const aiRes = await axios.get(`${AI_SERVICE_URL}`, { timeout: 4000 });
        if (aiRes.status === 200) aiStatus = 'online';
    } catch (e) {
        // If it responds with anything, it's waking up or online
        if (e.response) aiStatus = 'online';
        else aiStatus = 'warming';
    }
    res.json({ server: 'online', version: '1.4.1', firebase: firebaseInitialized, ai: aiStatus });
});

app.get('/api/weather', async (req, res) => {
    let { lat, lon } = req.query;
    const API_KEY = process.env.OPENWEATHER_API_KEY;

    let ipFull = null;
    try {
        const xf = req.headers['x-forwarded-for'];
        const ip = xf ? xf.split(',')[0].trim() : req.socket.remoteAddress;
        const ipRes = await axios.get(`http://ip-api.com/json/${ip}?fields=status,lat,lon,city,regionName`, { timeout: 3000 });
        if (ipRes.data?.status === 'success') {
            ipFull = `${ipRes.data.city}, ${ipRes.data.regionName}`;
            if (!lat || !lon || lat === 'null' || lat === 'undefined') { lat = ipRes.data.lat; lon = ipRes.data.lon; }
        }
    } catch (e) { }

    const parsedLat = parseFloat(lat);
    const parsedLon = parseFloat(lon);
    const isActualGPS = Number.isFinite(parsedLat) && Number.isFinite(parsedLon);
    lat = isActualGPS ? parsedLat : 16.3067;
    lon = isActualGPS ? parsedLon : 80.4365;

    // --- India Bounding Box Check (Approx) ---
    // If it's a GPS coordinate, verify it's reasonably near India or the server will flag it.
    const isIndiaGPS = lat > 6.0 && lat < 38.0 && lon > 68.0 && lon < 98.0;

    let finalLocation = ipFull || "Your Location";
    let identifiedHierarchy = null;

    if (isActualGPS) {
        // ENGINE A: Nominatim
        for (const z of [18, 14, 10]) {
            if (identifiedHierarchy) break;
            try {
                const geo = await axios.get(`https://nominatim.openstreetmap.org/reverse?format=json&accept-language=en&lat=${lat}&lon=${lon}&zoom=${z}`, {
                    timeout: 7000,
                    headers: {
                        'User-Agent': 'SmartCropDoctor/2.2 (nikilreddy726@gmail.com)',
                        'Referer': 'https://smart-doctor-crop.web.app/',
                        'Accept-Language': 'en'
                    }
                });

                if (geo.data && geo.data.display_name) {
                    const a = geo.data.address || {};
                    // Strict India Filter for Reverse Geocoding
                    const cc = (a.country_code || "").toLowerCase();
                    if (cc && cc !== 'in' && cc !== 'india') {
                        // If it's not India, we stop trying to name it as an Indian village
                        identifiedHierarchy = "Outside Service Area (India Only)";
                        break;
                    }

                    const chunks = (geo.data.display_name || "").split(',').map(c => c.trim()).filter(c => c.toLowerCase() !== 'india' && !/^\d{5,6}$/.test(c));

                    let village = a.village || a.hamlet || a.town || a.suburb || a.neighbourhood || "";
                    let mandal = a.subdistrict || a.municipality || a.city_district || a.tehsil || "";
                    let district = a.state_district || a.district || a.county || "";
                    let state = a.state || (chunks.length > 0 ? chunks[chunks.length - 1] : "");

                    if (!district) { for (let i = chunks.length - 1; i >= 0; i--) if (chunks[i].toLowerCase().includes('district') || chunks.length - 2 === i) if (chunks[i] !== state) { district = chunks[i]; break; } }
                    if (!mandal || mandal === district) { for (let i = 0; i < chunks.length; i++) if (['mandal', 'tehsil', 'taluk', 'block'].some(x => chunks[i].toLowerCase().includes(x))) { mandal = chunks[i]; break; } }
                    if (!mandal || mandal === district) { const idx = chunks.indexOf(district); if (idx > 0) mandal = chunks[idx - 1]; }
                    if (!village || village === mandal || village === district) { for (let i = 0; i < Math.min(chunks.length, 3); i++) if (chunks[i] !== mandal && chunks[i] !== district && chunks[i] !== state && (!/^\d/.test(chunks[i]) || chunks[i].length > 4)) { village = chunks[i]; break; } }
                    if (!village) village = chunks[0] || "";

                    const slots = [village, mandal, district, state].filter(Boolean);
                    const clean = [];
                    const seenSet = new Set();
                    slots.forEach(val => {
                        const norm = val.toLowerCase().replace(/\s/g, '');
                        let isDup = false;
                        seenSet.forEach(prev => {
                            if (norm.includes(prev) || prev.includes(norm)) isDup = true;
                        });
                        if (!isDup) { clean.push(val); seenSet.add(norm); }
                    });
                    if (clean.length >= 2) identifiedHierarchy = clean.slice(0, 4).join(", ");
                }
            } catch (e) { }
        }

        // ENGINE B/C: Restricted to India only for crop intelligence
        if (!identifiedHierarchy && isIndiaGPS) {
            try {
                const bdc = await axios.get(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`, { timeout: 4000 });
                if (bdc.data && bdc.data.countryCode === 'IN') {
                    const b = bdc.data;
                    const v = b.locality || "";
                    const m = b.localityInfo?.administrative?.find(a => a.order === 4 || a.name.toLowerCase().includes('mandal'))?.name || "";
                    const d = b.city || b.localityInfo?.administrative?.find(a => a.order === 3)?.name || "";
                    const s = b.principalSubdivision || "";
                    const parts = [v, m, d, s].filter((val, i, a) => val && a.indexOf(val) === i);
                    if (parts.length >= 2) identifiedHierarchy = parts.join(", ");
                }
            } catch (e) { }
        }
    }

    if (API_KEY) {
        try {
            const wr = await axios.get(`https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&appid=${API_KEY}&units=metric`, { timeout: 7000 });
            const data = wr.data;

            // Final sanity check: if the OWM country is not India, flag it.
            if (data.sys?.country && data.sys.country !== 'IN') {
                data.name = "International Support Disabled";
                return res.json(data);
            }

            data.name = identifiedHierarchy || (data.name && data.name !== "Your Location" ? data.name : finalLocation);
            data.source = 'openweathermap';
            return res.json(data);
        } catch (e) {
            console.log("OpenWeatherMap error, falling back to live Open-Meteo:", e.response?.status || e.message);
        }
    }

    // Live Open-Meteo fallback (real meteorological data, no API key required)
    try {
        const omUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}`
            + `&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,cloud_cover,surface_pressure,wind_speed_10m`
            + `&timezone=auto`;
        const omRes = await axios.get(omUrl, { timeout: 8000 });
        const cur = omRes.data?.current;
        if (cur) {
            const cond = wmoToCondition(cur.weather_code);
            return res.json({
                name: identifiedHierarchy || finalLocation,
                coord: { lat, lon },
                sys: { country: isIndiaGPS ? 'IN' : '' },
                main: {
                    temp: cur.temperature_2m,
                    feels_like: cur.apparent_temperature,
                    humidity: cur.relative_humidity_2m,
                    pressure: Math.round(cur.surface_pressure ?? 0),
                },
                wind: {
                    speed: Number(((cur.wind_speed_10m ?? 0) / 3.6).toFixed(2)), // m/s to match OWM format
                },
                clouds: { all: cur.cloud_cover ?? 0 },
                weather: [{ main: cond.label, description: cond.label }],
                source: 'open-meteo',
            });
        }
    } catch (e) {
        console.error("Open-Meteo current weather fallback failed:", e.message);
    }

    res.status(503).json({ error: 'Weather services temporarily unavailable', name: identifiedHierarchy || finalLocation, coord: { lat, lon } });
});

// 7-day + 24-hour real agricultural forecast powered by Open-Meteo (free, no key required)
const forecastCache = new Map();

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

// WeatherAPI condition code -> normalized UI icon
const weatherApiCodeToIcon = (code) => {
    const c = Number(code);
    if (c === 1000) return 'sun';
    if (c === 1003) return 'partly';
    if (c === 1006 || c === 1009) return 'cloud';
    if (c === 1030 || c === 1135 || c === 1147) return 'fog';
    if ([1063, 1150, 1153, 1168, 1171].includes(c)) return 'drizzle';
    if ([1087, 1273, 1276, 1279, 1282].includes(c)) return 'storm';
    if ([1180, 1183, 1186, 1189, 1192, 1195, 1198, 1201, 1240, 1243, 1246].includes(c)) return 'rain';
    return 'cloud';
};

// Convert WeatherAPI astro time ("06:30 AM") + date ("2026-12-30") -> "2026-12-30T06:30"
const astroTimeToIso = (dateStr, astroTime) => {
    if (!dateStr || !astroTime) return null;
    const match = String(astroTime).trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
    if (!match) return null;
    let h = parseInt(match[1], 10);
    const m = match[2];
    const ampm = match[3].toUpperCase();
    if (ampm === 'PM' && h < 12) h += 12;
    if (ampm === 'AM' && h === 12) h = 0;
    return `${dateStr}T${String(h).padStart(2, '0')}:${m}`;
};

const fetchWeatherApiForecast = async (lat, lon) => {
    const key = (process.env.WEATHER_API_KEY || '').trim();
    if (!key) return null;
    const url = `https://api.weatherapi.com/v1/forecast.json?key=${encodeURIComponent(key)}&q=${lat},${lon}&days=7&aqi=no&alerts=no`;
    const waRes = await axios.get(url, { timeout: 10000 });
    const d = waRes.data;
    if (!d?.current || !Array.isArray(d?.forecast?.forecastday)) return null;

    const cur = d.current;
    const localTime = d.location?.localtime || '';
    const currentHourPrefix = localTime.length >= 13
        ? localTime.slice(0, 13).replace(' ', 'T')
        : '';

    const allHours = [];
    for (const day of d.forecast.forecastday) {
        for (const h of day.hour || []) {
            allHours.push(h);
        }
    }
    let startIdx = currentHourPrefix
        ? allHours.findIndex(h => String(h.time || '').replace(' ', 'T') >= currentHourPrefix)
        : 0;
    if (startIdx < 0) startIdx = 0;

    const hourly = allHours.slice(startIdx, startIdx + 24).map(h => ({
        time: String(h.time || '').replace(' ', 'T'),
        temp: Math.round(h.temp_c ?? 0),
        humidity: Math.round(h.humidity ?? 0),
        rainProb: Math.round(Math.max(Number(h.chance_of_rain ?? 0), Number(h.chance_of_snow ?? 0))),
        rainMm: Number((h.precip_mm ?? 0).toFixed(1)),
        windKmh: Math.round(h.wind_kph ?? 0),
        cloudCover: Math.round(h.cloud ?? 0),
        uv: Number((h.uv ?? 0).toFixed(1)),
        dewPoint: Math.round(h.dewpoint_c ?? 0),
        condition: h.condition?.text || 'Cloudy',
        icon: weatherApiCodeToIcon(h.condition?.code),
    }));

    const daily = d.forecast.forecastday.map(fd => {
        const day = fd.day || {};
        const maxWind = Math.round(day.maxwind_kph ?? 0);
        const rainProb = Math.round(Math.max(Number(day.daily_chance_of_rain ?? 0), Number(day.daily_chance_of_snow ?? 0)));
        const maxTemp = Math.round(day.maxtemp_c ?? 0);
        const minTemp = Math.round(day.mintemp_c ?? 0);
        const rainSum = Number((day.totalprecip_mm ?? 0).toFixed(1));
        const uvMax = Number((day.uv ?? 0).toFixed(1));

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
            date: fd.date,
            tempMax: maxTemp,
            tempMin: minTemp,
            rainProb,
            rainMm: rainSum,
            windMaxKmh: maxWind,
            uvMax,
            sunrise: astroTimeToIso(fd.date, fd.astro?.sunrise),
            sunset: astroTimeToIso(fd.date, fd.astro?.sunset),
            condition: day.condition?.text || 'Cloudy',
            icon: weatherApiCodeToIcon(day.condition?.code),
            sprayRating,
            sprayReason,
        };
    });

    return {
        coord: { lat, lon },
        timezone: d.location?.tz_id || 'Asia/Kolkata',
        provider: 'weatherapi',
        locationName: [d.location?.name, d.location?.region].filter(Boolean).join(', ') || null,
        current: {
            temp: Math.round(cur.temp_c ?? 0),
            feelsLike: Math.round(cur.feelslike_c ?? 0),
            humidity: Math.round(cur.humidity ?? 0),
            windKmh: Math.round(cur.wind_kph ?? 0),
            cloudCover: Math.round(cur.cloud ?? 0),
            pressure: Math.round(cur.pressure_mb ?? 0),
            rainMm: Number((cur.precip_mm ?? 0).toFixed(1)),
            condition: cur.condition?.text || 'Clear',
            icon: weatherApiCodeToIcon(cur.condition?.code),
        },
        hourly,
        daily,
    };
};

app.get('/api/weather/forecast', async (req, res) => {
    const parsedLat = parseFloat(req.query.lat);
    const parsedLon = parseFloat(req.query.lon);
    const lat = Number.isFinite(parsedLat) ? parsedLat : 16.3067;
    const lon = Number.isFinite(parsedLon) ? parsedLon : 80.4365;
    const force = req.query.force === '1' || req.query.force === 'true';

    const cacheKey = `${lat.toFixed(2)},${lon.toFixed(2)}`;
    const now = Date.now();
    const cached = forecastCache.get(cacheKey);
    const cacheMaxAge = force ? 30000 : 10 * 60 * 1000; // 30s cooldown on force, 10m default

    if (cached && now - cached.ts < cacheMaxAge) {
        return res.json({ ...cached.data, source: 'cache', fetchedAt: new Date(cached.ts).toISOString() });
    }

    // Tier 1: WeatherAPI.com (exact real-time conditions + 7-day forecast)
    if (process.env.WEATHER_API_KEY) {
        try {
            const waPayload = await fetchWeatherApiForecast(lat, lon);
            if (waPayload) {
                forecastCache.set(cacheKey, { ts: now, data: waPayload });
                return res.json({ ...waPayload, source: 'live', fetchedAt: new Date(now).toISOString() });
            }
        } catch (e) {
            console.warn('WeatherAPI.com forecast error, falling back to Open-Meteo:', e.response?.status || e.message);
        }
    }

    // Tier 2: Open-Meteo fallback (free, no API key required)
    try {
        const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}`
            + `&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,cloud_cover,surface_pressure,wind_speed_10m`
            + `&hourly=temperature_2m,relative_humidity_2m,precipitation_probability,precipitation,wind_speed_10m,cloud_cover,weather_code,uv_index,dew_point_2m`
            + `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,uv_index_max,sunrise,sunset`
            + `&timezone=auto&forecast_days=7`;

        const omRes = await axios.get(url, { timeout: 10000 });
        const d = omRes.data;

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

            // Honest rule-based spray safety rating computed from real forecasted values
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

        const payload = {
            coord: { lat, lon },
            timezone: d.timezone || 'Asia/Kolkata',
            provider: 'open-meteo',
            current: {
                temp: Math.round(d.current?.temperature_2m ?? 0),
                feelsLike: Math.round(d.current?.apparent_temperature ?? 0),
                humidity: Math.round(d.current?.relative_humidity_2m ?? 0),
                windKmh: Math.round(d.current?.wind_speed_10m ?? 0),
                cloudCover: Math.round(d.current?.cloud_cover ?? 0),
                pressure: Math.round(d.current?.surface_pressure ?? 0),
                rainMm: Number((d.current?.precipitation ?? 0).toFixed(1)),
                condition: wmoToCondition(d.current?.weather_code).label,
                icon: wmoToCondition(d.current?.weather_code).icon,
            },
            hourly,
            daily,
        };

        forecastCache.set(cacheKey, { ts: now, data: payload });
        return res.json({ ...payload, source: 'live', fetchedAt: new Date(now).toISOString() });
    } catch (e) {
        console.error('Open-Meteo forecast error:', e.message);
        if (cached) {
            return res.json({ ...cached.data, source: 'cache', fetchedAt: new Date(cached.ts).toISOString() });
        }
        return res.status(503).json({ error: 'Forecast service temporarily unavailable', source: 'offline' });
    }
});

// In-memory fallback
const localPredictions = [];
const localCommunity = [];

// Profit Tracker Cloud Sync (Firestore with in-memory fallback)
const localProfitCycles = new Map(); // userId -> array

app.get('/api/profit-cycles', async (req, res) => {
    const userId = String(req.query.userId || '').trim();
    if (!userId || userId === 'guest') return res.json([]);
    if (!db) return res.json(localProfitCycles.get(userId) || []);
    try {
        const snap = await db.collection('profit_cycles').where('userId', '==', userId).get();
        const items = snap.docs
            .map(d => ({ ...d.data(), id: d.data().id || d.id }))
            .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
        return res.json(items);
    } catch (e) {
        console.error('Fetch profit cycles error:', e.message);
        return res.json(localProfitCycles.get(userId) || []);
    }
});

app.post('/api/profit-cycles', async (req, res) => {
    const { userId, id, ...rest } = req.body || {};
    if (!userId || userId === 'guest' || !id) {
        return res.status(400).json({ error: 'userId and cycle id are required.' });
    }
    const payload = {
        ...rest,
        id: String(id),
        userId: String(userId),
        updatedAt: new Date().toISOString(),
    };
    if (!db) {
        const list = localProfitCycles.get(userId) || [];
        const idx = list.findIndex(c => c.id === payload.id);
        if (idx >= 0) list[idx] = payload;
        else list.unshift(payload);
        localProfitCycles.set(userId, list);
        return res.json(payload);
    }
    try {
        const docId = `${userId}_${payload.id}`.replace(/[^\w-]/g, '_');
        await db.collection('profit_cycles').doc(docId).set({
            ...payload,
            timestamp: admin.firestore.FieldValue.serverTimestamp(),
        });
        return res.json(payload);
    } catch (e) {
        console.error('Save profit cycle error:', e.message);
        return res.status(500).json({ error: e.message });
    }
});

app.delete('/api/profit-cycles/:id', async (req, res) => {
    const { id } = req.params;
    const userId = String(req.query.userId || '').trim();
    if (!userId || userId === 'guest') return res.json({ success: true });
    if (!db) {
        const list = (localProfitCycles.get(userId) || []).filter(c => c.id !== id);
        localProfitCycles.set(userId, list);
        return res.json({ success: true });
    }
    try {
        const docId = `${userId}_${id}`.replace(/[^\w-]/g, '_');
        await db.collection('profit_cycles').doc(docId).delete();
        return res.json({ success: true });
    } catch (e) {
        console.error('Delete profit cycle error:', e.message);
        return res.status(500).json({ error: e.message });
    }
});

// Cross-device User Preferences Sync (Firestore: user_prefs/{uid})
const localUserPrefs = new Map();

app.get('/api/user-prefs/:uid', async (req, res) => {
    const uid = String(req.params.uid || '').trim();
    if (!uid || uid === 'guest') return res.json({});
    if (!db) return res.json(localUserPrefs.get(uid) || {});
    try {
        const doc = await db.collection('user_prefs').doc(uid).get();
        return res.json(doc.exists ? (doc.data() || {}) : {});
    } catch (e) {
        console.error('Fetch user prefs error:', e.message);
        return res.json(localUserPrefs.get(uid) || {});
    }
});

app.put('/api/user-prefs/:uid', async (req, res) => {
    const uid = String(req.params.uid || '').trim();
    if (!uid || uid === 'guest') return res.status(400).json({ error: 'Valid uid required.' });
    const data = req.body && typeof req.body === 'object' ? req.body : {};
    const payload = { ...data, updatedAt: new Date().toISOString() };
    if (!db) {
        const merged = { ...(localUserPrefs.get(uid) || {}), ...payload };
        localUserPrefs.set(uid, merged);
        return res.json(merged);
    }
    try {
        await db.collection('user_prefs').doc(uid).set(payload, { merge: true });
        return res.json(payload);
    } catch (e) {
        console.error('Save user prefs error:', e.message);
        return res.status(500).json({ error: e.message });
    }
});

// ─── Secure Admin Middleware & Routes ─────────────────────────────────────────
const getAdminEmails = () =>
    (process.env.ADMIN_EMAILS || 'admin317@gmail.com')
        .split(',')
        .map(s => s.trim().toLowerCase())
        .filter(Boolean);

const requireAdmin = async (req, res, next) => {
    if (!firebaseInitialized) {
        return res.status(503).json({ error: 'Firebase Admin not initialized on server.' });
    }
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
        return res.status(401).json({ error: 'Missing Authorization Bearer token.' });
    }
    try {
        const decoded = await admin.auth().verifyIdToken(token);
        const email = (decoded.email || '').toLowerCase();
        const admins = getAdminEmails();
        if (!admins.includes(email) && decoded.admin !== true) {
            return res.status(403).json({ error: 'Admin access denied.' });
        }
        req.adminUser = decoded;
        return next();
    } catch (e) {
        return res.status(401).json({ error: `Invalid auth token: ${e.message}` });
    }
};

app.get('/api/admin/overview', requireAdmin, async (req, res) => {
    try {
        const [usersRes, postsSnap, shopsSnap, predsSnap, cyclesSnap] = await Promise.all([
            admin.auth().listUsers(500),
            db ? db.collection('community').get() : Promise.resolve({ docs: [] }),
            db ? db.collection('shops').get() : Promise.resolve({ docs: [] }),
            db ? db.collection('predictions').get() : Promise.resolve({ docs: [] }),
            db ? db.collection('profit_cycles').get() : Promise.resolve({ docs: [] }),
        ]);

        const posts = postsSnap.docs.map(d => d.data());
        const reportedPosts = posts.filter(p => (p.reportedCount || 0) > 0).length;

        const diseaseCounts = new Map();
        predsSnap.docs.forEach(d => {
            const dis = d.data().disease;
            if (dis && dis !== 'Healthy') diseaseCounts.set(dis, (diseaseCounts.get(dis) || 0) + 1);
        });
        const topDiseases = Array.from(diseaseCounts.entries())
            .sort((a, b) => b[1] - a[1])
            .slice(0, 6)
            .map(([name, count]) => ({ name, count }));

        return res.json({
            counts: {
                users: usersRes.users.length,
                communityPosts: posts.length,
                reportedPosts,
                communityShops: shopsSnap.docs.length,
                predictions: predsSnap.docs.length,
                profitCycles: cyclesSnap.docs.length,
            },
            topDiseases,
            health: {
                firebase: firebaseInitialized,
                agmarknetKey: Boolean(process.env.DATA_GOV_API_KEY),
                googlePlacesKey: Boolean(process.env.GOOGLE_PLACES_API_KEY),
                openWeatherKey: Boolean(process.env.OPENWEATHER_API_KEY),
                geminiKey: Boolean(process.env.GEMINI_API_KEY),
            },
            adminEmail: req.adminUser.email,
        });
    } catch (e) {
        console.error('Admin overview error:', e.message);
        return res.status(500).json({ error: e.message });
    }
});

const localDeletedUsers = new Map();

app.get('/api/admin/users', requireAdmin, async (req, res) => {
    try {
        const [result, deletedSnap] = await Promise.all([
            admin.auth().listUsers(500),
            db ? db.collection('deleted_users').get() : Promise.resolve({ docs: [] }),
        ]);

        const deletedMap = new Map();
        deletedSnap.docs.forEach(d => deletedMap.set(d.id, d.data()));
        localDeletedUsers.forEach((val, key) => deletedMap.set(key, val));

        const recycledUsers = Array.from(deletedMap.values())
            .sort((a, b) => new Date(b.deletedAt || 0) - new Date(a.deletedAt || 0));

        const users = result.users
            .filter(u => !deletedMap.has(u.uid))
            .map(u => ({
                uid: u.uid,
                email: u.email || '',
                phoneNumber: u.phoneNumber || '',
                displayName: u.displayName || '',
                disabled: Boolean(u.disabled),
                provider: u.providerData?.[0]?.providerId || 'password',
                createdAt: u.metadata?.creationTime || '',
                lastSignIn: u.metadata?.lastSignInTime || '',
            }))
            .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
        return res.json({ users, recycledUsers });
    } catch (e) {
        return res.status(500).json({ error: e.message });
    }
});

// Soft-delete user into Recycle Bin (disables login + records in deleted_users)
app.post('/api/admin/users/:uid/recycle', requireAdmin, async (req, res) => {
    const { uid } = req.params;
    if (uid === req.adminUser.uid) {
        return res.status(400).json({ error: 'Cannot delete your own admin account.' });
    }
    try {
        const record = await admin.auth().getUser(uid);
        await admin.auth().updateUser(uid, { disabled: true });
        const entry = {
            uid: record.uid,
            email: record.email || '',
            phoneNumber: record.phoneNumber || '',
            displayName: record.displayName || '',
            provider: record.providerData?.[0]?.providerId || 'password',
            createdAt: record.metadata?.creationTime || '',
            deletedAt: new Date().toISOString(),
            deletedBy: req.adminUser.email || 'admin',
        };
        if (db) {
            await db.collection('deleted_users').doc(uid).set(entry);
        } else {
            localDeletedUsers.set(uid, entry);
        }
        return res.json({ success: true, user: entry });
    } catch (e) {
        return res.status(500).json({ error: e.message });
    }
});

// Restore user from Recycle Bin (re-enables login with all data intact)
app.post('/api/admin/users/:uid/restore', requireAdmin, async (req, res) => {
    const { uid } = req.params;
    try {
        const updated = await admin.auth().updateUser(uid, { disabled: false });
        if (db) {
            await db.collection('deleted_users').doc(uid).delete();
        } else {
            localDeletedUsers.delete(uid);
        }
        return res.json({
            success: true,
            user: {
                uid: updated.uid,
                email: updated.email || '',
                phoneNumber: updated.phoneNumber || '',
                displayName: updated.displayName || '',
                disabled: false,
                provider: updated.providerData?.[0]?.providerId || 'password',
                createdAt: updated.metadata?.creationTime || '',
                lastSignIn: updated.metadata?.lastSignInTime || '',
            },
        });
    } catch (e) {
        return res.status(500).json({ error: e.message });
    }
});

// Helper to batch-delete all Firestore docs matching a field==value query
const deleteDocsByQuery = async (collectionName, field, value) => {
    if (!db || !value) return 0;
    const snap = await db.collection(collectionName).where(field, '==', value).get();
    if (snap.empty) return 0;
    const chunks = [];
    for (let i = 0; i < snap.docs.length; i += 400) {
        chunks.push(snap.docs.slice(i, i + 400));
    }
    let count = 0;
    for (const chunk of chunks) {
        const batch = db.batch();
        chunk.forEach((doc) => batch.delete(doc.ref));
        await batch.commit();
        count += chunk.length;
    }
    return count;
};

// Permanently delete user from Firebase Auth, Recycle Bin & ALL user data in Firestore
app.delete('/api/admin/users/:uid/permanent', requireAdmin, async (req, res) => {
    const { uid } = req.params;
    if (uid === req.adminUser.uid) {
        return res.status(400).json({ error: 'Cannot permanently delete your own admin account.' });
    }
    try {
        try {
            await admin.auth().deleteUser(uid);
        } catch (authErr) {
            // If user already removed from Auth, still clean up recycle bin & Firestore data
            if (authErr.code !== 'auth/user-not-found') throw authErr;
        }

        const deletedCounts = {
            predictions: 0,
            profit_cycles: 0,
            community: 0,
            shops: 0,
            detection_feedback: 0,
            user_prefs: 0
        };

        if (db) {
            // 1. Delete user profile / recycle bin / synced preferences
            await db.collection('deleted_users').doc(uid).delete().catch(() => {});
            const prefsDoc = db.collection('user_prefs').doc(uid);
            const prefsSnap = await prefsDoc.get();
            if (prefsSnap.exists) {
                await prefsDoc.delete();
                deletedCounts.user_prefs = 1;
            }

            // 2. Cascade-delete ALL user-owned documents across every collection
            deletedCounts.predictions = await deleteDocsByQuery('predictions', 'userId', uid);
            deletedCounts.profit_cycles = await deleteDocsByQuery('profit_cycles', 'userId', uid);
            deletedCounts.community = (await deleteDocsByQuery('community', 'userId', uid))
                + (await deleteDocsByQuery('community', 'authorId', uid));
            deletedCounts.shops = (await deleteDocsByQuery('shops', 'userId', uid))
                + (await deleteDocsByQuery('shops', 'ownerId', uid));
            deletedCounts.detection_feedback = await deleteDocsByQuery('detection_feedback', 'userId', uid);
        } else {
            localDeletedUsers.delete(uid);
            for (let i = localPredictions.length - 1; i >= 0; i--) {
                if (localPredictions[i]?.userId === uid) {
                    localPredictions.splice(i, 1);
                    deletedCounts.predictions += 1;
                }
            }
            for (let i = localDetectionFeedback.length - 1; i >= 0; i--) {
                if (localDetectionFeedback[i]?.userId === uid) {
                    localDetectionFeedback.splice(i, 1);
                    deletedCounts.detection_feedback += 1;
                }
            }
        }

        const totalDeleted = Object.values(deletedCounts).reduce((a, b) => a + b, 0);
        return res.json({ success: true, totalDeleted, deletedCounts });
    } catch (e) {
        return res.status(500).json({ error: e.message });
    }
});

app.post('/api/admin/users/:uid/toggle', requireAdmin, async (req, res) => {
    const { uid } = req.params;
    const disabled = Boolean(req.body?.disabled);
    if (uid === req.adminUser.uid) {
        return res.status(400).json({ error: 'Cannot disable your own admin account.' });
    }
    try {
        const updated = await admin.auth().updateUser(uid, { disabled });
        return res.json({ uid: updated.uid, disabled: updated.disabled });
    } catch (e) {
        return res.status(500).json({ error: e.message });
    }
});

app.get('/api/admin/shops', requireAdmin, async (req, res) => {
    if (!db) return res.json({ shops: [] });
    try {
        const snap = await db.collection('shops').orderBy('timestamp', 'desc').limit(100).get();
        return res.json({ shops: snap.docs.map(d => ({ id: d.id, ...d.data() })) });
    } catch (e) {
        return res.status(500).json({ error: e.message });
    }
});

app.delete('/api/admin/shops/:id', requireAdmin, async (req, res) => {
    if (!db) return res.status(503).json({ error: 'Firestore not available.' });
    try {
        await db.collection('shops').doc(req.params.id).delete();
        return res.json({ success: true });
    } catch (e) {
        return res.status(500).json({ error: e.message });
    }
});

app.get('/api/predictions', async (req, res) => {
    const userId = String(req.query.userId || '').trim();
    // Strict multi-tenant isolation: never return unowned or other users' predictions
    if (!userId) {
        return res.json([]);
    }
    if (!db) {
        return res.json(localPredictions.filter(p => p.userId === userId));
    }
    try {
        const snap = await db.collection('predictions').orderBy('timestamp', 'desc').get();
        const items = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        return res.json(items.filter(p => p.userId === userId));
    } catch (e) { res.json([]); }
});

app.post('/api/predictions', async (req, res) => {
    const prediction = req.body || {};
    const userId = String(prediction.userId || '').trim();
    if (!userId) {
        return res.status(400).json({ error: 'userId is required to save a prediction.' });
    }
    if (!db) {
        const id = 'local_' + Date.now();
        const fullPred = { id, ...prediction, userId, timestamp: new Date().toISOString() };
        localPredictions.unshift(fullPred);
        return res.json(fullPred);
    }
    try {
        const doc = await db.collection('predictions').add({
            ...prediction,
            userId,
            timestamp: admin.firestore.FieldValue.serverTimestamp()
        });
        res.json({ id: doc.id, ...prediction, userId });
    } catch (e) {
        console.error("Save prediction error:", e.message);
        res.status(500).json({ error: `Firestore Error: ${e.message}` });
    }
});

app.delete('/api/predictions/:id', async (req, res) => {
    const { id } = req.params;
    const userId = String(req.query.userId || '').trim();
    if (!db || id.startsWith('local-') || id.startsWith('local_')) {
        const idx = localPredictions.findIndex(p => p.id === id && (!userId || p.userId === userId));
        if (idx !== -1) localPredictions.splice(idx, 1);
        return res.json({ success: true });
    }
    try {
        const ref = db.collection('predictions').doc(id);
        if (userId) {
            const snap = await ref.get();
            if (snap.exists && snap.data()?.userId && snap.data().userId !== userId) {
                return res.status(403).json({ error: 'You can only delete your own scan records.' });
            }
        }
        await ref.delete();
        res.json({ success: true });
    } catch (e) {
        console.error("Delete prediction error:", e.message);
        res.status(500).json({ error: `Firestore Error: ${e.message}` });
    }
});

// Community Forum Routes
app.get('/api/community', async (req, res) => {
    if (!db) return res.json(localCommunity);
    try {
        const snap = await db.collection('community').orderBy('timestamp', 'desc').get();
        res.json(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    } catch (e) {
        console.error("Fetch community error:", e.message);
        res.json([]);
    }
});

app.post('/api/community', async (req, res) => {
    const { content, author, avatar, type, crops, userId, location, imageUrl } = req.body || {};
    if (!content || typeof content !== 'string' || !content.trim()) {
        return res.status(400).json({ error: "Post content is required." });
    }
    const post = {
        content: content.trim().slice(0, 1500),
        author: (author || 'Farmer').toString().slice(0, 80),
        avatar: avatar || null,
        type: type || 'discussion',
        crops: Array.isArray(crops) ? crops.slice(0, 5) : [],
        userId: userId || null,
        location: (location || 'India').toString().slice(0, 100),
        imageUrl: typeof imageUrl === 'string' && imageUrl.length > 0 ? imageUrl : null,
        timestamp: db ? admin.firestore.FieldValue.serverTimestamp() : new Date().toISOString(),
        likes: 0,
        likedBy: [],
        replies: 0,
        comments: [],
        solved: false,
        acceptedCommentIndex: null,
        reportedCount: 0
    };

    if (!db) {
        const id = 'local_' + Date.now();
        const savedPost = { id, ...post };
        localCommunity.unshift(savedPost);
        return res.json(savedPost);
    }

    try {
        const doc = await db.collection('community').add(post);
        res.json({ id: doc.id, ...post, timestamp: new Date().toISOString() });
    } catch (e) {
        console.error("Create community post error:", e.message);
        res.status(500).json({ error: `Firestore Error: ${e.message}` });
    }
});

app.put('/api/community/:id', async (req, res) => {
    const { content, userId } = req.body || {};
    if (!content || typeof content !== 'string' || !content.trim()) {
        return res.status(400).json({ error: "Post content is required." });
    }
    const cleanContent = content.trim().slice(0, 1500);

    if (!db) {
        const post = localCommunity.find(p => p.id === req.params.id);
        if (!post) return res.status(404).json({ error: "Post not found." });
        if (post.userId && userId && post.userId !== userId) {
            return res.status(403).json({ error: "You can only edit your own posts." });
        }
        post.content = cleanContent;
        post.edited = true;
        return res.json({ success: true, content: cleanContent });
    }

    try {
        const ref = db.collection('community').doc(req.params.id);
        const snap = await ref.get();
        if (!snap.exists) return res.status(404).json({ error: "Post not found." });
        const data = snap.data();
        if (data.userId && userId && data.userId !== userId) {
            return res.status(403).json({ error: "You can only edit your own posts." });
        }
        await ref.update({ content: cleanContent, edited: true });
        res.json({ success: true, content: cleanContent });
    } catch (e) {
        console.error("Edit community post error:", e.message);
        res.status(500).json({ error: `Firestore Error: ${e.message}` });
    }
});

app.post('/api/community/:id/like', async (req, res) => {
    const { userId } = req.body || {};

    if (!db) {
        const post = localCommunity.find(p => p.id === req.params.id);
        if (!post) return res.status(404).json({ error: "Post not found." });
        post.likedBy = Array.isArray(post.likedBy) ? post.likedBy : [];
        let liked = true;
        if (userId) {
            if (post.likedBy.includes(userId)) {
                post.likedBy = post.likedBy.filter(id => id !== userId);
                post.likes = Math.max(0, (post.likes || 0) - 1);
                liked = false;
            } else {
                post.likedBy.push(userId);
                post.likes = (post.likes || 0) + 1;
            }
        } else {
            post.likes = (post.likes || 0) + 1;
        }
        return res.json({ success: true, likes: post.likes, likedBy: post.likedBy, liked });
    }

    try {
        const ref = db.collection('community').doc(req.params.id);
        const snap = await ref.get();
        if (!snap.exists) return res.status(404).json({ error: "Post not found." });
        const data = snap.data();
        const likedBy = Array.isArray(data.likedBy) ? data.likedBy : [];

        if (userId) {
            if (likedBy.includes(userId)) {
                const nextLikes = Math.max(0, (data.likes || 0) - 1);
                const nextLikedBy = likedBy.filter(id => id !== userId);
                await ref.update({ likes: nextLikes, likedBy: nextLikedBy });
                return res.json({ success: true, likes: nextLikes, likedBy: nextLikedBy, liked: false });
            } else {
                const nextLikes = (data.likes || 0) + 1;
                const nextLikedBy = [...likedBy, userId];
                await ref.update({ likes: nextLikes, likedBy: nextLikedBy });
                return res.json({ success: true, likes: nextLikes, likedBy: nextLikedBy, liked: true });
            }
        }

        const nextLikes = (data.likes || 0) + 1;
        await ref.update({ likes: nextLikes });
        res.json({ success: true, likes: nextLikes, liked: true });
    } catch (e) {
        console.error("Like post error:", e.message);
        res.status(500).json({ error: `Firestore Error: ${e.message}` });
    }
});

app.post('/api/community/:id/comment', async (req, res) => {
    const { text, author, userId } = req.body || {};
    if (!text || typeof text !== 'string' || !text.trim()) {
        return res.status(400).json({ error: "Comment text is required." });
    }
    const comment = {
        text: text.trim().slice(0, 800),
        author: (author || 'Farmer').toString().slice(0, 80),
        userId: userId || null,
        verified: Boolean(req.body?.verified) || /^(dr\.?|agronomist|expert)/i.test((author || '').trim()),
        timestamp: new Date().toISOString()
    };

    if (!db) {
        const post = localCommunity.find(p => p.id === req.params.id);
        if (post) {
            post.comments = post.comments || [];
            post.comments.push(comment);
            post.replies = (post.replies || 0) + 1;
        }
        return res.json({ success: true, comment });
    }

    try {
        await db.collection('community').doc(req.params.id).update({
            comments: admin.firestore.FieldValue.arrayUnion(comment),
            replies: admin.firestore.FieldValue.increment(1)
        });
        res.json({ success: true, comment });
    } catch (e) {
        console.error("Comment post error:", e.message);
        res.status(500).json({ error: `Firestore Error: ${e.message}` });
    }
});

app.put('/api/community/:id/comment/:commentIndex', async (req, res) => {
    const idx = parseInt(req.params.commentIndex, 10);
    const { text, userId } = req.body || {};
    if (!Number.isInteger(idx) || idx < 0) return res.status(400).json({ error: "Invalid comment index." });
    if (!text || typeof text !== 'string' || !text.trim()) return res.status(400).json({ error: "Comment text is required." });
    const cleanText = text.trim().slice(0, 800);

    if (!db) {
        const post = localCommunity.find(p => p.id === req.params.id);
        if (!post || !Array.isArray(post.comments) || !post.comments[idx]) {
            return res.status(404).json({ error: "Comment not found." });
        }
        const target = post.comments[idx];
        if (target.userId && userId && target.userId !== userId) {
            return res.status(403).json({ error: "You can only edit your own comment." });
        }
        target.text = cleanText;
        target.edited = true;
        return res.json({ success: true, comment: target });
    }

    try {
        const ref = db.collection('community').doc(req.params.id);
        const snap = await ref.get();
        if (!snap.exists) return res.status(404).json({ error: "Post not found." });
        const data = snap.data();
        const comments = Array.isArray(data.comments) ? [...data.comments] : [];
        if (!comments[idx]) return res.status(404).json({ error: "Comment not found." });
        if (comments[idx].userId && userId && comments[idx].userId !== userId) {
            return res.status(403).json({ error: "You can only edit your own comment." });
        }
        comments[idx] = { ...comments[idx], text: cleanText, edited: true };
        await ref.update({ comments });
        res.json({ success: true, comment: comments[idx] });
    } catch (e) {
        console.error("Edit comment error:", e.message);
        res.status(500).json({ error: `Firestore Error: ${e.message}` });
    }
});

app.delete('/api/community/:id/comment/:commentIndex', async (req, res) => {
    const idx = parseInt(req.params.commentIndex, 10);
    const userId = req.body?.userId || req.query?.userId || null;
    if (!Number.isInteger(idx) || idx < 0) return res.status(400).json({ error: "Invalid comment index." });

    if (!db) {
        const post = localCommunity.find(p => p.id === req.params.id);
        if (!post || !Array.isArray(post.comments) || !post.comments[idx]) {
            return res.status(404).json({ error: "Comment not found." });
        }
        const target = post.comments[idx];
        if (target.userId && userId && target.userId !== userId) {
            return res.status(403).json({ error: "You can only delete your own comment." });
        }
        post.comments.splice(idx, 1);
        post.replies = post.comments.length;
        if (post.acceptedCommentIndex === idx) {
            post.acceptedCommentIndex = null;
            post.solved = false;
        } else if (Number.isInteger(post.acceptedCommentIndex) && post.acceptedCommentIndex > idx) {
            post.acceptedCommentIndex -= 1;
        }
        return res.json({ success: true, comments: post.comments, replies: post.replies, solved: post.solved, acceptedCommentIndex: post.acceptedCommentIndex });
    }

    try {
        const ref = db.collection('community').doc(req.params.id);
        const snap = await ref.get();
        if (!snap.exists) return res.status(404).json({ error: "Post not found." });
        const data = snap.data();
        const comments = Array.isArray(data.comments) ? [...data.comments] : [];
        if (!comments[idx]) return res.status(404).json({ error: "Comment not found." });
        if (comments[idx].userId && userId && comments[idx].userId !== userId) {
            return res.status(403).json({ error: "You can only delete your own comment." });
        }
        comments.splice(idx, 1);
        let acceptedCommentIndex = Number.isInteger(data.acceptedCommentIndex) ? data.acceptedCommentIndex : null;
        let solved = Boolean(data.solved);
        if (acceptedCommentIndex === idx) {
            acceptedCommentIndex = null;
            solved = false;
        } else if (acceptedCommentIndex !== null && acceptedCommentIndex > idx) {
            acceptedCommentIndex -= 1;
        }
        await ref.update({ comments, replies: comments.length, acceptedCommentIndex, solved });
        res.json({ success: true, comments, replies: comments.length, solved, acceptedCommentIndex });
    } catch (e) {
        console.error("Delete comment error:", e.message);
        res.status(500).json({ error: `Firestore Error: ${e.message}` });
    }
});

app.post('/api/community/:id/solve', async (req, res) => {
    const { commentIndex, userId } = req.body || {};
    const idx = Number.isInteger(commentIndex) ? commentIndex : null;

    if (!db) {
        const post = localCommunity.find(p => p.id === req.params.id);
        if (!post) return res.status(404).json({ error: "Post not found." });
        if (post.userId && userId && post.userId !== userId) {
            return res.status(403).json({ error: "Only the post author can mark a solution." });
        }
        const unmark = post.acceptedCommentIndex === idx;
        post.acceptedCommentIndex = unmark ? null : idx;
        post.solved = !unmark && idx !== null;
        return res.json({ success: true, solved: post.solved, acceptedCommentIndex: post.acceptedCommentIndex });
    }

    try {
        const ref = db.collection('community').doc(req.params.id);
        const snap = await ref.get();
        if (!snap.exists) return res.status(404).json({ error: "Post not found." });
        const data = snap.data();
        if (data.userId && userId && data.userId !== userId) {
            return res.status(403).json({ error: "Only the post author can mark a solution." });
        }
        const unmark = data.acceptedCommentIndex === idx;
        const acceptedCommentIndex = unmark ? null : idx;
        const solved = !unmark && idx !== null;
        await ref.update({ solved, acceptedCommentIndex });
        res.json({ success: true, solved, acceptedCommentIndex });
    } catch (e) {
        console.error("Solve post error:", e.message);
        res.status(500).json({ error: `Firestore Error: ${e.message}` });
    }
});

app.post('/api/community/:id/report', async (req, res) => {
    if (!db) {
        const post = localCommunity.find(p => p.id === req.params.id);
        if (post) post.reportedCount = (post.reportedCount || 0) + 1;
        return res.json({ success: true });
    }
    try {
        await db.collection('community').doc(req.params.id).update({
            reportedCount: admin.firestore.FieldValue.increment(1)
        });
        res.json({ success: true });
    } catch (e) {
        console.error("Report post error:", e.message);
        res.status(500).json({ error: `Firestore Error: ${e.message}` });
    }
});

app.delete('/api/community/:id', async (req, res) => {
    if (!db) {
        const idx = localCommunity.findIndex(p => p.id === req.params.id);
        if (idx !== -1) localCommunity.splice(idx, 1);
        return res.json({ success: true });
    }
    try {
        await db.collection('community').doc(req.params.id).delete();
        res.json({ success: true });
    } catch (e) {
        console.error("Delete community post error:", e.message);
        res.status(500).json({ error: `Firestore Error: ${e.message}` });
    }
});



// Optional Tier-1 Vision AI (Gemini) when GEMINI_API_KEY is configured in server/.env
async function analyzeWithGeminiVision(buffer, mimeType, cropHint = '', context = {}) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return null;

    const { closeupBuffer = null, closeupMimeType = null, symptoms = [], plantPart = 'leaf', weatherSummary = '' } = context || {};
    const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

    const contextLines = [];
    if (cropHint) contextLines.push(`- Farmer-selected crop: ${cropHint}`);
    if (plantPart) contextLines.push(`- Plant part shown: ${plantPart}`);
    if (Array.isArray(symptoms) && symptoms.length > 0) contextLines.push(`- Farmer-observed symptoms: ${symptoms.join(', ')}`);
    if (weatherSummary) contextLines.push(`- Current local weather: ${weatherSummary}`);
    if (closeupBuffer) contextLines.push(`- Two images provided: (1) main photo, (2) close-up of affected area. Cross-check both carefully.`);

    const prompt = `You are an expert Indian agricultural plant pathologist. Follow these strict rules in order:
1. FIRST identify the exact crop/plant species in the photo. If NOT a plant/crop, set "disease": "Not a Crop".
2. SECOND diagnose the primary condition ONLY among diseases, pests, or abiotic stresses that genuinely affect THAT identified crop.
3. THIRD list up to 2 "alternatives" — EVERY alternative MUST affect that EXACT SAME crop species (never suggest e.g. Apple Scab for a Pear leaf).
4. BE HONEST with "confidence" (0.0–1.0) — this is a visual match estimate, NOT a lab test. Do NOT invent 0.95+ on ambiguous or blurry photos.
5. DO NOT fabricate exact ml/g pesticide dosages or spray schedules. In "pesticides", name only generally recognized active ingredient categories and advise checking the approved local product label / KVK officer. Prioritize cultural & IPM management (inspecting alternate hosts, pruning infected tissue, sanitation, monitoring) in "organic_solutions" and "preventive_steps".
6. Ensure leaf pixel percentages are mathematically consistent: "health_index" + "chlorosis_index" + "necrosis_index" = 100 (excluding background/sky/soil), and "affected_area" = "chlorosis_index" + "necrosis_index" (= 100 - "health_index").

${contextLines.length ? `Field Context:\n${contextLines.join('\n')}\n` : ''}
Return ONLY a valid JSON object matching this exact schema (no markdown fences):
{
  "disease": "Exact common disease name, or 'Healthy', or 'Not a Crop'",
  "scientific_name": "Pathogen latin name or empty string",
  "pathogen": "Fungal | Bacterial | Oomycete | Viral | Pest | Nutrient Deficiency | None | Unknown",
  "crop": "Identified crop name or 'Unknown Object'",
  "severity": "None | Low | Medium | High | Critical",
  "urgency": "Short action urgency text",
  "confidence": 0.0,
  "reasoning": "1-2 short sentences explaining the visual clue + context that distinguishes this from the next closest match on the same crop.",
  "symptoms": ["visible symptom 1", "visible symptom 2", "visible symptom 3"],
  "spread_risk": "Weather/spread condition summary",
  "alternatives": [
    { "disease": "Second likely match ON THE SAME CROP", "scientific_name": "", "pathogen": "", "severity": "Medium", "probability": 0.1 }
  ],
  "questions": ["Optional short yes/no question if confidence < 0.75"],
  "recommendations": {
    "organic_solutions": ["Cultural / IPM management step (pruning, sanitation, monitoring, alternate host checks)"],
    "pesticides": ["General active ingredient category — verify approved label & local KVK guidance before spraying"],
    "preventive_steps": ["Cultural prevention step"]
  },
  "analysis": {
    "health_index": 0,
    "chlorosis_index": 0,
    "necrosis_index": 0,
    "rust_index": 0,
    "powdery_index": 0,
    "affected_area": 0,
    "leaf_coverage": 0
  }
}
Confidence and probability must be realistic numbers between 0 and 1.`;

    const parts = [
        { text: prompt },
        { inline_data: { mime_type: mimeType || 'image/jpeg', data: buffer.toString('base64') } }
    ];
    if (closeupBuffer) {
        parts.push({ inline_data: { mime_type: closeupMimeType || 'image/jpeg', data: closeupBuffer.toString('base64') } });
    }

    const response = await axios.post(url, {
        contents: [{ parts }],
        generationConfig: { temperature: 0.15, responseMimeType: 'application/json' }
    }, { timeout: 30000 });

    const text = response.data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) return null;
    const cleaned = text.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    const parsed = JSON.parse(cleaned);
    if (!parsed.disease) return null;

    // Normalize leaf tissue breakdown so Healthy + Yellowing + Necrosis strictly equals 100%
    if (parsed.analysis && typeof parsed.analysis === 'object') {
        const h = Math.max(0, Number(parsed.analysis.health_index) || 0);
        const c = Math.max(0, Number(parsed.analysis.chlorosis_index) || 0);
        const n = Math.max(0, Number(parsed.analysis.necrosis_index) || 0);
        const total = h + c + n;
        if (total > 0) {
            const normH = Math.round((h / total) * 100);
            const normC = Math.round((c / total) * 100);
            const normN = Math.max(0, 100 - normH - normC);
            parsed.analysis.health_index = normH;
            parsed.analysis.chlorosis_index = normC;
            parsed.analysis.necrosis_index = normN;
            parsed.analysis.affected_area = Math.min(100, normC + normN);
        }
    }

    return {
        engine: 'gemini-vision',
        engine_label: 'Gemini Vision AI',
        used_closeup: Boolean(closeupBuffer),
        used_context: contextLines.length > 0,
        ...parsed
    };
}

// AI Detection Pipeline: Tier-1 Gemini Vision (optional) -> Tier-2 Python CV v3 -> Tier-3 Node CV v3 fallback
const { analyzeCropImage } = require('./localCvFallback');
const { lookupDiseaseKB, filterSameCropAlternatives } = require('./knowledgeBaseSearch');
const localDetectionFeedback = [];
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        if (file.mimetype && file.mimetype.startsWith('image/')) {
            cb(null, true);
        } else {
            cb(new Error('Only image files are allowed'));
        }
    }
});
app.post('/api/detect', upload.fields([{ name: 'image', maxCount: 1 }, { name: 'closeup', maxCount: 1 }]), async (req, res) => {
    try {
        const primaryFile = req.files?.image?.[0];
        const closeupFile = req.files?.closeup?.[0] || null;
        if (!primaryFile) return res.status(400).json({ error: "No image uploaded" });

        const cropHint = (req.body?.crop || '').toString().trim();
        const plantPart = (req.body?.plantPart || 'leaf').toString().trim();
        const rawSymptoms = (req.body?.symptoms || '').toString().trim();
        let symptoms = [];
        if (rawSymptoms) {
            try {
                const parsed = JSON.parse(rawSymptoms);
                if (Array.isArray(parsed)) symptoms = parsed.map(String).slice(0, 8);
            } catch {
                symptoms = rawSymptoms.split(',').map(s => s.trim()).filter(Boolean).slice(0, 8);
            }
        }
        let weatherSummary = (req.body?.weather || '').toString().trim();
        const lat = parseFloat(req.body?.lat);
        const lon = parseFloat(req.body?.lon);
        if (!weatherSummary && Number.isFinite(lat) && Number.isFinite(lon)) {
            try {
                const wRes = await axios.get(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,rain`, { timeout: 3500 });
                const cur = wRes.data?.current;
                if (cur) {
                    weatherSummary = `Temp ${cur.temperature_2m}°C, Humidity ${cur.relative_humidity_2m}%, Rain ${cur.rain}mm`;
                }
            } catch {
                // ignore weather lookup failure
            }
        }

        let result = null;

        // Tier 1: Gemini Vision AI (if configured)
        if (process.env.GEMINI_API_KEY) {
            try {
                result = await analyzeWithGeminiVision(primaryFile.buffer, primaryFile.mimetype, cropHint, {
                    closeupBuffer: closeupFile?.buffer || null,
                    closeupMimeType: closeupFile?.mimetype || null,
                    symptoms,
                    plantPart,
                    weatherSummary
                });
            } catch (geminiErr) {
                console.warn("Gemini Vision failed, falling back to local CV:", geminiErr.message);
            }
        }

        // Tier 2: Python FastAPI CV Engine v3 (also supplies overlay_grid + quality report)
        let pyOverlay = null;
        let pyQuality = null;
        if (!result || !result.overlay_grid) {
            try {
                const form = new FormData();
                form.append('file', primaryFile.buffer, {
                    filename: primaryFile.originalname || 'leaf.jpg',
                    contentType: primaryFile.mimetype || 'image/jpeg'
                });
                if (cropHint) form.append('crop', cropHint);

                const aiRes = await axios.post(`${AI_SERVICE_URL}/predict`, form, {
                    headers: form.getHeaders(),
                    timeout: 15000
                });
                if (aiRes.data && aiRes.data.disease) {
                    if (!result) {
                        result = { engine_label: 'Python CV Engine v3', ...aiRes.data };
                    } else {
                        pyOverlay = aiRes.data.overlay_grid || null;
                        pyQuality = aiRes.data.quality || null;
                    }
                }
            } catch (pyErr) {
                console.warn("Python AI service unavailable, using Node CV fallback:", pyErr.message);
            }
        }

        // Tier 3: Upgraded Node CV Engine fallback
        if (!result) {
            const nodeRes = await analyzeCropImage(primaryFile.buffer, cropHint);
            result = { engine_label: 'Local CV Engine', ...nodeRes };
        } else {
            if (!result.overlay_grid && pyOverlay) result.overlay_grid = pyOverlay;
            if (!result.quality && pyQuality) result.quality = pyQuality;
            // Always guarantee an approximate CV overlay grid + quality report using fast local Node CV if Python timed out
            if (!result.overlay_grid) {
                try {
                    const nodeOverlayRes = await analyzeCropImage(primaryFile.buffer, cropHint);
                    if (nodeOverlayRes?.overlay_grid) result.overlay_grid = nodeOverlayRes.overlay_grid;
                    if (!result.quality && nodeOverlayRes?.quality) result.quality = nodeOverlayRes.quality;
                } catch {
                    // ignore optional overlay fallback error
                }
            }
        }

        if (symptoms.length > 0) result.submitted_symptoms = symptoms;
        if (plantPart) result.submitted_part = plantPart;
        if (weatherSummary) result.weather_context = weatherSummary;

        // ─── Evidence-Based Validation & Scientific RAG Enrichment ───
        const normDisease = String(result.disease || '').trim().toLowerCase();
        const isNotCrop = normDisease === 'not a crop';
        const isHealthyResult = normDisease === 'healthy' || normDisease === 'healthy plant';
        const isUnknownDisease = !result.disease || normDisease === 'unknown' || normDisease === 'unknown disease';
        const normCrop = String(result.crop || '').trim().toLowerCase();
        const isUnknownCrop = !result.crop || normCrop === 'unknown' || normCrop === 'unknown crop' || normCrop === 'unknown object' || normCrop === 'detected plant';

        // Strict same-crop filtering on alternatives (eliminates e.g. Apple Scab on Pear)
        if (Array.isArray(result.alternatives)) {
            result.alternatives = filterSameCropAlternatives(result.alternatives, result.crop);
        }

        // Honest crop status
        result.crop = isUnknownCrop ? (cropHint && cropHint !== 'Auto-Detect' ? cropHint : 'Unknown Crop') : result.crop;
        result.crop_status = cropHint && cropHint !== 'Auto-Detect'
            ? 'Confirmed by User'
            : (isUnknownCrop ? 'Unknown Crop' : 'Visual Estimate (Unconfirmed)');

        // Honest diagnosis status (never represent LLM/CV heuristics as lab-verified probability)
        const rawConf = typeof result.confidence === 'number'
            ? (result.confidence > 1 ? result.confidence / 100 : result.confidence)
            : 0;
        const isBlurry = Boolean(result.quality && typeof result.quality.score === 'number' && result.quality.score < 55);
        if (isNotCrop) {
            result.diagnosis_status = 'Not a Crop';
        } else if (isUnknownDisease || isUnknownCrop || isBlurry || rawConf < 0.50) {
            result.diagnosis_status = 'Unable to Identify Reliably';
        } else if (rawConf >= 0.78 && result.engine === 'gemini-vision') {
            result.diagnosis_status = 'Strong Match';
        } else {
            result.diagnosis_status = 'Possible Match';
        }

        // Explicitly flag calibration & segmentation model status (no fake precision)
        result.confidence_calibrated = false;
        result.segmentation_model_loaded = false;
        result.affected_area_status = 'Measurement unavailable';
        result.severity_assessment = isNotCrop
            ? 'Not Applicable'
            : isHealthyResult
                ? 'None (No visible symptoms)'
                : (result.diagnosis_status === 'Unable to Identify Reliably' || !result.segmentation_model_loaded)
                    ? 'Requires Field Assessment'
                    : (result.severity || 'Requires Field Assessment');

        // Retrieve verified scientific info & REAL clickable references from RAG knowledge base
        const kbEntry = (!isNotCrop && !isUnknownDisease) ? lookupDiseaseKB(result.disease, result.crop) : null;
        if (kbEntry) {
            result.kb_verified = true;
            result.kb_id = kbEntry.id;
            result.scientific_name = result.scientific_name || kbEntry.scientific_name;
            result.pathogen = kbEntry.pathogen || result.pathogen;
            result.causes = kbEntry.causes || '';
            result.references = Array.isArray(kbEntry.references) ? kbEntry.references : [];
            result.recommendations = {
                cultural: kbEntry.cultural || [],
                organic_solutions: kbEntry.biological || [],
                pesticides: kbEntry.chemical || [],
                preventive_steps: kbEntry.prevention || []
            };
        } else {
            result.kb_verified = false;
            result.references = [];
            result.causes = result.causes || '';
            result.recommendations = {
                cultural: result.recommendations?.cultural || [],
                organic_solutions: result.recommendations?.organic_solutions || [],
                pesticides: [],
                preventive_steps: result.recommendations?.preventive_steps || []
            };
        }

        // STRICT TREATMENT VALIDATION: Withhold chemical recommendations when diagnosis is uncertain,
        // crop is unknown, pathogen is viral/nutrient/healthy, or entry is not KB-verified.
        const nonChemicalPathogen = ['Viral', 'Nutrient Deficiency', 'None'].includes(result.pathogen);
        if (
            isNotCrop ||
            isHealthyResult ||
            !kbEntry ||
            result.diagnosis_status !== 'Strong Match' ||
            result.crop === 'Unknown Crop' ||
            nonChemicalPathogen
        ) {
            result.recommendations.pesticides = [];
            result.chemical_withheld = !isNotCrop && !isHealthyResult;
            result.chemical_withheld_reason = nonChemicalPathogen
                ? `Chemical sprays are not applicable for ${result.pathogen} conditions.`
                : result.crop === 'Unknown Crop'
                    ? 'Chemical recommendations are withheld until the crop is confirmed.'
                    : result.diagnosis_status !== 'Strong Match'
                        ? `Chemical recommendations are withheld because diagnosis status is "${result.diagnosis_status}". Confirm symptoms or consult a local KVK expert first.`
                        : 'No verified regional chemical guidance is available in the knowledge base for this condition.';
        } else {
            result.chemical_withheld = false;
            result.chemical_withheld_reason = '';
        }

        // Honest limitations & uncertainty block
        result.limitations = [
            'Visual AI assessment only — NOT a laboratory or field-confirmed diagnosis.',
            'Confidence score is uncalibrated until a trained, independently benchmarked EfficientNet model is deployed.',
            'Pixel-level lesion segmentation model (U-Net/YOLO-Seg) is not yet loaded; affected area is reported as "Measurement unavailable".'
        ];
        if (isBlurry) {
            result.limitations.unshift('Submitted image appears blurry or low-quality; please retake a sharp close-up in daylight.');
        }

        // Only persist a scan when a valid userId is explicitly provided (never create orphan/shared scans).
        // The DiseaseDetection UI lets the user explicitly save via POST /api/predictions with their user.uid.
        const reqUserId = String(req.body?.userId || '').trim();
        const shouldAutoSave = Boolean(reqUserId) && String(req.body?.autoSave || '').toLowerCase() === 'true';
        if (shouldAutoSave && result.disease && result.disease !== 'Unknown' && result.disease !== 'Not a Crop') {
            if (db) {
                const doc = await db.collection('predictions').add({ ...result, userId: reqUserId, timestamp: admin.firestore.FieldValue.serverTimestamp() });
                result.id = doc.id;
            } else {
                const id = 'local_' + Date.now();
                localPredictions.unshift({ id, ...result, userId: reqUserId, timestamp: new Date().toISOString() });
                result.id = id;
            }
        }
        return res.json(result);
    } catch (e) {
        console.error("Detection error:", e.message);
        return res.status(500).json({ error: `AI Engine Error: ${e.message}` });
    }
});

// Accuracy feedback endpoint — lets farmers mark diagnoses Right/Wrong to improve quality
app.post('/api/detect/feedback', async (req, res) => {
    try {
        const { predictionId, disease, crop, engine, wasCorrect, userCorrection, userId } = req.body || {};
        if (typeof wasCorrect !== 'boolean') {
            return res.status(400).json({ error: 'wasCorrect boolean is required.' });
        }
        const entry = {
            predictionId: predictionId || null,
            disease: String(disease || '').slice(0, 120),
            crop: String(crop || '').slice(0, 80),
            engine: String(engine || 'unknown').slice(0, 40),
            wasCorrect,
            userCorrection: userCorrection ? String(userCorrection).slice(0, 180) : '',
            userId: userId || null,
            timestamp: db ? admin.firestore.FieldValue.serverTimestamp() : new Date().toISOString()
        };
        if (db) {
            const ref = await db.collection('detection_feedback').add(entry);
            return res.json({ success: true, id: ref.id });
        }
        localDetectionFeedback.unshift({ id: 'fb_' + Date.now(), ...entry });
        return res.json({ success: true, id: localDetectionFeedback[0].id });
    } catch (e) {
        return res.status(500).json({ error: e.message });
    }
});

// AI Farming Assistant Chatbot (Gemini + verified KB context, multilingual)
const CHAT_LANG_NAMES = {
    en: 'English',
    hi: 'Hindi (हिन्दी)',
    te: 'Telugu (తెలుగు)',
    kn: 'Kannada (ಕನ್ನಡ)',
    ta: 'Tamil (தமிழ்)',
    ml: 'Malayalam (മലയാളം)',
};

app.post('/api/chat', async (req, res) => {
    try {
        const message = String(req.body?.message || '').trim().slice(0, 1200);
        const lang = CHAT_LANG_NAMES[req.body?.lang] ? req.body.lang : 'en';
        const history = Array.isArray(req.body?.history) ? req.body.history.slice(-8) : [];
        const page = String(req.body?.page || '').slice(0, 40);
        const userName = String(req.body?.userName || '').trim().slice(0, 60);
        const userId = String(req.body?.userId || '').trim().slice(0, 128);
        const reqLat = parseFloat(req.body?.lat);
        const reqLon = parseFloat(req.body?.lon);
        const clientWeather = req.body?.weatherSnapshot && typeof req.body.weatherSnapshot === 'object'
            ? req.body.weatherSnapshot
            : null;

        if (!message) {
            return res.status(400).json({ error: 'Message is required.' });
        }

        const apiKey = (process.env.GEMINI_API_KEY || '').trim();
        if (!apiKey) {
            return res.status(503).json({
                reply: 'AI Assistant is not configured yet (missing GEMINI_API_KEY). Please ask an admin to configure it.',
                provider: 'offline',
            });
        }

        // Check if query matches any verified disease/pest entry in our scientific KB
        let kbContext = '';
        try {
            const kbMatch = lookupDiseaseKB(message);
            if (kbMatch && kbMatch.name) {
                const org = Array.isArray(kbMatch.organic) ? kbMatch.organic.slice(0, 3).join('; ') : '';
                const chem = Array.isArray(kbMatch.chemical) ? kbMatch.chemical.slice(0, 2).join('; ') : '';
                const prev = Array.isArray(kbMatch.prevention) ? kbMatch.prevention.slice(0, 3).join('; ') : '';
                kbContext = `\nVerified Knowledge Base Match:\n- Disease: ${kbMatch.name} (${kbMatch.pathogen || 'unknown'})\n- Crops: ${(kbMatch.crops || []).join(', ')}\n- Organic: ${org}\n- Chemical: ${chem}\n- Prevention: ${prev}\n`;
            }
        } catch {
            // Optional context — continue cleanly
        }

        // Pull real Mandi price records from in-memory cache / reference dataset when relevant
        let mandiContext = '';
        const combinedQueryText = `${history.map(m => m?.text || '').join(' ')} ${message}`.toLowerCase();
        const isMandiQuery = page === '/mandi' || /\b(mandi|price|prices|rate|rates|market|cost|highest|top|list|quintal|sell|modal|paddy|rice|wheat|cotton|chilli|tomato|onion|potato|maize|turmeric|groundnut|soyabean|cardamom|pepper|cashew)\b/i.test(combinedQueryText);
        if (isMandiQuery) {
            const pool = Array.isArray(cachedMandiPrices) && cachedMandiPrices.length > 0
                ? cachedMandiPrices
                : ALL_INDIA_MANDI_FALLBACK.map(item => ({ ...item, source: 'reference' }));

            const uniqueStates = Array.from(new Set(pool.map(r => r.state).filter(Boolean)));
            const matchedState = uniqueStates.find(st => combinedQueryText.includes(st.toLowerCase()));
            const uniqueCrops = Array.from(new Set(pool.map(r => r.commodity).filter(Boolean)));
            const matchedCrop = uniqueCrops.find(c => combinedQueryText.includes(c.toLowerCase().split(' ')[0]));

            let filtered = pool;
            if (matchedState) filtered = filtered.filter(r => r.state === matchedState);
            if (matchedCrop) {
                const cropKey = matchedCrop.toLowerCase().split(' ')[0];
                const cropMatches = filtered.filter(r => r.commodity.toLowerCase().includes(cropKey));
                if (cropMatches.length > 0) filtered = cropMatches;
            }

            // Deduplicate by commodity+market+state and sort highest modal_price first
            const sorted = [...filtered].sort((a, b) => (Number(b.modal_price) || 0) - (Number(a.modal_price) || 0));
            const topRows = sorted.slice(0, 15);
            if (topRows.length > 0) {
                const label = [matchedCrop ? `crop="${matchedCrop}"` : '', matchedState ? `state="${matchedState}"` : ''].filter(Boolean).join(', ') || 'All India (Top by Modal Price)';
                const lines = topRows.map(r =>
                    `- ${r.commodity} | ${r.market}, ${r.state} | Modal: ₹${r.modal_price}/qtl (Min: ₹${r.min_price}, Max: ₹${r.max_price}) [${r.source === 'live' ? 'LIVE' : 'REF'}]`
                );
                mandiContext = `\nReal Mandi Data from Smart Crop Doctor (${label}, ${pool.length} total records in database):\n${lines.join('\n')}\nIMPORTANT: Answer the user DIRECTLY using the exact list, prices, markets, and states above! Do NOT say you cannot provide a list or tell them to just go check the Mandi Prices page.\n`;
            }
        }

        // 3. Government Schemes (real website dataset)
        let schemesContext = '';
        const isSchemesQuery = page === '/schemes' || /\b(scheme|schemes|subsidy|subsidies|yojana|kisan|pm-kisan|pmfby|kcc|kusum|insurance|loan|pension|grant|benefit|govt|government)\b/i.test(combinedQueryText);
        if (isSchemesQuery && Array.isArray(ALL_SCHEMES) && ALL_SCHEMES.length > 0) {
            const qWords = combinedQueryText.split(/\s+/).filter(w => w.length >= 3);
            let matched = ALL_SCHEMES.filter(s => {
                const hay = `${s.title} ${s.provider} ${s.benefit} ${s.eligibility} ${s.category || ''} ${s.state || ''}`.toLowerCase();
                return qWords.some(w => hay.includes(w));
            });
            if (matched.length === 0) matched = ALL_SCHEMES;
            const rows = matched.slice(0, 10).map(s =>
                `- ${s.title} (${s.provider}) | Benefit: ${s.benefit} | Eligibility: ${s.eligibility}${s.link ? ` | Link: ${s.link}` : ''}`
            );
            schemesContext = `\nReal Government Schemes from Smart Crop Doctor (${matched.length} matching of ${ALL_SCHEMES.length} total):\n${rows.join('\n')}\n`;
        }

        // 4. User's Own Scan History & Dashboard Stats (strictly per-user!)
        let userHistoryContext = '';
        const isHistoryQuery = page === '/history' || page === '/dashboard' || /\b(scan|scans|history|dashboard|report|reports|my crop|my farm|last disease|health|how many|record|records|result|results)\b/i.test(combinedQueryText);
        if (isHistoryQuery && userId) {
            try {
                let userScans = [];
                if (db) {
                    const snap = await db.collection('predictions').orderBy('timestamp', 'desc').get();
                    userScans = snap.docs
                        .map(d => ({ id: d.id, ...d.data() }))
                        .filter(p => p.userId === userId);
                } else {
                    userScans = localPredictions.filter(p => p.userId === userId);
                }
                const total = userScans.length;
                const healthy = userScans.filter(p => p.disease === 'Healthy' || p.severity === 'None').length;
                const diseased = total - healthy;
                const recent = userScans.slice(0, 8).map(p => {
                    const conf = p.confidence != null ? (Number(p.confidence) <= 1 ? `${Math.round(Number(p.confidence) * 100)}%` : `${Math.round(Number(p.confidence))}%`) : 'N/A';
                    return `- ${p.crop || 'Unknown'} | ${p.disease || 'Unknown'} | Severity: ${p.severity || 'N/A'} | Conf: ${conf}`;
                });
                userHistoryContext = total > 0
                    ? `\nUser's Own Real Scan History (${userName || 'Farmer'}):\nTotal scans: ${total} | Healthy: ${healthy} | Issues detected: ${diseased}\nRecent scans:\n${recent.join('\n')}\n`
                    : `\nUser's Own Real Scan History (${userName || 'Farmer'}): 0 scans saved yet in their account.\n`;
            } catch {
                // ignore history read errors cleanly
            }
        }

        // 5. Real Weather Snapshot (from client live cache, server forecastCache, WeatherAPI, or Open-Meteo fallback)
        let weatherContext = '';
        const isWeatherQuery = page === '/weather' || /\b(weather|rain|temp|temperature|humidity|wind|spray|spraying|forecast|climate|sunny|cloudy|sunrise|sunset|featch|fetch|lates|latest)\b/i.test(combinedQueryText);
        if (isWeatherQuery) {
            const wLat = Number.isFinite(reqLat) ? reqLat : 16.3067;
            const wLon = Number.isFinite(reqLon) ? reqLon : 80.4365;
            const wKey = `${wLat.toFixed(2)},${wLon.toFixed(2)}`;
            let fc = clientWeather?.current ? clientWeather : (forecastCache.get(wKey)?.data || null);

            if (!fc && process.env.WEATHER_API_KEY) {
                try {
                    fc = await fetchWeatherApiForecast(wLat, wLon);
                    if (fc) forecastCache.set(wKey, { ts: Date.now(), data: fc });
                } catch { /* fall through to Open-Meteo */ }
            }

            if (!fc) {
                try {
                    const omUrl = `https://api.open-meteo.com/v1/forecast?latitude=${wLat}&longitude=${wLon}`
                        + `&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m`
                        + `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max`
                        + `&timezone=auto&forecast_days=3`;
                    const omRes = await axios.get(omUrl, { timeout: 8000 });
                    const d = omRes.data;
                    const curCond = wmoToCondition(d.current?.weather_code);
                    fc = {
                        provider: 'open-meteo',
                        locationName: clientWeather?.locationName || null,
                        current: {
                            temp: Math.round(d.current?.temperature_2m ?? 0),
                            feelsLike: Math.round(d.current?.apparent_temperature ?? 0),
                            humidity: Math.round(d.current?.relative_humidity_2m ?? 0),
                            windKmh: Math.round(d.current?.wind_speed_10m ?? 0),
                            condition: curCond.label,
                        },
                        daily: (d.daily?.time || []).map((date, i) => ({
                            date,
                            condition: wmoToCondition(d.daily.weather_code?.[i]).label,
                            tempMax: Math.round(d.daily.temperature_2m_max?.[i] ?? 0),
                            tempMin: Math.round(d.daily.temperature_2m_min?.[i] ?? 0),
                            rainProb: Math.round(d.daily.precipitation_probability_max?.[i] ?? 0),
                            sprayRating: (d.daily.precipitation_probability_max?.[i] ?? 0) >= 60 ? 'Avoid' : 'Optimal',
                            sprayReason: (d.daily.precipitation_probability_max?.[i] ?? 0) >= 60 ? 'High rain risk' : 'Suitable conditions',
                        })),
                    };
                } catch { /* ignore */ }
            }

            if (fc?.current) {
                const c = fc.current;
                const today = fc.daily?.[0];
                const next3 = (fc.daily || []).slice(0, 3).map(d =>
                    `- ${d.date}: ${d.condition}, Max ${d.tempMax}°C / Min ${d.tempMin}°C, Rain ${d.rainProb}%${d.sprayRating ? `, Spray: ${d.sprayRating} (${d.sprayReason})` : ''}`
                );
                weatherContext = `\nReal Weather Data (${fc.locationName || clientWeather?.locationName || `lat ${wLat.toFixed(2)}, lon ${wLon.toFixed(2)}`} | Provider: ${fc.provider || 'live'}):\n- Now: ${c.temp}°C (feels like ${c.feelsLike}°C), ${c.condition}, Humidity ${c.humidity}%, Wind ${c.windKmh} km/h\n${today ? `- Today: High ${today.tempMax}°C / Low ${today.tempMin}°C, Rain peak ${today.rainProb}%${today.sprayRating ? `, Spray Rating: ${today.sprayRating} (${today.sprayReason})` : ''}\n` : ''}${next3.length ? `3-Day Forecast:\n${next3.join('\n')}\n` : ''}`;
            }
        }

        // 6. Active Outbreak Alerts
        const outbreakContext = /\b(outbreak|alert|alerts|risk|epidemic|armywork|armyworm|rust|blight)\b/i.test(combinedQueryText)
            ? `\nActive Crop Outbreak Alerts:\n${DEFAULT_OUTBREAKS.map(o => `- ${o.crop}: ${o.disease} (${o.status})`).join('\n')}\n`
            : '';

        // 7. Agri-Shops (real community/user-added shops from Firestore / localShops)
        let shopsContext = '';
        const isShopsQuery = page === '/shops' || /\b(shop|shops|shope|shopes|store|stores|dealer|dealers|retailer|agri shop|seed shop|fertilizer shop|pesticide shop|added)\b/i.test(combinedQueryText);
        if (isShopsQuery) {
            try {
                let addedShops = [...localShops];
                if (db) {
                    const sSnap = await db.collection('shops').orderBy('timestamp', 'desc').limit(20).get();
                    addedShops = sSnap.docs.map(d => ({ id: d.id, ...d.data() }));
                }
                if (addedShops.length > 0) {
                    const lines = addedShops.slice(0, 12).map(s =>
                        `- ${s.name} | Location: ${s.location || 'N/A'}${s.owner ? ` | Owner: ${s.owner}` : ''}${s.phone ? ` | Phone: ${s.phone}` : ''}${Array.isArray(s.tags) && s.tags.length ? ` | Category: ${s.tags.join(', ')}` : ''}`
                    );
                    shopsContext = `\nReal Community-Added Agri-Shops in Smart Crop Doctor (${addedShops.length} added):\n${lines.join('\n')}\n`;
                } else {
                    shopsContext = '\nReal Community-Added Agri-Shops in Smart Crop Doctor: 0 new shops have been added yet by users.\n';
                }
            } catch {
                // ignore shop lookup errors cleanly
            }
        }

        // 8. Community Forum Posts (real recent posts from Firestore / localCommunity)
        let communityContext = '';
        const isCommunityQuery = page === '/community' || /\b(community|post|posts|forum|discussion|discussions|comment|farmer asked|recent post)\b/i.test(combinedQueryText);
        if (isCommunityQuery) {
            try {
                let recentPosts = [...localCommunity];
                if (db) {
                    const cSnap = await db.collection('community').orderBy('timestamp', 'desc').limit(10).get();
                    recentPosts = cSnap.docs.map(d => ({ id: d.id, ...d.data() }));
                }
                if (recentPosts.length > 0) {
                    const lines = recentPosts.slice(0, 8).map(p =>
                        `- ${p.author || 'Farmer'}: "${String(p.content || '').slice(0, 140)}" (${(p.comments || []).length} replies, ${p.likes || 0} likes)`
                    );
                    communityContext = `\nRecent Community Forum Posts (${recentPosts.length} loaded):\n${lines.join('\n')}\n`;
                } else {
                    communityContext = '\nRecent Community Forum Posts: 0 posts in the community forum yet.\n';
                }
            } catch {
                // ignore community lookup errors cleanly
            }
        }

        const systemInstruction = [
            'You are "Crop Doctor AI", the friendly, practical farming assistant built inside the Smart Crop Doctor website for Indian farmers.',
            userName ? `The logged-in farmer's name is "${userName}". When they greet you (like hi, hello, hey, namaste) or start a conversation, warmly greet them by their name (e.g., "Hello ${userName}!") in ${CHAT_LANG_NAMES[lang]}. Use their name naturally when helpful, not in every single sentence.` : '',
            `ALWAYS reply clearly in ${CHAT_LANG_NAMES[lang]}.`,
            'Keep answers concise, direct, and well-formatted (short paragraphs or bullet points, max ~240 words unless user asks for a full list).',
            'Help with: crop diseases & symptoms, organic/safe chemical control, fertilizer & NPK planning, weather & spraying timing, Indian mandi price strategy, government schemes, agri-shops, community forum, user scan history & dashboard stats, soil health, and Smart Crop Doctor features.',
            'CRITICAL RULE: When real data from Smart Crop Doctor is provided below (Mandi Prices, Government Schemes, User Scan History, Weather, Outbreaks, Agri-Shops, Community Posts, or Disease KB), ALWAYS answer DIRECTLY using those exact numbers, names, and lists! If the database says 0 items exist, state that honestly and directly! NEVER tell the user to just go check another page.',
            'Safety rule: Never invent exact banned chemical dosages. Recommend confirming labels/KVK officers when unsure, and remind farmers not to spray in high wind or rain.',
            page ? `User is currently viewing page: ${page}.` : '',
            kbContext,
            mandiContext,
            schemesContext,
            userHistoryContext,
            weatherContext,
            outbreakContext,
            shopsContext,
            communityContext,
        ].filter(Boolean).join('\n');

        const contents = history
            .filter(m => m && typeof m.text === 'string' && m.text.trim())
            .map(m => ({
                role: m.role === 'assistant' ? 'model' : 'user',
                parts: [{ text: String(m.text).slice(0, 1200) }],
            }));
        contents.push({ role: 'user', parts: [{ text: message }] });

        const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

        const gRes = await axios.post(
            url,
            {
                systemInstruction: { parts: [{ text: systemInstruction }] },
                contents,
                generationConfig: {
                    temperature: 0.4,
                    maxOutputTokens: 512,
                },
            },
            { timeout: 15000 }
        );

        const reply = gRes.data?.candidates?.[0]?.content?.parts
            ?.map(p => p.text || '')
            .join('')
            .trim();

        if (!reply) {
            return res.json({
                reply: 'Sorry, I could not generate an answer right now. Please try rephrasing your question.',
                provider: 'gemini',
            });
        }

        return res.json({ reply, provider: 'gemini', model });
    } catch (e) {
        console.error('Chat endpoint error:', e.response?.status || e.message);
        return res.status(502).json({
            reply: 'AI Assistant is temporarily busy. Please try again in a few seconds.',
            provider: 'error',
        });
    }
});

// Mandi Prices & Local Data
// Comprehensive genuine All-India dataset: state-wise crops with realistic 2024-25 prices (per quintal)
const ALL_INDIA_MANDI_FALLBACK = [
    // ──────── ANDHRA PRADESH ────────
    { commodity: 'Paddy', market: 'Kurnool', state: 'Andhra Pradesh', modal_price: 2183, min_price: 2050, max_price: 2250 },
    { commodity: 'Chilli (Dry)', market: 'Guntur', state: 'Andhra Pradesh', modal_price: 12500, min_price: 11000, max_price: 14000 },
    { commodity: 'Tobacco', market: 'Chirala', state: 'Andhra Pradesh', modal_price: 22000, min_price: 20000, max_price: 25000 },
    { commodity: 'Groundnut', market: 'Nandyal', state: 'Andhra Pradesh', modal_price: 5800, min_price: 5500, max_price: 6200 },
    { commodity: 'Cotton', market: 'Adoni', state: 'Andhra Pradesh', modal_price: 6500, min_price: 6200, max_price: 7000 },
    { commodity: 'Tomato', market: 'Madanapalle', state: 'Andhra Pradesh', modal_price: 2800, min_price: 1500, max_price: 4500 },
    { commodity: 'Banana', market: 'Rajam', state: 'Andhra Pradesh', modal_price: 1800, min_price: 1400, max_price: 2200 },
    { commodity: 'Turmeric', market: 'Duggirala', state: 'Andhra Pradesh', modal_price: 9200, min_price: 8500, max_price: 10200 },
    // ──────── ARUNACHAL PRADESH ────────
    { commodity: 'Rice', market: 'Itanagar', state: 'Arunachal Pradesh', modal_price: 3200, min_price: 2800, max_price: 3500 },
    { commodity: 'Orange', market: 'Pasighat', state: 'Arunachal Pradesh', modal_price: 4500, min_price: 4000, max_price: 5000 },
    { commodity: 'Ginger', market: 'Bomdila', state: 'Arunachal Pradesh', modal_price: 7500, min_price: 6500, max_price: 8500 },
    { commodity: 'Maize', market: 'Ziro', state: 'Arunachal Pradesh', modal_price: 2100, min_price: 1900, max_price: 2400 },
    // ──────── ASSAM ────────
    { commodity: 'Tea', market: 'Jorhat', state: 'Assam', modal_price: 45000, min_price: 38000, max_price: 55000 },
    { commodity: 'Rice', market: 'Guwahati', state: 'Assam', modal_price: 2400, min_price: 2200, max_price: 2600 },
    { commodity: 'Jute', market: 'Dhubri', state: 'Assam', modal_price: 5200, min_price: 4800, max_price: 5800 },
    { commodity: 'Mustard', market: 'Nagaon', state: 'Assam', modal_price: 5500, min_price: 5100, max_price: 6000 },
    { commodity: 'Banana', market: 'Kamrup', state: 'Assam', modal_price: 1600, min_price: 1200, max_price: 2000 },
    // ──────── BIHAR ────────
    { commodity: 'Wheat', market: 'Patna', state: 'Bihar', modal_price: 2175, min_price: 2100, max_price: 2250 },
    { commodity: 'Maize', market: 'Muzaffarpur', state: 'Bihar', modal_price: 2050, min_price: 1900, max_price: 2200 },
    { commodity: 'Makhana', market: 'Darbhanga', state: 'Bihar', modal_price: 60000, min_price: 50000, max_price: 72000 },
    { commodity: 'Lichi', market: 'Muzaffarpur', state: 'Bihar', modal_price: 8000, min_price: 6000, max_price: 10000 },
    { commodity: 'Potato', market: 'Arrah', state: 'Bihar', modal_price: 1150, min_price: 950, max_price: 1350 },
    { commodity: 'Onion', market: 'Hajipur', state: 'Bihar', modal_price: 1800, min_price: 1500, max_price: 2200 },
    // ──────── CHHATTISGARH ────────
    { commodity: 'Paddy', market: 'Raipur', state: 'Chhattisgarh', modal_price: 2183, min_price: 2050, max_price: 2250 },
    { commodity: 'Wheat', market: 'Bilaspur', state: 'Chhattisgarh', modal_price: 2150, min_price: 2050, max_price: 2250 },
    { commodity: 'Soyabean', market: 'Rajnandgaon', state: 'Chhattisgarh', modal_price: 4400, min_price: 4100, max_price: 4750 },
    { commodity: 'Maize', market: 'Bastar', state: 'Chhattisgarh', modal_price: 2050, min_price: 1900, max_price: 2200 },
    { commodity: 'Minor Millets', market: 'Jagdalpur', state: 'Chhattisgarh', modal_price: 3500, min_price: 3200, max_price: 3800 },
    // ──────── GOA ────────
    { commodity: 'Cashew', market: 'Panaji', state: 'Goa', modal_price: 75000, min_price: 70000, max_price: 82000 },
    { commodity: 'Coconut', market: 'Mapusa', state: 'Goa', modal_price: 3200, min_price: 2800, max_price: 3600 },
    { commodity: 'Rice', market: 'Margao', state: 'Goa', modal_price: 3000, min_price: 2700, max_price: 3300 },
    { commodity: 'Turmeric', market: 'Ponda', state: 'Goa', modal_price: 9500, min_price: 8800, max_price: 10500 },
    // ──────── GUJARAT ────────
    { commodity: 'Groundnut', market: 'Rajkot', state: 'Gujarat', modal_price: 6100, min_price: 5800, max_price: 6500 },
    { commodity: 'Cotton', market: 'Surendranagar', state: 'Gujarat', modal_price: 7000, min_price: 6600, max_price: 7400 },
    { commodity: 'Cumin', market: 'Unjha', state: 'Gujarat', modal_price: 26000, min_price: 23000, max_price: 30000 },
    { commodity: 'Castor', market: 'Mehsana', state: 'Gujarat', modal_price: 6200, min_price: 5900, max_price: 6600 },
    { commodity: 'Wheat', market: 'Ahmedabad', state: 'Gujarat', modal_price: 2200, min_price: 2100, max_price: 2350 },
    { commodity: 'Banana', market: 'Anand', state: 'Gujarat', modal_price: 1800, min_price: 1400, max_price: 2200 },
    { commodity: 'Potato', market: 'Deesa', state: 'Gujarat', modal_price: 1300, min_price: 1100, max_price: 1600 },
    { commodity: 'Onion', market: 'Mahuva', state: 'Gujarat', modal_price: 1700, min_price: 1400, max_price: 2100 },
    // ──────── HARYANA ────────
    { commodity: 'Wheat', market: 'Karnal', state: 'Haryana', modal_price: 2275, min_price: 2200, max_price: 2400 },
    { commodity: 'Paddy', market: 'Kurukshetra', state: 'Haryana', modal_price: 2183, min_price: 2100, max_price: 2250 },
    { commodity: 'Mustard', market: 'Hisar', state: 'Haryana', modal_price: 5650, min_price: 5300, max_price: 6000 },
    { commodity: 'Bajra', market: 'Bhiwani', state: 'Haryana', modal_price: 2350, min_price: 2200, max_price: 2500 },
    { commodity: 'Sugarcane', market: 'Panipat', state: 'Haryana', modal_price: 380, min_price: 360, max_price: 400 },
    { commodity: 'Cotton', market: 'Sirsa', state: 'Haryana', modal_price: 6800, min_price: 6500, max_price: 7200 },
    // ──────── HIMACHAL PRADESH ────────
    { commodity: 'Apple', market: 'Shimla', state: 'Himachal Pradesh', modal_price: 9000, min_price: 7500, max_price: 12000 },
    { commodity: 'Potato', market: 'Kullu', state: 'Himachal Pradesh', modal_price: 1500, min_price: 1200, max_price: 1900 },
    { commodity: 'Tomato', market: 'Solan', state: 'Himachal Pradesh', modal_price: 3500, min_price: 2500, max_price: 4800 },
    { commodity: 'Ginger', market: 'Mandi', state: 'Himachal Pradesh', modal_price: 7500, min_price: 6500, max_price: 8500 },
    { commodity: 'Wheat', market: 'Kangra', state: 'Himachal Pradesh', modal_price: 2200, min_price: 2100, max_price: 2350 },
    // ──────── JHARKHAND ────────
    { commodity: 'Rice', market: 'Ranchi', state: 'Jharkhand', modal_price: 2400, min_price: 2200, max_price: 2600 },
    { commodity: 'Maize', market: 'Dhanbad', state: 'Jharkhand', modal_price: 2100, min_price: 1900, max_price: 2300 },
    { commodity: 'Tomato', market: 'Hazaribagh', state: 'Jharkhand', modal_price: 3200, min_price: 2500, max_price: 4000 },
    { commodity: 'Potato', market: 'Bokaro', state: 'Jharkhand', modal_price: 1300, min_price: 1100, max_price: 1600 },
    { commodity: 'Cauliflower', market: 'Deoghar', state: 'Jharkhand', modal_price: 2200, min_price: 1800, max_price: 2600 },
    // ──────── KARNATAKA ────────
    { commodity: 'Arecanut', market: 'Shivamogga', state: 'Karnataka', modal_price: 48000, min_price: 42000, max_price: 55000 },
    { commodity: 'Coffee (Arabica)', market: 'Chikkamagaluru', state: 'Karnataka', modal_price: 28000, min_price: 25000, max_price: 32000 },
    { commodity: 'Tomato', market: 'Kolar', state: 'Karnataka', modal_price: 3200, min_price: 1800, max_price: 5000 },
    { commodity: 'Ragi', market: 'Tumkur', state: 'Karnataka', modal_price: 3800, min_price: 3500, max_price: 4100 },
    { commodity: 'Paddy', market: 'Mandya', state: 'Karnataka', modal_price: 2183, min_price: 2050, max_price: 2300 },
    { commodity: 'Sunflower', market: 'Bellary', state: 'Karnataka', modal_price: 6400, min_price: 6100, max_price: 6800 },
    { commodity: 'Onion', market: 'Hubli', state: 'Karnataka', modal_price: 1600, min_price: 1200, max_price: 2100 },
    { commodity: 'Maize', market: 'Davangere', state: 'Karnataka', modal_price: 2100, min_price: 1900, max_price: 2300 },
    // ──────── KERALA ────────
    { commodity: 'Rubber', market: 'Kottayam', state: 'Kerala', modal_price: 17000, min_price: 15500, max_price: 18500 },
    { commodity: 'Coconut', market: 'Thrissur', state: 'Kerala', modal_price: 3500, min_price: 3000, max_price: 4000 },
    { commodity: 'Black Pepper', market: 'Wayanad', state: 'Kerala', modal_price: 55000, min_price: 50000, max_price: 62000 },
    { commodity: 'Cardamom', market: 'Idukki', state: 'Kerala', modal_price: 160000, min_price: 145000, max_price: 180000 },
    { commodity: 'Banana', market: 'Ernakulam', state: 'Kerala', modal_price: 2200, min_price: 1800, max_price: 2600 },
    { commodity: 'Ginger', market: 'Kozhikode', state: 'Kerala', modal_price: 8500, min_price: 7500, max_price: 9500 },
    { commodity: 'Cashew', market: 'Kollam', state: 'Kerala', modal_price: 72000, min_price: 68000, max_price: 78000 },
    { commodity: 'Tapioca', market: 'Palakkad', state: 'Kerala', modal_price: 1100, min_price: 900, max_price: 1350 },
    // ──────── MADHYA PRADESH ────────
    { commodity: 'Soyabean', market: 'Indore', state: 'Madhya Pradesh', modal_price: 4500, min_price: 4300, max_price: 4800 },
    { commodity: 'Wheat', market: 'Bhopal', state: 'Madhya Pradesh', modal_price: 2200, min_price: 2100, max_price: 2350 },
    { commodity: 'Garlic', market: 'Mandsaur', state: 'Madhya Pradesh', modal_price: 9000, min_price: 7500, max_price: 11000 },
    { commodity: 'Paddy', market: 'Jabalpur', state: 'Madhya Pradesh', modal_price: 2183, min_price: 2050, max_price: 2270 },
    { commodity: 'Chickpea', market: 'Vidisha', state: 'Madhya Pradesh', modal_price: 5600, min_price: 5300, max_price: 5950 },
    { commodity: 'Mustard', market: 'Morena', state: 'Madhya Pradesh', modal_price: 5600, min_price: 5300, max_price: 6000 },
    { commodity: 'Cotton', market: 'Burhanpur', state: 'Madhya Pradesh', modal_price: 6700, min_price: 6400, max_price: 7100 },
    { commodity: 'Onion', market: 'Ujjain', state: 'Madhya Pradesh', modal_price: 1700, min_price: 1400, max_price: 2100 },
    // ──────── MAHARASHTRA ────────
    { commodity: 'Onion', market: 'Lasalgaon', state: 'Maharashtra', modal_price: 1800, min_price: 1400, max_price: 2400 },
    { commodity: 'Grapes', market: 'Nasik', state: 'Maharashtra', modal_price: 5000, min_price: 4000, max_price: 6500 },
    { commodity: 'Orange', market: 'Nagpur', state: 'Maharashtra', modal_price: 3500, min_price: 2800, max_price: 4500 },
    { commodity: 'Pomegranate', market: 'Solapur', state: 'Maharashtra', modal_price: 7000, min_price: 5500, max_price: 9000 },
    { commodity: 'Cotton', market: 'Yavatmal', state: 'Maharashtra', modal_price: 6800, min_price: 6400, max_price: 7200 },
    { commodity: 'Soyabean', market: 'Latur', state: 'Maharashtra', modal_price: 4500, min_price: 4200, max_price: 4850 },
    { commodity: 'Sugarcane', market: 'Kolhapur', state: 'Maharashtra', modal_price: 360, min_price: 340, max_price: 390 },
    { commodity: 'Banana', market: 'Jalgaon', state: 'Maharashtra', modal_price: 2000, min_price: 1500, max_price: 2600 },
    { commodity: 'Turmeric', market: 'Sangli', state: 'Maharashtra', modal_price: 9500, min_price: 8500, max_price: 11000 },
    // ──────── MANIPUR ────────
    { commodity: 'Rice', market: 'Imphal', state: 'Manipur', modal_price: 3200, min_price: 2900, max_price: 3600 },
    { commodity: 'Ginger', market: 'Churachandpur', state: 'Manipur', modal_price: 7500, min_price: 6500, max_price: 8500 },
    { commodity: 'Black Pepper', market: 'Thoubal', state: 'Manipur', modal_price: 50000, min_price: 45000, max_price: 58000 },
    // ──────── MEGHALAYA ────────
    { commodity: 'Potato', market: 'Shillong', state: 'Meghalaya', modal_price: 1800, min_price: 1500, max_price: 2200 },
    { commodity: 'Ginger', market: 'Nongpoh', state: 'Meghalaya', modal_price: 7000, min_price: 6000, max_price: 8000 },
    { commodity: 'Turmeric', market: 'Jowai', state: 'Meghalaya', modal_price: 9000, min_price: 8000, max_price: 10500 },
    { commodity: 'Orange', market: 'Tura', state: 'Meghalaya', modal_price: 5000, min_price: 4200, max_price: 6000 },
    // ──────── MIZORAM ────────
    { commodity: 'Ginger', market: 'Aizawl', state: 'Mizoram', modal_price: 7200, min_price: 6200, max_price: 8200 },
    { commodity: 'Rice', market: 'Lunglei', state: 'Mizoram', modal_price: 3300, min_price: 3000, max_price: 3700 },
    { commodity: 'Passion Fruit', market: 'Champhai', state: 'Mizoram', modal_price: 6000, min_price: 5000, max_price: 7000 },
    // ──────── NAGALAND ────────
    { commodity: 'Rice', market: 'Kohima', state: 'Nagaland', modal_price: 3500, min_price: 3200, max_price: 3900 },
    { commodity: 'Potato', market: 'Dimapur', state: 'Nagaland', modal_price: 2000, min_price: 1700, max_price: 2400 },
    { commodity: 'Ginger', market: 'Mokokchung', state: 'Nagaland', modal_price: 7500, min_price: 6500, max_price: 8500 },
    // ──────── ODISHA ────────
    { commodity: 'Paddy', market: 'Cuttack', state: 'Odisha', modal_price: 2183, min_price: 2050, max_price: 2250 },
    { commodity: 'Turmeric', market: 'Kandhamal', state: 'Odisha', modal_price: 8500, min_price: 7800, max_price: 9500 },
    { commodity: 'Groundnut', market: 'Bolangir', state: 'Odisha', modal_price: 5800, min_price: 5500, max_price: 6200 },
    { commodity: 'Tomato', market: 'Bhubaneswar', state: 'Odisha', modal_price: 3000, min_price: 2000, max_price: 4000 },
    { commodity: 'Cashew', market: 'Rayagada', state: 'Odisha', modal_price: 68000, min_price: 62000, max_price: 75000 },
    // ──────── PUNJAB ────────
    { commodity: 'Wheat', market: 'Khanna', state: 'Punjab', modal_price: 2275, min_price: 2200, max_price: 2400 },
    { commodity: 'Paddy', market: 'Amritsar', state: 'Punjab', modal_price: 2183, min_price: 2100, max_price: 2280 },
    { commodity: 'Maize', market: 'Hoshiarpur', state: 'Punjab', modal_price: 2150, min_price: 2000, max_price: 2300 },
    { commodity: 'Potato', market: 'Jalandhar', state: 'Punjab', modal_price: 1300, min_price: 1100, max_price: 1600 },
    { commodity: 'Cotton', market: 'Bathinda', state: 'Punjab', modal_price: 6700, min_price: 6400, max_price: 7100 },
    { commodity: 'Mustard', market: 'Ludhiana', state: 'Punjab', modal_price: 5500, min_price: 5200, max_price: 5900 },
    // ──────── RAJASTHAN ────────
    { commodity: 'Mustard', market: 'Jaipur', state: 'Rajasthan', modal_price: 5650, min_price: 5350, max_price: 6050 },
    { commodity: 'Coriander', market: 'Ramganj Mandi', state: 'Rajasthan', modal_price: 8000, min_price: 7200, max_price: 9200 },
    { commodity: 'Chickpea', market: 'Bikaner', state: 'Rajasthan', modal_price: 5600, min_price: 5300, max_price: 5950 },
    { commodity: 'Wheat', market: 'Kota', state: 'Rajasthan', modal_price: 2200, min_price: 2100, max_price: 2350 },
    { commodity: 'Bajra', market: 'Jodhpur', state: 'Rajasthan', modal_price: 2350, min_price: 2200, max_price: 2500 },
    { commodity: 'Fenugreek', market: 'Nagaur', state: 'Rajasthan', modal_price: 6500, min_price: 6000, max_price: 7200 },
    { commodity: 'Garlic', market: 'Kota', state: 'Rajasthan', modal_price: 9000, min_price: 7500, max_price: 11000 },
    { commodity: 'Moong', market: 'Bharatpur', state: 'Rajasthan', modal_price: 8500, min_price: 8000, max_price: 9200 },
    // ──────── SIKKIM ────────
    { commodity: 'Cardamom', market: 'Gangtok', state: 'Sikkim', modal_price: 140000, min_price: 120000, max_price: 160000 },
    { commodity: 'Ginger', market: 'Namchi', state: 'Sikkim', modal_price: 8000, min_price: 7000, max_price: 9200 },
    { commodity: 'Orange', market: 'Jorethang', state: 'Sikkim', modal_price: 5000, min_price: 4200, max_price: 6000 },
    // ──────── TAMIL NADU ────────
    { commodity: 'Coconut', market: 'Pollachi', state: 'Tamil Nadu', modal_price: 3500, min_price: 3000, max_price: 4100 },
    { commodity: 'Banana', market: 'Trichy', state: 'Tamil Nadu', modal_price: 2200, min_price: 1800, max_price: 2700 },
    { commodity: 'Paddy', market: 'Thanjavur', state: 'Tamil Nadu', modal_price: 2183, min_price: 2050, max_price: 2280 },
    { commodity: 'Tomato', market: 'Coimbatore', state: 'Tamil Nadu', modal_price: 3500, min_price: 2000, max_price: 5000 },
    { commodity: 'Tapioca', market: 'Salem', state: 'Tamil Nadu', modal_price: 1100, min_price: 900, max_price: 1400 },
    { commodity: 'Mango', market: 'Krishnagiri', state: 'Tamil Nadu', modal_price: 5500, min_price: 4000, max_price: 7500 },
    { commodity: 'Turmeric', market: 'Erode', state: 'Tamil Nadu', modal_price: 9200, min_price: 8500, max_price: 10500 },
    { commodity: 'Sugarcane', market: 'Vellore', state: 'Tamil Nadu', modal_price: 350, min_price: 330, max_price: 380 },
    // ──────── TELANGANA ────────
    { commodity: 'Paddy', market: 'Warangal', state: 'Telangana', modal_price: 2183, min_price: 2050, max_price: 2250 },
    { commodity: 'Cotton', market: 'Adilabad', state: 'Telangana', modal_price: 6800, min_price: 6400, max_price: 7200 },
    { commodity: 'Turmeric', market: 'Nizamabad', state: 'Telangana', modal_price: 8500, min_price: 7800, max_price: 9500 },
    { commodity: 'Maize', market: 'Karimnagar', state: 'Telangana', modal_price: 2100, min_price: 1950, max_price: 2300 },
    { commodity: 'Chilli (Dry)', market: 'Khammam', state: 'Telangana', modal_price: 11500, min_price: 10000, max_price: 13500 },
    { commodity: 'Groundnut', market: 'Mahbubnagar', state: 'Telangana', modal_price: 5800, min_price: 5500, max_price: 6200 },
    // ──────── TRIPURA ────────
    { commodity: 'Rice', market: 'Agartala', state: 'Tripura', modal_price: 2800, min_price: 2500, max_price: 3100 },
    { commodity: 'Pineapple', market: 'Udaipur', state: 'Tripura', modal_price: 2500, min_price: 2000, max_price: 3200 },
    { commodity: 'Jackfruit', market: 'Dharmanagar', state: 'Tripura', modal_price: 1500, min_price: 1100, max_price: 2000 },
    { commodity: 'Rubber', market: 'Khowai', state: 'Tripura', modal_price: 15000, min_price: 13500, max_price: 17000 },
    // ──────── UTTAR PRADESH ────────
    { commodity: 'Wheat', market: 'Agra', state: 'Uttar Pradesh', modal_price: 2175, min_price: 2100, max_price: 2280 },
    { commodity: 'Sugarcane', market: 'Muzaffarnagar', state: 'Uttar Pradesh', modal_price: 380, min_price: 360, max_price: 400 },
    { commodity: 'Potato', market: 'Aligarh', state: 'Uttar Pradesh', modal_price: 1200, min_price: 1000, max_price: 1500 },
    { commodity: 'Menthol Mint', market: 'Barabanki', state: 'Uttar Pradesh', modal_price: 1800, min_price: 1600, max_price: 2100 },
    { commodity: 'Onion', market: 'Hathras', state: 'Uttar Pradesh', modal_price: 1700, min_price: 1400, max_price: 2100 },
    { commodity: 'Paddy', market: 'Lucknow', state: 'Uttar Pradesh', modal_price: 2183, min_price: 2050, max_price: 2270 },
    { commodity: 'Mustard', market: 'Mathura', state: 'Uttar Pradesh', modal_price: 5600, min_price: 5300, max_price: 6000 },
    { commodity: 'Maize', market: 'Gorakhpur', state: 'Uttar Pradesh', modal_price: 2050, min_price: 1900, max_price: 2200 },
    // ──────── UTTARAKHAND ────────
    { commodity: 'Wheat', market: 'Haridwar', state: 'Uttarakhand', modal_price: 2200, min_price: 2100, max_price: 2350 },
    { commodity: 'Apple', market: 'Uttarkashi', state: 'Uttarakhand', modal_price: 8500, min_price: 7000, max_price: 11000 },
    { commodity: 'Mandarin', market: 'Almora', state: 'Uttarakhand', modal_price: 4000, min_price: 3200, max_price: 5000 },
    { commodity: 'Potato', market: 'Dehradun', state: 'Uttarakhand', modal_price: 1400, min_price: 1200, max_price: 1700 },
    { commodity: 'Linseed', market: 'Pithoragarh', state: 'Uttarakhand', modal_price: 5000, min_price: 4500, max_price: 5500 },
    // ──────── WEST BENGAL ────────
    { commodity: 'Jute', market: 'Murshidabad', state: 'West Bengal', modal_price: 5500, min_price: 5000, max_price: 6200 },
    { commodity: 'Rice', market: 'Bardhaman', state: 'West Bengal', modal_price: 2400, min_price: 2200, max_price: 2600 },
    { commodity: 'Potato', market: 'Hooghly', state: 'West Bengal', modal_price: 1200, min_price: 1000, max_price: 1500 },
    { commodity: 'Banana', market: 'Nadia', state: 'West Bengal', modal_price: 1800, min_price: 1400, max_price: 2300 },
    { commodity: 'Tomato', market: 'North 24 Parganas', state: 'West Bengal', modal_price: 3200, min_price: 2200, max_price: 4500 },
    { commodity: 'Mustard', market: 'Birbhum', state: 'West Bengal', modal_price: 5600, min_price: 5200, max_price: 6100 },
    // ──────── JAMMU AND KASHMIR ────────
    { commodity: 'Saffron', market: 'Pampore', state: 'Jammu and Kashmir', modal_price: 280000, min_price: 220000, max_price: 350000 },
    { commodity: 'Apple', market: 'Shopian', state: 'Jammu and Kashmir', modal_price: 10000, min_price: 8000, max_price: 13000 },
    { commodity: 'Walnut', market: 'Anantnag', state: 'Jammu and Kashmir', modal_price: 22000, min_price: 18000, max_price: 28000 },
    { commodity: 'Cherry', market: 'Srinagar', state: 'Jammu and Kashmir', modal_price: 15000, min_price: 12000, max_price: 20000 },
    { commodity: 'Pear', market: 'Sopore', state: 'Jammu and Kashmir', modal_price: 4500, min_price: 3800, max_price: 5500 },
    // ──────── HIMACHAL PRADESH (extras) ────────
    { commodity: 'Pear', market: 'Kinnaur', state: 'Himachal Pradesh', modal_price: 4500, min_price: 3800, max_price: 5500 },
    // ──────── LADAKH ────────
    { commodity: 'Apricot', market: 'Leh', state: 'Ladakh', modal_price: 12000, min_price: 10000, max_price: 15000 },
    { commodity: 'Sea Buckthorn', market: 'Kargil', state: 'Ladakh', modal_price: 8000, min_price: 6500, max_price: 9500 },
];

let cachedMandiPrices = null;
let mandiLastFetched = 0;
let mandiLiveCount = 0;

const normalizeMandiState = (state = '') => {
    const s = String(state).trim();
    const map = {
        'Keralam': 'Kerala',
        'NCT of Delhi': 'Delhi',
        'Orissa': 'Odisha',
        'Uttaranchal': 'Uttarakhand',
        'Jammu & Kashmir': 'Jammu and Kashmir',
    };
    return map[s] || s;
};

app.get('/api/mandi', async (req, res) => {
    const now = Date.now();
    const wantMeta = req.query.meta === '1' || req.query.meta === 'true';
    const forceRefresh = req.query.force === '1' || req.query.force === 'true';
    const hasApiKey = Boolean(process.env.DATA_GOV_API_KEY);
    const sendMandi = (records, source, updatedAt, liveCount = 0) => {
        if (wantMeta) {
            return res.json({ records, source, updatedAt, liveCount, hasApiKey });
        }
        return res.json(records);
    };

    const cacheAge = now - mandiLastFetched;
    // Allow force refresh if cache is older than 30s (prevents 429 rate limits on rapid clicks)
    const shouldServeCache = cachedMandiPrices && (
        forceRefresh ? cacheAge < 30000 : cacheAge < 3600000
    );
    if (shouldServeCache) {
        return sendMandi(cachedMandiPrices, 'cache', new Date(mandiLastFetched).toISOString(), mandiLiveCount);
    }
    try {
        const dataGovKey = process.env.DATA_GOV_API_KEY || '579b464db66ec23bdd000001cdd3946e44ce4aad7209ff7b23ac571b';
        const limit = hasApiKey ? 1000 : 100;
        const response = await axios.get(`https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070?api-key=${dataGovKey}&format=json&limit=${limit}`, { timeout: 12000 });
        if (response.data && response.data.records) {
            const mapped = response.data.records.map(r => ({
                commodity: String(r.commodity || '').trim(),
                market: String(r.market || '').trim(),
                state: normalizeMandiState(r.state),
                district: String(r.district || '').trim(),
                variety: String(r.variety || '').trim(),
                arrival_date: r.arrival_date || null,
                modal_price: parseFloat(r.modal_price) || 0,
                min_price: parseFloat(r.min_price) || 0,
                max_price: parseFloat(r.max_price) || 0,
                source: 'live'
            })).filter(r => r.commodity && r.market && r.modal_price > 0);

            // Combine real api data with our All-India Fallback Dataset to guarantee heavy diversity
            const taggedFallback = ALL_INDIA_MANDI_FALLBACK.map(item => ({ ...item, source: 'reference' }));
            const merged = [...mapped, ...taggedFallback];

            // Remove exact duplicates by stringifying commodity+market+state (live wins because it's first)
            const uniqueMap = new Map();
            merged.forEach(item => {
                const key = `${item.commodity}-${item.market}-${item.state}`.toLowerCase();
                if (!uniqueMap.has(key)) {
                    uniqueMap.set(key, item);
                }
            });

            const finalData = Array.from(uniqueMap.values());
            cachedMandiPrices = finalData;
            mandiLastFetched = now;
            mandiLiveCount = mapped.length;
            return sendMandi(finalData, mapped.length > 0 ? 'live' : 'fallback', new Date(now).toISOString(), mapped.length);
        }
    } catch (e) {
        console.log("Error fetching real mandi prices", e.message);
    }
    // Fallback if data.gov.in crashes or rate-limits
    const fallbackRecords = ALL_INDIA_MANDI_FALLBACK.map(item => ({ ...item, source: 'reference' }));
    sendMandi(fallbackRecords, 'fallback', new Date(now).toISOString(), 0);
});

const ALL_SCHEMES = [
        {
            id: 'pm-kisan',
            title: 'PM-Kisan Samman Nidhi',
            provider: 'Central Govt',
            level: 'Central',
            states: ['All'],
            category: 'Income Support',
            benefit: '₹6,000 / year',
            eligibility: 'Landholding Farmer Families',
            landSizes: ['small', 'medium', 'all'],
            status: 'Open Year-Round',
            helpline: '155261',
            link: 'https://pmkisan.gov.in/',
            details: 'Direct income support of ₹6,000 per year in three equal installments of ₹2,000 deposited directly into Aadhaar-seeded bank accounts.',
            docs: ['Aadhaar Card', 'Land Ownership Records (RoR)', 'Bank Passbook (Aadhaar-linked)', 'Active Mobile Number'],
            steps: ['Visit pmkisan.gov.in or your nearest CSC center.', 'Select "New Farmer Registration" and verify Aadhaar with OTP.', 'Fill land details and upload ownership proof.', 'Complete e-KYC to start receiving installments.']
        },
        {
            id: 'pmfby',
            title: 'PM Fasal Bima Yojana',
            provider: 'Central Govt',
            level: 'Central',
            states: ['All'],
            category: 'Insurance',
            benefit: 'Full Crop Insurance',
            eligibility: 'All Farmers (Loanee & Non-Loanee)',
            landSizes: ['tenant', 'small', 'medium', 'all'],
            status: 'Seasonal (Kharif / Rabi)',
            helpline: '14447',
            link: 'https://pmfby.gov.in/',
            details: 'Low-premium crop insurance (2% Kharif, 1.5% Rabi, 5% commercial crops) covering natural calamities, pests, and post-harvest losses.',
            docs: ['Aadhaar Card', 'Land Records / Tenancy Agreement', 'Sowing Certificate', 'Bank Account Details'],
            steps: ['Register at pmfby.gov.in, bank branch, or CSC before season cut-off.', 'Select your state, district, and notified crop.', 'Pay the farmer share of the premium.', 'Report any crop loss within 72 hours via the Crop Insurance App or helpline 14447.']
        },
        {
            id: 'kcc',
            title: 'Kisan Credit Card (KCC)',
            provider: 'Banks / NABARD',
            level: 'Central',
            states: ['All'],
            category: 'Loans / Credit',
            benefit: 'Low-Interest Crop Loans (4%*)',
            eligibility: 'Owner Cultivators, Tenant Farmers & SHGs',
            landSizes: ['tenant', 'small', 'medium', 'all'],
            status: 'Open Year-Round',
            helpline: '18001801551',
            link: 'https://www.myscheme.gov.in/schemes/kcc',
            details: 'Short-term credit for seeds, fertilizers, pesticides, and harvest costs with 3% interest subvention for prompt repayment.',
            docs: ['KCC Application Form', 'Aadhaar & PAN / ID Proof', 'Land Documents / Lease Agreement', '2 Passport Photos'],
            steps: ['Download or collect the KCC form from your bank branch.', 'Submit ID, land/lease documents, and crop plan.', 'Bank verifies eligibility and sanctions credit limit.', 'Receive KCC card for seasonal withdrawals and repayments.']
        },
        {
            id: 'pm-kusum',
            title: 'PM-KUSUM Solar Pump Scheme',
            provider: 'MNRE',
            level: 'Central',
            states: ['All'],
            category: 'Solar / Subsidies',
            benefit: 'Up to 60% Solar Subsidy',
            eligibility: 'Individual Farmers, FPOs & Panchayats',
            landSizes: ['small', 'medium', 'all'],
            status: 'Subsidy Open',
            helpline: '18001803333',
            link: 'https://pmkusum.mnre.gov.in/',
            details: 'Subsidies for installing standalone solar agriculture pumps (up to 7.5 HP) and solarizing existing grid-connected irrigation pumps.',
            docs: ['Aadhaar Card', 'Land Ownership Papers', 'Bank Account Passbook', 'Existing Electricity Bill (if solarizing)'],
            steps: ['Apply on your state renewable energy nodal portal linked from pmkusum.mnre.gov.in.', 'Choose pump capacity and approved vendor.', 'Pay farmer contribution share after approval.', 'Vendor installs pump and subsidy is settled automatically.']
        },
        {
            id: 'smam',
            title: 'Agri Mechanization (SMAM) Subsidy',
            provider: 'Ministry of Agriculture',
            level: 'Central',
            states: ['All'],
            category: 'Equipment',
            benefit: '40%–50% Machinery Subsidy',
            eligibility: 'Small, Marginal & Women Farmers',
            landSizes: ['small', 'medium', 'all'],
            status: 'Subsidy Open',
            helpline: '18001801551',
            link: 'https://agrimachinery.nic.in/',
            details: 'Subsidies on tractors, power tillers, sprayers, rotavators, drones, and custom hiring centers to reduce labor cost.',
            docs: ['Aadhaar Card', 'Land Record', 'Bank Passbook', 'Caste Certificate (if SC/ST)'],
            steps: ['Register on agrimachinery.nic.in as an individual farmer.', 'Select the approved machine/implement and dealer.', 'Upload documents and wait for district approval.', 'Purchase the machine; subsidy is credited via DBT.']
        },
        {
            id: 'aif',
            title: 'Agri-Infrastructure Fund (AIF)',
            provider: 'Central Govt',
            level: 'Central',
            states: ['All'],
            category: 'Loans / Credit',
            benefit: '3% Interest Subvention Loan',
            eligibility: 'Farmers, FPOs, Cooperatives & Startups',
            landSizes: ['medium', 'all'],
            status: 'Open Year-Round',
            helpline: '18001801551',
            link: 'https://agriinfra.dac.gov.in/',
            details: 'Medium-to-long-term debt financing for cold storages, warehouses, grading units, and farm-gate post-harvest assets.',
            docs: ['Detailed Project Report (DPR)', 'KYC Documents', 'Land / Lease Papers', 'Bank Loan Application'],
            steps: ['Register on agriinfra.dac.gov.in.', 'Submit project details and DPR online.', 'Select preferred lending bank.', 'Receive sanction and 3% annual interest subvention.']
        },
        {
            id: 'pm-kmy',
            title: 'PM-Kisan Maandhan (Pension)',
            provider: 'Central Govt',
            level: 'Central',
            states: ['All'],
            category: 'Pension',
            benefit: '₹3,000 / month Pension',
            eligibility: 'Small & Marginal Farmers (18–40 yrs)',
            landSizes: ['small', 'all'],
            status: 'Open Year-Round',
            helpline: '18002676888',
            link: 'https://maandhan.in/',
            details: 'Voluntary contributory pension scheme guaranteeing ₹3,000/month pension after age 60, with equal government matching contribution.',
            docs: ['Aadhaar Card', 'Savings Bank Account / PM-Kisan Account', 'Mobile Number'],
            steps: ['Visit nearest CSC or maandhan.in self-enrollment.', 'Provide Aadhaar and bank details for auto-debit.', 'Pay small monthly contribution (₹55–₹200 based on age).', 'Download your Kisan Pension Card.']
        },
        {
            id: 'soil-health',
            title: 'Soil Health Card Scheme',
            provider: 'Ministry of Agriculture',
            level: 'Central',
            states: ['All'],
            category: 'Equipment',
            benefit: 'Free Soil Testing & NPK Plan',
            eligibility: 'All Farmers',
            landSizes: ['tenant', 'small', 'medium', 'all'],
            status: 'Open Year-Round',
            helpline: '18001801551',
            link: 'https://soilhealth.dac.gov.in/',
            details: 'Provides crop-wise nutrient and fertilizer recommendations based on soil testing of 12 key parameters (NPK, pH, EC, micronutrients).',
            docs: ['Aadhaar Card', 'Plot / Survey Number', 'Mobile Number'],
            steps: ['Contact your village agri officer or local soil lab.', 'Submit a soil sample from your plot.', 'Track report status online at soilhealth.dac.gov.in.', 'Follow the recommended fertilizer dosage.']
        },
        {
            id: 'rythu-bharosa',
            title: 'Indiramma / Rythu Bharosa',
            provider: 'Telangana Govt',
            level: 'State',
            states: ['Telangana'],
            category: 'Income Support',
            benefit: '₹12,000 / acre / year',
            eligibility: 'Cultivating Farmers & Agricultural Families',
            landSizes: ['tenant', 'small', 'medium', 'all'],
            status: 'State Scheme',
            helpline: '18004252515',
            link: 'https://rythubharosa.telangana.gov.in/',
            details: 'State investment support assisting farmers with seeds, fertilizers, labor, and cultivation expenses across Kharif and Rabi seasons.',
            docs: ['Aadhaar Card', 'Pattadar Passbook', 'Bank Account Details', 'Mobile Number'],
            steps: ['Visit your Mandal Agriculture Extension Officer (AEO) or Rythu Vedika.', 'Verify land/passbook records.', 'Ensure Aadhaar-linked active bank account.', 'Receive direct DBT transfer each season.']
        },
        {
            id: 'annadata-sukhibhava',
            title: 'Annadata Sukhibhava',
            provider: 'Andhra Pradesh Govt',
            level: 'State',
            states: ['Andhra Pradesh'],
            category: 'Income Support',
            benefit: 'Up to ₹20,000 / year*',
            eligibility: 'Eligible Farmers (including PM-Kisan top-up)',
            landSizes: ['small', 'medium', 'all'],
            status: 'State Scheme',
            helpline: '1902',
            link: 'https://annadatasukhibhava.ap.gov.in/',
            details: 'Combined state + PM-Kisan income support deposited into farmers’ accounts in seasonal installments to ease input expenses.',
            docs: ['Aadhaar Card', 'Webland / Land Record', 'NPCI-linked Bank Account', 'Rice Card (if applicable)'],
            steps: ['Check status at your village secretariat (Rythu Seva Kendra).', 'Complete e-KYC with biometric/OTP.', 'Ensure NPCI mapping in your bank account.', 'Track installment payout on the portal.']
        },
        {
            id: 'namo-shetkari',
            title: 'Namo Shetkari Mahasanman Nidhi',
            provider: 'Maharashtra Govt',
            level: 'State',
            states: ['Maharashtra'],
            category: 'Income Support',
            benefit: '₹6,000 / year (State Top-up)',
            eligibility: 'PM-Kisan Registered Maharashtra Farmers',
            landSizes: ['small', 'medium', 'all'],
            status: 'State Scheme',
            helpline: '18001208040',
            link: 'https://mahadbt.maharashtra.gov.in/',
            details: 'Additional ₹6,000 annual state grant on top of PM-Kisan (₹12,000 combined per year) paid in three installments.',
            docs: ['PM-Kisan Registration ID', 'Aadhaar Card', '7/12 Land Extract', 'Bank Account'],
            steps: ['Keep your PM-Kisan registration & e-KYC active.', 'Verify 7/12 land record linkage.', 'Check eligibility status on MahaDBT portal.', 'Installments credit automatically to your bank.']
        },
        {
            id: 'raitha-vidya-nidhi',
            title: 'Karnataka Raitha Siri / Krishi Bhagya',
            provider: 'Karnataka Govt',
            level: 'State',
            states: ['Karnataka'],
            category: 'Solar / Subsidies',
            benefit: 'Farm Pond & Micro-Irrigation Subsidy',
            eligibility: 'Rainfed & Small Farmers in Karnataka',
            landSizes: ['small', 'medium', 'all'],
            status: 'State Scheme',
            helpline: '18004253553',
            link: 'https://raitamitra.karnataka.gov.in/',
            details: 'Provides major subsidies for farm ponds, polyhouses, diesel/solar pump sets, and drip/sprinkler irrigation for dryland farming.',
            docs: ['FRUITS ID / FID', 'Aadhaar Card', 'RTC (Pahani) Land Record', 'Bank Passbook'],
            steps: ['Create/verify your FRUITS ID at your Raitha Samparka Kendra.', 'Apply online via KKisan / Raita Mitra portal.', 'Await field verification by the agriculture officer.', 'Receive subsidy after asset installation.']
        },
        {
            id: 'pm-rkvy-tn',
            title: 'TN Micro Irrigation Subsidy',
            provider: 'Tamil Nadu Govt',
            level: 'State',
            states: ['Tamil Nadu'],
            category: 'Solar / Subsidies',
            benefit: 'Up to 100% Drip Subsidy (Small)',
            eligibility: 'Small/Marginal Farmers (75% for Others)',
            landSizes: ['small', 'medium', 'all'],
            status: 'Subsidy Open',
            helpline: '18004251660',
            link: 'https://tnhorticulture.tn.gov.in/',
            details: 'Dramatically reduces water use and boosts yield with up to 100% subsidy on drip and sprinkler irrigation kits for small farmers.',
            docs: ['Chitta / Adangal Land Extract', 'FMB Sketch', 'Aadhaar Card', 'Passport Photo'],
            steps: ['Register on tnhorticulture.tn.gov.in or visit Uzhavan app.', 'Choose empaneled micro-irrigation company.', 'Upload land documents and get field inspection.', 'Install system with subsidized payment.']
        },
        {
            id: 'kalia-odisha',
            title: 'CM-Kisan (formerly KALIA)',
            provider: 'Odisha Govt',
            level: 'State',
            states: ['Odisha'],
            category: 'Income Support',
            benefit: '₹4,000 / year + Landless Aid',
            eligibility: 'Small, Marginal & Landless Agri Families',
            landSizes: ['tenant', 'small', 'all'],
            status: 'State Scheme',
            helpline: '18005721122',
            link: 'https://cmkisan.odisha.gov.in/',
            details: 'Financial assistance for cultivation inputs to small farmers and livelihood support for landless agricultural households.',
            docs: ['Aadhaar Card', 'Ration Card', 'Bank Account Details', 'Land Record (if owner)'],
            steps: ['Visit cmkisan.odisha.gov.in or Mo Seba Kendra.', 'Check beneficiary status or submit new application.', 'Verify Aadhaar & bank account mapping.', 'Receive direct benefit transfer seasonally.']
        },
        {
            id: 'up-kisan-yojana',
            title: 'UP Agriculture Mechanization & Seed Subsidy',
            provider: 'Uttar Pradesh Govt',
            level: 'State',
            states: ['Uttar Pradesh'],
            category: 'Equipment',
            benefit: 'Up to 50% Seed & Tool Subsidy',
            eligibility: 'UP Registered Farmers',
            landSizes: ['small', 'medium', 'all'],
            status: 'Seasonal',
            helpline: '18001801551',
            link: 'https://agriculture.up.gov.in/',
            details: 'Subsidies on certified seeds, sprayers, solar fencing, and farm implements delivered directly through UP Agriculture DBT.',
            docs: ['Kisan Panjikaran (UP DBT ID)', 'Aadhaar Card', 'Khatauni Land Record', 'Bank Passbook'],
            steps: ['Register at agriculture.up.gov.in to get your UP DBT ID.', 'Book seed/equipment token during the open window.', 'Purchase from authorized store or government center.', 'Subsidy transfers directly to your bank account.']
        },
        {
            id: 'punjab-dsr',
            title: 'Punjab Direct Seeding of Rice (DSR)',
            provider: 'Punjab Govt',
            level: 'State',
            states: ['Punjab'],
            category: 'Solar / Subsidies',
            benefit: '₹1,500 / acre Incentive',
            eligibility: 'Punjab Paddy Farmers Using DSR',
            landSizes: ['small', 'medium', 'all'],
            status: 'Seasonal (Kharif)',
            helpline: '18001801551',
            link: 'https://agrimachinerypb.com/',
            details: 'Financial incentive per acre to promote direct seeding of rice, saving groundwater and reducing transplanting labor cost.',
            docs: ['Aadhaar Card', 'Land Record (Jamabandi)', 'Bank Account Details', 'DSR Field Verification'],
            steps: ['Register on agrimachinerypb.com before sowing.', 'Enter plot details and area under DSR.', 'Agriculture officer verifies the field.', 'Incentive is credited via DBT to your bank.']
        },
        {
            id: 'gujarat-ikhedut',
            title: 'i-Khedut Portal Agri Subsidies',
            provider: 'Gujarat Govt',
            level: 'State',
            states: ['Gujarat'],
            category: 'Equipment',
            benefit: 'Up to 50% Equipment & Input Subsidy',
            eligibility: 'Registered Gujarat Farmers',
            landSizes: ['small', 'medium', 'all'],
            status: 'Subsidy Open',
            helpline: '18001801551',
            link: 'https://ikhedut.gujarat.gov.in/',
            details: 'Single-window portal for subsidies on tractors, tarpaulins, drip irrigation, seeds, horticulture, and farm mechanization in Gujarat.',
            docs: ['Aadhaar Card', '7/12 & 8A Land Extract', 'Bank Passbook', 'Ration Card'],
            steps: ['Visit ikhedut.gujarat.gov.in and choose your scheme.', 'Submit online application with land details.', 'Print signed form and submit to Gram Sevak/taluka office.', 'Receive DBT subsidy after verification.']
        },
        {
            id: 'mp-kisan-kalyan',
            title: 'Mukhyamantri Kisan Kalyan Yojana',
            provider: 'Madhya Pradesh Govt',
            level: 'State',
            states: ['Madhya Pradesh'],
            category: 'Income Support',
            benefit: '₹6,000 / year (State Top-up)',
            eligibility: 'PM-Kisan Eligible MP Farmers',
            landSizes: ['small', 'medium', 'all'],
            status: 'State Scheme',
            helpline: '181',
            link: 'https://saara.mp.gov.in/',
            details: 'State income support paid in addition to PM-Kisan, giving Madhya Pradesh farmers a combined ₹12,000 annual benefit.',
            docs: ['Aadhaar Card', 'Samagra ID', 'PM-Kisan Registration', 'Khasra/Khatauni Land Record'],
            steps: ['Ensure PM-Kisan registration and e-KYC are active.', 'Link Samagra ID with land records on SAARA portal.', 'Patwari verifies eligibility digitally.', 'Installments transfer directly via DBT.']
        },
        {
            id: 'rajasthan-tarbandi',
            title: 'Rajasthan Tarbandi (Farm Fencing)',
            provider: 'Rajasthan Govt',
            level: 'State',
            states: ['Rajasthan'],
            category: 'Equipment',
            benefit: '50%–70% Fencing Subsidy (up to ₹48,000)',
            eligibility: 'Farmers in Rajasthan (min 0.5–1.5 ha)',
            landSizes: ['small', 'medium', 'all'],
            status: 'Subsidy Open',
            helpline: '18001806127',
            link: 'https://rajkisan.rajasthan.gov.in/',
            details: 'Subsidy for barbed-wire farm fencing to protect standing crops from stray animals and wildlife.',
            docs: ['Jan Aadhaar Card', 'Jamabandi Land Copy', 'Bank Passbook', 'Field Map (Naksha)'],
            steps: ['Register on rajkisan.rajasthan.gov.in using Jan Aadhaar.', 'Apply under Tarbandi subsidy category.', 'Await technical sanction and complete fencing.', 'Upload geo-tagged photo for DBT subsidy payout.']
        },
        {
            id: 'haryana-mfmb',
            title: 'Meri Fasal Mera Byora (MFMB)',
            provider: 'Haryana Govt',
            level: 'State',
            states: ['Haryana'],
            category: 'Income Support',
            benefit: 'MSP Procurement + Crop Subsidies',
            eligibility: 'All Haryana Cultivators',
            landSizes: ['tenant', 'small', 'medium', 'all'],
            status: 'Seasonal (Kharif / Rabi)',
            helpline: '18001802117',
            link: 'https://fasal.haryana.gov.in/',
            details: 'Unified crop registration gateway enabling MSP sale, Bhavantar Bharpayee compensation, seed/machinery subsidies, and disaster relief.',
            docs: ['Parivar Pehchan Patra (PPP)', 'Aadhaar Card', 'Land Record (Khasra)', 'Bank Passbook'],
            steps: ['Visit fasal.haryana.gov.in and log in with PPP/mobile OTP.', 'Enter land and sown crop details for the season.', 'Confirm mandi preference for MSP procurement.', 'Access subsidies and compensation automatically.']
        },
        {
            id: 'kerala-karshaka',
            title: 'Kerala Karshaka Pension & Subhiksha',
            provider: 'Kerala Govt',
            level: 'State',
            states: ['Kerala'],
            category: 'Pension',
            benefit: '₹1,600 / month Pension + Support',
            eligibility: 'Registered Kerala Farmers (60+ yrs)',
            landSizes: ['tenant', 'small', 'all'],
            status: 'State Scheme',
            helpline: '18004251661',
            link: 'https://keralaagriculture.gov.in/',
            details: 'Monthly welfare pension and cultivation support through Krishi Bhavans to boost food security and farmer livelihoods in Kerala.',
            docs: ['Aadhaar Card', 'Krishi Bhavan Registration', 'Bank Account Passbook', 'Age Proof'],
            steps: ['Register at your local Krishi Bhavan.', 'Submit pension or input-support application.', 'Verify bank and Aadhaar details.', 'Receive monthly pension or seasonal aid via DBT.']
        },
        {
            id: 'wb-krishak-bandhu',
            title: 'Krishak Bandhu Scheme',
            provider: 'West Bengal Govt',
            level: 'State',
            states: ['West Bengal'],
            category: 'Income Support',
            benefit: '₹4,000–₹10,000 / year + Life Cover',
            eligibility: 'Farmers & Sharecroppers (18–60 yrs)',
            landSizes: ['tenant', 'small', 'medium', 'all'],
            status: 'Open Year-Round',
            helpline: '8336957370',
            link: 'https://krishakbandhu.wb.gov.in/',
            details: 'Annual cultivation grant paid in two installments (Kharif & Rabi) plus ₹2 lakh death benefit coverage for eligible farmer families.',
            docs: ['Voter ID & Aadhaar Card', 'RoR / Land Record (or Bargadar proof)', 'Bank Passbook', 'Passport Photo'],
            steps: ['Apply at Duare Sarkar camp or local Block Agri Office.', 'Submit ID, land/sharecropper proof, and bank details.', 'Track status online at krishakbandhu.wb.gov.in.', 'Receive seasonal installments directly.']
        },
        {
            id: 'bihar-diesel-input',
            title: 'Bihar Diesel & Krishi Input Subsidy',
            provider: 'Bihar Govt',
            level: 'State',
            states: ['Bihar'],
            category: 'Solar / Subsidies',
            benefit: '₹75 / L Diesel Subsidy + Relief',
            eligibility: 'Bihar Registered Farmers',
            landSizes: ['tenant', 'small', 'medium', 'all'],
            status: 'Seasonal',
            helpline: '18001801551',
            link: 'https://dbtagriculture.bihar.gov.in/',
            details: 'Subsidy on diesel used for irrigation during deficit rainfall and input relief grants during droughts or floods.',
            docs: ['Bihar DBT Farmer Reg ID', 'Aadhaar Card', 'Diesel Purchase Receipt', 'Land Receipt / LPC'],
            steps: ['Register at dbtagriculture.bihar.gov.in.', 'Select Diesel Subsidy or Input Relief.', 'Upload computerised diesel receipt and plot details.', 'Subsidy is credited directly to your Aadhaar-linked bank.']
        },
        {
            id: 'digital-agri',
            title: 'Digital Agriculture Mission',
            provider: 'Ministry of Agriculture',
            level: 'Central',
            states: ['All'],
            category: 'Equipment',
            benefit: 'Farmer ID & Advisory Access',
            eligibility: 'All Farmers',
            landSizes: ['tenant', 'small', 'medium', 'all'],
            status: 'Open Year-Round',
            helpline: '18001801551',
            link: 'https://agriwelfare.gov.in/',
            details: 'Unified digital registry giving farmers a verifiable Farmer ID (AgriStack) for paperless access to loans, insurance, and schemes.',
            docs: ['Aadhaar Card', 'Mobile Number', 'Land Record Details'],
            steps: ['Visit your local camp/CSC or state AgriStack portal.', 'Complete Aadhaar e-KYC and link land plots.', 'Receive your unique digital Farmer ID.', 'Use it across PMFBY, KCC, and subsidy portals.']
        }
    ];

app.get('/api/schemes', (req, res) => {
    res.json(ALL_SCHEMES);
});

const DEFAULT_OUTBREAKS = [
    { crop: 'Tomato', disease: 'Early Blight', status: 'HIGH RISK', color: 'bg-red-500' },
    { crop: 'Wheat', disease: 'Yellow Rust', status: 'MONITOR', color: 'bg-yellow-500' },
    { crop: 'Maize', disease: 'Fall Armyworm', status: 'EMERGING', color: 'bg-orange-500' }
];

app.get('/api/outbreaks', (req, res) => {
    res.json(DEFAULT_OUTBREAKS);
});

// Real nearby agri-shops proxy (Overpass with proper User-Agent + Photon fallback + cache)
const nearbyShopsCache = new Map();

const haversineKmServer = (lat1, lon1, lat2, lon2) => {
    const toRad = (v) => (v * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const inferShopTagsServer = (tags = {}) => {
    const out = new Set();
    const raw = JSON.stringify(tags).toLowerCase();
    if (tags.shop === 'agrarian' || raw.includes('seed')) out.add('Seeds');
    if (raw.includes('fertil')) out.add('Fertilizers');
    if (raw.includes('pesticid') || raw.includes('agro')) out.add('Pesticides');
    if (raw.includes('organic') || raw.includes('bio') || tags.shop === 'garden_centre' || tags.landuse === 'plant_nursery') out.add('Organic');
    if (raw.includes('irrigat') || raw.includes('tool') || raw.includes('hardware')) out.add('Irrigation & Tools');
    if (out.size === 0) {
        out.add('Seeds');
        out.add('Fertilizers');
    }
    return Array.from(out);
};

app.get('/api/shops/nearby', async (req, res) => {
    const lat = parseFloat(req.query.lat);
    const lon = parseFloat(req.query.lon);
    const radiusKm = Math.min(Math.max(parseFloat(req.query.radius) || 10, 0.5), 50);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
        return res.status(400).json({ error: 'Valid lat and lon are required.' });
    }

    const googleKey = process.env.GOOGLE_PLACES_API_KEY;
    const hasGoogleKey = Boolean(googleKey);
    const cacheKey = `${hasGoogleKey ? 'g' : 'o'}_${lat.toFixed(2)},${lon.toFixed(2)},${radiusKm}`;
    const cacheTtl = hasGoogleKey ? 24 * 60 * 60 * 1000 : 30 * 60 * 1000; // 24h for Google Places, 30m for OSM
    const cached = nearbyShopsCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < cacheTtl) {
        return res.json({ ...cached.data, cached: true, hasGoogleKey });
    }

    let shops = [];
    let source = 'empty';

    // 1. TIER 1: Google Places API (New) — real Indian agri shops, phones, ratings & hours
    if (googleKey) {
        try {
            const gRes = await axios.post(
                'https://places.googleapis.com/v1/places:searchText',
                {
                    textQuery: 'fertilizer seed pesticide agriculture shop',
                    languageCode: 'en',
                    regionCode: 'IN',
                    maxResultCount: 20,
                    locationBias: {
                        circle: {
                            center: { latitude: lat, longitude: lon },
                            radius: Math.min(radiusKm * 1000, 50000),
                        },
                    },
                },
                {
                    headers: {
                        'Content-Type': 'application/json',
                        'X-Goog-Api-Key': googleKey,
                        'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.location,places.rating,places.userRatingCount,places.nationalPhoneNumber,places.currentOpeningHours.openNow,places.googleMapsUri,places.types',
                    },
                    timeout: 12000,
                }
            );

            const places = gRes.data?.places || [];
            shops = places.map(p => {
                const pLat = p.location?.latitude;
                const pLon = p.location?.longitude;
                const dist = Number.isFinite(pLat) && Number.isFinite(pLon)
                    ? haversineKmServer(lat, lon, pLat, pLon)
                    : null;
                const name = p.displayName?.text || '';
                const tags = inferShopTagsServer({ name, types: p.types || [] });
                const openNow = p.currentOpeningHours?.openNow;
                return {
                    id: `gplace_${p.id}`,
                    name,
                    owner: '',
                    location: p.formattedAddress || 'India',
                    distanceKm: dist != null ? Number(dist.toFixed(1)) : null,
                    distance: dist != null ? `${dist.toFixed(1)} km` : null,
                    lat: pLat,
                    lon: pLon,
                    phone: (p.nationalPhoneNumber || '').replace(/[^\d+]/g, ''),
                    rating: p.rating || null,
                    reviewCount: p.userRatingCount || 0,
                    status: typeof openNow === 'boolean' ? (openNow ? 'Open Now' : 'Closed') : '',
                    mapsUrl: p.googleMapsUri || '',
                    openingHours: '',
                    tags,
                    categories: tags,
                    source: 'google',
                };
            }).filter(s => s.name);

            if (shops.length > 0) source = 'google';
        } catch (e) {
            console.log('Google Places error:', e.response?.status, e.response?.data?.error?.message || e.message);
        }
    }

    // 2. TIER 2: Overpass API (fast tag-only query) if Google isn't configured or returned empty
    if (shops.length === 0) {
        const headers = {
            'Content-Type': 'application/x-www-form-urlencoded',
            'User-Agent': 'SmartCropDoctor/2.2 (nikilreddy726@gmail.com)',
        };
        const radiusM = Math.round(radiusKm * 1000);
        const query = `[out:json][timeout:12];(node["shop"="agrarian"](around:${radiusM},${lat},${lon});node["shop"="garden_centre"](around:${radiusM},${lat},${lon});node["shop"="farm"](around:${radiusM},${lat},${lon});way["shop"="agrarian"](around:${radiusM},${lat},${lon});way["shop"="garden_centre"](around:${radiusM},${lat},${lon}););out center 30;`;

        for (const url of ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']) {
            if (shops.length > 0) break;
            try {
                const ovRes = await axios.post(url, `data=${encodeURIComponent(query)}`, { headers, timeout: 10000 });
                if (ovRes.data && Array.isArray(ovRes.data.elements)) {
                    shops = ovRes.data.elements
                        .map(el => {
                            const elLat = el.lat ?? el.center?.lat;
                            const elLon = el.lon ?? el.center?.lon;
                            if (!Number.isFinite(elLat) || !Number.isFinite(elLon)) return null;
                            const tg = el.tags || {};
                            const name = tg.name || tg['name:en'] || '';
                            if (!name) return null;
                            const dist = haversineKmServer(lat, lon, elLat, elLon);
                            const addrParts = [tg['addr:street'], tg['addr:suburb'], tg['addr:city'] || tg['addr:district'], tg['addr:state']].filter(Boolean);
                            const rawPhone = (tg.phone || tg['contact:phone'] || '').split(';')[0].trim();
                            return {
                                id: `osm_${el.type}_${el.id}`,
                                name,
                                owner: tg.operator || '',
                                location: addrParts.join(', ') || 'Nearby Area',
                                distanceKm: Number(dist.toFixed(1)),
                                distance: `${dist.toFixed(1)} km`,
                                lat: elLat,
                                lon: elLon,
                                phone: rawPhone.replace(/[^\d+]/g, ''),
                                openingHours: tg.opening_hours || '',
                                tags: inferShopTagsServer(tg),
                                categories: inferShopTagsServer(tg),
                                source: 'live',
                            };
                        })
                        .filter(Boolean);
                    if (shops.length > 0) source = 'live';
                }
            } catch (e) {
                console.log(`Overpass ${url} failed:`, e.response?.status || e.message);
            }
        }
    }

    // 3. TIER 3: Photon (Komoot) restricted to India & within radiusKm
    if (shops.length === 0) {
        const seen = new Set();
        const collected = [];
        for (const term of ['seeds', 'fertilizer', 'agro', 'krishi']) {
            try {
                const phRes = await axios.get(`https://photon.komoot.io/api/?q=${encodeURIComponent(term)}&lat=${lat}&lon=${lon}&limit=10`, { timeout: 7000 });
                const features = phRes.data?.features || [];
                for (const f of features) {
                    const p = f.properties || {};
                    const [fLon, fLat] = f.geometry?.coordinates || [];
                    if (p.countrycode !== 'IN' || !Number.isFinite(fLat) || !Number.isFinite(fLon)) continue;
                    const name = (p.name || '').trim();
                    if (!name || name.toLowerCase() === term) continue;
                    const dist = haversineKmServer(lat, lon, fLat, fLon);
                    if (dist > radiusKm) continue;
                    const key = `${name.toLowerCase()}_${fLat.toFixed(3)}_${fLon.toFixed(3)}`;
                    if (seen.has(key)) continue;
                    seen.add(key);
                    const loc = [p.street, p.city || p.county, p.state].filter(Boolean).join(', ') || 'Nearby Area';
                    collected.push({
                        id: `photon_${p.osm_id || key}`,
                        name,
                        owner: '',
                        location: loc,
                        distanceKm: Number(dist.toFixed(1)),
                        distance: `${dist.toFixed(1)} km`,
                        lat: fLat,
                        lon: fLon,
                        phone: '',
                        openingHours: '',
                        tags: inferShopTagsServer({ name, ...p }),
                        categories: inferShopTagsServer({ name, ...p }),
                        source: 'live',
                    });
                }
            } catch (e) {
                console.log(`Photon ${term} failed:`, e.message);
            }
        }
        if (collected.length > 0) {
            shops = collected;
            source = 'live';
        }
    }

    shops.sort((a, b) => (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999));
    const payload = { shops, count: shops.length, lat, lon, radiusKm, source, hasGoogleKey };
    nearbyShopsCache.set(cacheKey, { ts: Date.now(), data: payload });
    res.json(payload);
});

const localShops = [];

app.post('/api/shops', async (req, res) => {
    const { name, owner, phone, location, category } = req.body || {};
    if (!name || !location) {
        return res.status(400).json({ error: 'Shop name and location are required.' });
    }
    const shop = {
        name: String(name).trim().slice(0, 120),
        owner: String(owner || '').trim().slice(0, 80),
        phone: String(phone || '').replace(/[^\d+]/g, '').slice(0, 16),
        location: String(location).trim().slice(0, 200),
        tags: [String(category || 'Seeds').trim()],
        categories: [String(category || 'Seeds').trim()],
        source: 'community',
        createdAt: new Date().toISOString(),
    };
    if (!db) {
        const entry = { id: `local_shop_${Date.now()}`, ...shop };
        localShops.unshift(entry);
        return res.json(entry);
    }
    try {
        const doc = await db.collection('shops').add({
            ...shop,
            timestamp: admin.firestore.FieldValue.serverTimestamp(),
        });
        return res.json({ id: doc.id, ...shop });
    } catch (e) {
        console.error('Save shop error:', e.message);
        return res.status(500).json({ error: e.message });
    }
});

app.get('/api/shops', async (req, res) => {
    let communityShops = [...localShops];
    if (db) {
        try {
            const snap = await db.collection('shops').orderBy('timestamp', 'desc').limit(50).get();
            communityShops = snap.docs.map(d => ({ id: d.id, ...d.data(), source: 'community' }));
        } catch (e) {
            console.log('Fetch Firestore shops error:', e.message);
        }
    }
    const defaults = [
        {
            name: 'Krishi Seva Kendra', owner: 'Rajesh Patel', distance: '1.2 km',
            rating: 4.9, tags: ['Certified Seeds', 'Expert Advice', 'Pesticides'],
            image: 'https://images.unsplash.com/photo-1595152772835-219674b2a8a6?auto=format&fit=crop&q=80&w=400',
            verified: true, status: 'Open Now', phone: '9848012345', location: 'Near Market Yard, Hyderabad'
        },
        {
            name: 'Modern Agri Solutions', owner: 'Suresh Kumar', distance: '2.5 km',
            rating: 4.7, tags: ['Fertilizers', 'Drip Irrigation', 'Soil Testing'],
            image: 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&q=80&w=400',
            verified: true, status: 'Open Now', phone: '9848054321', location: 'Main Road, Guntur'
        },
        {
            name: 'Green Earth Agro Store', owner: 'Lakshmi Devi', distance: '3.8 km',
            rating: 4.6, tags: ['Organic Products', 'Bio-Pesticides', 'Compost'],
            image: 'https://images.unsplash.com/photo-1464226184884-fa280b87c399?auto=format&fit=crop&q=80&w=400',
            verified: true, status: 'Open Now', phone: '9848099876', location: 'Bypass Road, Warangal'
        },
        {
            name: 'Kisan Agri Mart', owner: 'Venkata Rao', distance: '5.1 km',
            rating: 4.5, tags: ['Farm Equipment', 'Seeds', 'Crop Insurance Help'],
            image: 'https://images.unsplash.com/photo-1416879595882-3373a0480b5b?auto=format&fit=crop&q=80&w=400',
            verified: false, status: 'Closes at 7 PM', phone: '9848077654', location: 'Old Town, Karimnagar'
        },
        {
            name: 'Sai Agro Services', owner: 'Nagarjuna Reddy', distance: '6.4 km',
            rating: 4.3, tags: ['Pump Sets', 'Irrigation Pipes', 'Herbicides'],
            image: 'https://images.unsplash.com/photo-1574943320219-553eb213f72d?auto=format&fit=crop&q=80&w=400',
            verified: false, status: 'Open Now', phone: '9848033210', location: 'Ranga Reddy District'
        },
        {
            name: 'Bharat Seeds House', owner: 'Ramu Bhai', distance: '7.9 km',
            rating: 4.8, tags: ['Hybrid Seeds', 'Vegetable Seeds', 'Govt. Subsidized'],
            image: 'https://images.unsplash.com/photo-1520052205864-92d242b3a76b?auto=format&fit=crop&q=80&w=400',
            verified: true, status: 'Open Now', phone: '9848055678', location: 'Agricultural Complex, Nizamabad'
        }
    ];
    res.json([...communityShops, ...defaults]);
});

app.get('/api/products', (req, res) => {
    res.json([
        { name: 'Micro-Nutrient Urea 46%', price: '₹266', unit: '45kg Bag', img: '🌿', stock: 'In Stock', color: 'from-emerald-500 to-green-600' },
        { name: 'Hybrid Paddy BPT-5204', price: '₹850', unit: '10kg Packet', img: '🌾', stock: 'High Demand', color: 'from-amber-500 to-orange-600' },
        { name: 'Neem Oil (Bio Pesticide)', price: '₹320', unit: '1 Litre', img: '🌱', stock: 'In Stock', color: 'from-lime-500 to-green-700' },
        { name: 'DAP Fertilizer', price: '₹1350', unit: '50kg Bag', img: '💊', stock: 'In Stock', color: 'from-blue-500 to-indigo-600' },
        { name: 'NPK 19:19:19', price: '₹1200', unit: '25kg Bag', img: '🧪', stock: 'Limited', color: 'from-purple-500 to-violet-600' },
        { name: 'Hybrid Tomato F1 Seeds', price: '₹550', unit: '10g Packet', img: '🍅', stock: 'In Stock', color: 'from-red-500 to-rose-600' },
        { name: 'Drip Irrigation Kit', price: '₹4200', unit: '1 Acre Set', img: '💧', stock: 'In Stock', color: 'from-cyan-500 to-sky-600' },
        { name: 'Trichoderma Powder', price: '₹180', unit: '1kg Packet', img: '🔬', stock: 'In Stock', color: 'from-teal-500 to-emerald-600' }
    ]);
});

app.post('/api/auth/reset-password-phone', async (req, res) => {

    const { token, phone, newPassword } = req.body;
    if (!firebaseInitialized) {
        return res.status(500).json({ error: "Firebase Admin is not initialized on the server." });
    }
    if (!token || !phone || !newPassword) {
        return res.status(400).json({ error: "Missing token, phone number, or new password." });
    }

    try {
        // 1. Verify the ID token sent from the client
        const decodedToken = await admin.auth().verifyIdToken(token);
        
        // 2. Extract the phone number from the token
        const tokenPhone = decodedToken.phone_number || '';
        
        // Normalize phone numbers to last 10 digits and verify exact match
        const cleanTokenPhone = tokenPhone.replace(/\D/g, '').slice(-10);
        const cleanRequestedPhone = String(phone).replace(/\D/g, '').slice(-10);

        if (cleanRequestedPhone.length !== 10 || cleanTokenPhone.length !== 10 || cleanTokenPhone !== cleanRequestedPhone) {
            return res.status(400).json({ error: "Verification token does not match the provided phone number." });
        }

        if (typeof newPassword !== 'string' || newPassword.length < 6) {
            return res.status(400).json({ error: "Password must be at least 6 characters long." });
        }

        // 3. Find the user with the shadow email (phone@farmer.com)
        const shadowEmail = `${cleanRequestedPhone}@farmer.com`;
        let shadowUserRecord;
        try {
            shadowUserRecord = await admin.auth().getUserByEmail(shadowEmail);
        } catch (err) {
            if (err.code === 'auth/user-not-found') {
                return res.status(404).json({ error: "No account found with this phone number." });
            }
            throw err;
        }

        // 4. Update the shadow user's password
        await admin.auth().updateUser(shadowUserRecord.uid, { password: newPassword });

        // 5. Clean up the temporary phone user created during OTP verification
        if (decodedToken.uid !== shadowUserRecord.uid) {
            try {
                await admin.auth().deleteUser(decodedToken.uid);
            } catch (cleanupErr) {
                console.error("Warning: Temporary phone user cleanup failed:", cleanupErr.message);
            }
        }

        return res.json({ success: true, message: "Password updated successfully." });
    } catch (err) {
        console.error("Server reset password error:", err);
        return res.status(500).json({ error: err.message || "An error occurred during password reset." });
    }
});

// Helper to send SMS via Fast2SMS, Twilio, or console log fallback
const sendResetLinkSMS = async (phone, link) => {
    const formattedPhone = phone.startsWith('91') && phone.length === 12 ? `+${phone}` : phone.startsWith('+') ? phone : `+91${phone}`;
    const cleanDigits = formattedPhone.replace(/\D/g, ''); // 919876543210
    const raw10Digits = cleanDigits.slice(-10); // 9876543210
    const message = `Smart Crop Doctor: Reset your password using this link: ${link}`;

    let lastError = null;

    // Option 1: Fast2SMS
    const hasFast2SMS = process.env.FAST2SMS_API_KEY && !process.env.FAST2SMS_API_KEY.includes('YOUR_');
    if (hasFast2SMS) {
        try {
            const response = await axios.get('https://www.fast2sms.com/dev/bulkV2', {
                params: {
                    authorization: process.env.FAST2SMS_API_KEY,
                    message: `Reset your password: ${link}`,
                    language: 'english',
                    route: 'q',
                    numbers: raw10Digits
                },
                timeout: 8000
            });
            console.log(`Fast2SMS Response:`, response.data);
            if (response.data && response.data.return === true) {
                return { sent: true, provider: 'fast2sms', error: null };
            }
            const msg = Array.isArray(response.data?.message) ? response.data.message.join(', ') : (response.data?.message || 'Fast2SMS rejected the SMS request.');
            lastError = `Fast2SMS: ${msg}`;
        } catch (err) {
            const apiMsg = err.response?.data?.message || err.message;
            console.error("Fast2SMS sending failed:", apiMsg);
            lastError = `Fast2SMS: ${Array.isArray(apiMsg) ? apiMsg.join(', ') : apiMsg}`;
        }
    }

    // Option 2: Twilio
    const hasTwilio = process.env.TWILIO_ACCOUNT_SID && !process.env.TWILIO_ACCOUNT_SID.includes('YOUR_') &&
                      process.env.TWILIO_AUTH_TOKEN && !process.env.TWILIO_AUTH_TOKEN.includes('YOUR_') &&
                      process.env.TWILIO_PHONE_NUMBER && !process.env.TWILIO_PHONE_NUMBER.includes('YOUR_');
    if (hasTwilio) {
        try {
            const authStr = Buffer.from(`${process.env.TWILIO_ACCOUNT_SID}:${process.env.TWILIO_AUTH_TOKEN}`).toString('base64');
            const response = await axios.post(`https://api.twilio.com/2010-04-01/Accounts/${process.env.TWILIO_ACCOUNT_SID}/Messages.json`,
                new URLSearchParams({
                    To: formattedPhone,
                    From: process.env.TWILIO_PHONE_NUMBER,
                    Body: message
                }),
                {
                    headers: {
                        'Authorization': `Basic ${authStr}`,
                        'Content-Type': 'application/x-www-form-urlencoded'
                    },
                    timeout: 8000
                }
            );
            console.log(`Twilio Response Status:`, response.status);
            if (response.status >= 200 && response.status < 300) {
                return { sent: true, provider: 'twilio', error: null };
            }
            lastError = `Twilio: HTTP ${response.status}`;
        } catch (err) {
            const twMsg = err.response?.data?.message || err.message;
            console.error("Twilio sending failed:", twMsg);
            lastError = `Twilio: ${twMsg}`;
        }
    }

    console.log(`[SMS NOT DELIVERED] Recipient: ${formattedPhone} | Reason: ${lastError || 'No SMS gateway configured'}`);
    return { sent: false, provider: null, error: lastError || 'No SMS gateway configured.' };
};

// Endpoint to generate and send password reset link via SMS
app.post('/api/auth/forgot-password-phone', async (req, res) => {
    const { phone } = req.body;
    if (!firebaseInitialized) {
        return res.status(500).json({ error: "Firebase Admin is not initialized on the server." });
    }
    if (!phone) {
        return res.status(400).json({ error: "Phone number is required." });
    }

    try {
        const cleanPhone = String(phone).replace(/\D/g, '').slice(-10);
        if (cleanPhone.length !== 10) {
            return res.status(400).json({ error: "Please enter a valid 10-digit phone number." });
        }

        const shadowEmail = `${cleanPhone}@farmer.com`;

        // 1. Verify user exists and is not disabled / recycled
        let phoneUserRecord = null;
        try {
            phoneUserRecord = await admin.auth().getUserByEmail(shadowEmail);
        } catch (err) {
            if (err.code === 'auth/user-not-found') {
                return res.status(404).json({ error: "No account found with this phone number." });
            }
            throw err;
        }
        if (phoneUserRecord.disabled) {
            return res.status(403).json({
                disabled: true,
                error: "Your account has been disabled by the administrator. Password reset is unavailable until your account is restored."
            });
        }

        // 2. Generate password reset link
        const resetLink = await admin.auth().generatePasswordResetLink(shadowEmail);

        // 3. Send SMS containing the link and check ACTUAL delivery result
        const smsResult = await sendResetLinkSMS(cleanPhone, resetLink);

        if (smsResult.sent) {
            return res.json({
                success: true,
                provider: smsResult.provider,
                message: "Reset link sent via SMS."
            });
        }

        // SMS failed or not configured — NEVER pretend it succeeded!
        if (process.env.NODE_ENV !== 'production') {
            return res.json({
                success: false,
                smsFailed: true,
                error: smsResult.error,
                message: "SMS delivery failed in local mode. Use the direct reset link below to continue testing.",
                devLink: resetLink
            });
        }

        return res.status(502).json({
            error: "Could not deliver the SMS reset link right now. Please try again later or ask the admin to reset your password."
        });
    } catch (err) {
        console.error("Forgot password phone error:", err);
        return res.status(500).json({ error: err.message || "An error occurred while sending reset SMS." });
    }
});

// Endpoint to send personalized HTML password reset email ("Hello <Name>,")
// Tier 1: Brevo HTTPS API (port 443 — works on Render free tier!)
// Tier 2: SMTP_EMAIL + SMTP_PASSWORD (Gmail App Password / custom SMTP — works locally)
// Tier 3: Returns { sent: false, fallbackToFirebase: true } so client falls back seamlessly.
app.post('/api/auth/forgot-password-email', async (req, res) => {
    const rawEmail = (req.body?.email || '').toString().trim().toLowerCase();
    if (!rawEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
        return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (!firebaseInitialized) {
        return res.json({ sent: false, fallbackToFirebase: true, reason: 'Firebase Admin not initialized.' });
    }

    const brevoKey = (process.env.BREVO_API_KEY || '').trim();
    const smtpUser = process.env.SMTP_USER || process.env.SMTP_EMAIL || '';
    const smtpPass = process.env.SMTP_PASS || process.env.SMTP_PASSWORD || '';
    if (!brevoKey && (!smtpUser || !smtpPass)) {
        return res.json({ sent: false, fallbackToFirebase: true, reason: 'No email provider configured.' });
    }

    try {
        // Lookup user to verify registration and personalize greeting
        let userRecord = null;
        try {
            userRecord = await admin.auth().getUserByEmail(rawEmail);
        } catch (err) {
            if (err.code === 'auth/user-not-found') {
                return res.status(404).json({
                    sent: false,
                    notRegistered: true,
                    error: 'No account found with this email address. Please check the email or register a new account.'
                });
            }
            throw err;
        }

        // 1b. Block password reset for disabled / recycled accounts
        if (userRecord.disabled) {
            return res.status(403).json({
                sent: false,
                disabled: true,
                error: 'Your account has been disabled by the administrator. Password reset is unavailable until your account is restored.'
            });
        }

        const displayName = (userRecord.displayName || '').trim() || rawEmail.split('@')[0];
        const safeName = displayName.replace(/[&<>"']/g, (ch) => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        }[ch]));
        const resetLink = await admin.auth().generatePasswordResetLink(rawEmail);
        const senderEmail = process.env.BREVO_SENDER_EMAIL || smtpUser || 'nikilreddy317@gmail.com';
        const subject = 'Reset your password for Smart Crop Doctor';
        const textContent = `Hello ${displayName},\n\nClick this link to reset your Smart Crop Doctor password for ${rawEmail}:\n${resetLink}\n\nIf you didn't request this, you can safely ignore this email.\n\n- Smart Crop Doctor Team`;

        const html = `
<!doctype html>
<html>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">
          <tr>
            <td style="background:#059669;padding:24px 28px;color:#ffffff;">
              <h1 style="margin:0;font-size:20px;font-weight:800;letter-spacing:-0.3px;">Smart Crop Doctor</h1>
              <p style="margin:4px 0 0;font-size:12px;opacity:0.9;">Password Reset Request</p>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              <p style="margin:0 0 14px;font-size:15px;font-weight:700;color:#0f172a;">Hello ${safeName},</p>
              <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#334155;">
                We received a request to reset the password for your <strong>Smart Crop Doctor</strong> account (<strong>${rawEmail}</strong>). Click the button below to choose a new password:
              </p>
              <p style="margin:0 0 24px;text-align:center;">
                <a href="${resetLink}" style="display:inline-block;background:#059669;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;padding:12px 28px;border-radius:10px;">Reset Password</a>
              </p>
              <p style="margin:0 0 8px;font-size:12px;color:#64748b;">Or copy and paste this link into your browser:</p>
              <p style="margin:0 0 20px;font-size:11px;word-break:break-all;color:#059669;">${resetLink}</p>
              <p style="margin:0;font-size:12px;line-height:1.5;color:#64748b;">
                If you didn&rsquo;t request this password reset, you can safely ignore this email &mdash; your password will not change.
              </p>
            </td>
          </tr>
          <tr>
            <td style="background:#f8fafc;padding:16px 28px;border-top:1px solid #e2e8f0;font-size:11px;color:#64748b;text-align:center;">
              &copy; ${new Date().getFullYear()} Smart Crop Doctor &middot; <a href="https://smart-doctor-crop.web.app" style="color:#059669;text-decoration:none;">smart-doctor-crop.web.app</a>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

        // Tier 1: Brevo HTTPS API (works everywhere including Render free tier)
        if (brevoKey) {
            try {
                await axios.post(
                    'https://api.brevo.com/v3/smtp/email',
                    {
                        sender: { name: 'Smart Crop Doctor', email: senderEmail },
                        to: [{ email: rawEmail, name: displayName }],
                        subject,
                        htmlContent: html,
                        textContent
                    },
                    {
                        headers: {
                            'api-key': brevoKey,
                            'Content-Type': 'application/json',
                            'Accept': 'application/json'
                        },
                        timeout: 5500
                    }
                );
                return res.json({ sent: true, custom: true, provider: 'brevo', message: 'Personalized reset email sent.' });
            } catch (brevoErr) {
                console.warn('Brevo HTTPS email failed:', brevoErr.response?.data || brevoErr.message);
                if (!smtpUser || !smtpPass) {
                    return res.json({
                        sent: false,
                        fallbackToFirebase: true,
                        reason: brevoErr.response?.data?.message || brevoErr.message
                    });
                }
            }
        }

        // Tier 2: Gmail / Custom SMTP fallback
        const nodemailer = require('nodemailer');
        const transporter = process.env.SMTP_HOST
            ? nodemailer.createTransport({
                host: process.env.SMTP_HOST,
                port: Number(process.env.SMTP_PORT || 587),
                secure: Number(process.env.SMTP_PORT) === 465,
                auth: { user: smtpUser, pass: smtpPass },
                connectionTimeout: 5000,
                greetingTimeout: 5000,
                socketTimeout: 8000
            })
            : nodemailer.createTransport({
                service: 'gmail',
                auth: { user: smtpUser, pass: smtpPass },
                connectionTimeout: 5000,
                greetingTimeout: 5000,
                socketTimeout: 8000
            });

        await transporter.sendMail({
            from: `"Smart Crop Doctor" <${smtpUser}>`,
            to: rawEmail,
            subject,
            text: textContent,
            html
        });

        return res.json({ sent: true, custom: true, provider: 'smtp', message: 'Personalized reset email sent.' });
    } catch (err) {
        console.error('Custom reset email failed, falling back to Firebase:', err.message);
        return res.json({ sent: false, fallbackToFirebase: true, reason: err.message });
    }
});

// JSON error handler (e.g., multer file filter / size errors)
app.use((err, req, res, next) => {
    if (err instanceof multer.MulterError) {
        return res.status(400).json({ error: err.message });
    }
    if (err) {
        return res.status(400).json({ error: err.message || 'Internal Server Error' });
    }
    next();
});

app.listen(port, () => console.log(`Server v1.4.1 running on ${port}`));

