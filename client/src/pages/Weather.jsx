import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import {
    CloudSun, Sun, Moon, CloudMoon, Cloud, CloudRain, CloudDrizzle, CloudLightning, CloudFog,
    Droplets, Wind, Thermometer, MapPin, Search, Loader2, Navigation,
    CheckCircle2, AlertTriangle, X, Info, RefreshCw, Sunrise, Sunset,
    Eye, Gauge, Share2, Bookmark, ShieldAlert, ScanLine, Radio, Database,
    Clock, Sparkles
} from 'lucide-react';
import {
    Chart as ChartJS,
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    BarElement,
    Tooltip,
    Legend,
    Filler,
} from 'chart.js';
import { Chart } from 'react-chartjs-2';
import { useLanguage } from '../services/LanguageContext';
import { useAuth } from '../services/AuthContext';
import { getWeather, getWeatherForecast, cleanLocationName } from '../services/api';

ChartJS.register(
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    BarElement,
    Tooltip,
    Legend,
    Filler
);

const isNightTime = (isoTime, sunriseIso, sunsetIso) => {
    const tDate = isoTime ? new Date(isoTime) : new Date();
    if (Number.isNaN(tDate.getTime())) return false;
    const hr = tDate.getHours() + tDate.getMinutes() / 60;
    let riseHr = 6;
    let setHr = 18.25;
    if (sunriseIso) {
        const sr = new Date(sunriseIso);
        if (!Number.isNaN(sr.getTime())) riseHr = sr.getHours() + sr.getMinutes() / 60;
    }
    if (sunsetIso) {
        const ss = new Date(sunsetIso);
        if (!Number.isNaN(ss.getTime())) setHr = ss.getHours() + ss.getMinutes() / 60;
    }
    return hr < riseHr || hr >= setHr;
};

const WeatherIcon = ({ type, size = 20, className = '', isNight = false }) => {
    switch (type) {
        case 'sun':
            return isNight
                ? <Moon size={size} className={className || 'text-indigo-200'} />
                : <Sun size={size} className={className || 'text-amber-500'} />;
        case 'partly':
            return isNight
                ? <CloudMoon size={size} className={className || 'text-indigo-200'} />
                : <CloudSun size={size} className={className || 'text-amber-500'} />;
        case 'drizzle':
            return <CloudDrizzle size={size} className={className || 'text-sky-500'} />;
        case 'rain':
            return <CloudRain size={size} className={className || 'text-blue-500'} />;
        case 'storm':
            return <CloudLightning size={size} className={className || 'text-indigo-600'} />;
        case 'fog':
            return <CloudFog size={size} className={className || 'text-slate-400'} />;
        default:
            return <Cloud size={size} className={className || 'text-slate-400'} />;
    }
};

const formatHourLabel = (isoTime) => {
    if (!isoTime) return '';
    const d = new Date(isoTime);
    if (Number.isNaN(d.getTime())) return isoTime.slice(11, 16);
    return d.toLocaleTimeString('en-IN', { hour: 'numeric', hour12: true });
};

const formatDayLabel = (dateStr, idx) => {
    if (idx === 0) return 'Today';
    if (idx === 1) return 'Tomorrow';
    const d = new Date(`${dateStr}T00:00:00`);
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric' });
};

const formatClockTime = (isoTime) => {
    if (!isoTime) return '--:--';
    const d = new Date(isoTime);
    if (Number.isNaN(d.getTime())) return isoTime.slice(11, 16);
    return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
};

const getSprayStyle = (rating) => {
    if (rating === 'Avoid') {
        return {
            text: 'text-red-700',
            bg: 'bg-red-50 border-red-200',
            dot: 'bg-red-500',
            darkBg: 'bg-red-500/15 border-red-400/30 text-red-200',
        };
    }
    if (rating === 'Caution') {
        return {
            text: 'text-amber-700',
            bg: 'bg-amber-50 border-amber-200',
            dot: 'bg-amber-500',
            darkBg: 'bg-amber-500/15 border-amber-400/30 text-amber-200',
        };
    }
    return {
        text: 'text-emerald-700',
        bg: 'bg-emerald-50 border-emerald-200',
        dot: 'bg-emerald-500',
        darkBg: 'bg-emerald-500/15 border-emerald-400/30 text-emerald-200',
    };
};

const Weather = () => {
    const { t, lang } = useLanguage();
    const { user } = useAuth();
    const navigate = useNavigate();

    const uid = user?.uid || 'guest';
    const savedLocsKey = `weather_saved_locs_${uid}`;

    const [weather, setWeather] = useState(null);
    const [forecast, setForecast] = useState(null);
    const [dataSource, setDataSource] = useState('cache'); // live | cache | offline
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [location, setLocation] = useState({ city: t('loading'), region: '', lat: 16.3067, lon: 80.4365 });
    const [searchCity, setSearchCity] = useState('');
    const [status, setStatus] = useState({ show: false, message: '', type: 'error' });
    const [lastChecked, setLastChecked] = useState(null);

    const [savedLocations, setSavedLocations] = useState(() => {
        try {
            const raw = localStorage.getItem(savedLocsKey);
            return raw ? JSON.parse(raw) : [];
        } catch {
            return [];
        }
    });

    useEffect(() => {
        try {
            const raw = localStorage.getItem(savedLocsKey);
            setSavedLocations(raw ? JSON.parse(raw) : []);
        } catch {
            setSavedLocations([]);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [uid]);

    const persistSavedLocations = (next) => {
        setSavedLocations(next);
        try {
            localStorage.setItem(savedLocsKey, JSON.stringify(next));
        } catch {
            // ignore quota errors
        }
    };

    const showStatus = useCallback((message, type = 'error') => {
        setStatus({ show: true, message, type });
        setTimeout(() => setStatus({ show: false, message: '', type: 'error' }), 6000);
    }, []);

    const fetchAllWeather = useCallback(async (lat, lon, locationOverride = null, force = false) => {
        try {
            if (!force) setLoading(true);
            setRefreshing(true);

            const [currentRes, forecastRes] = await Promise.allSettled([
                getWeather(lat, lon, Date.now()),
                getWeatherForecast(lat, lon, force),
            ]);

            const currentData = currentRes.status === 'fulfilled' ? currentRes.value : null;
            const forecastData = forecastRes.status === 'fulfilled' ? forecastRes.value : null;

            if (currentData) setWeather(currentData);
            if (forecastData) {
                setForecast(forecastData);
                setDataSource(forecastData.source || 'live');
            } else if (currentData) {
                setDataSource('cache');
            } else {
                setDataSource('offline');
            }

            const resolvedLat = lat ?? currentData?.coord?.lat ?? forecastData?.coord?.lat ?? 16.3067;
            const resolvedLon = lon ?? currentData?.coord?.lon ?? forecastData?.coord?.lon ?? 80.4365;

            let loc;
            if (locationOverride) {
                loc = { ...locationOverride, isManual: !!locationOverride.isManual, lat: resolvedLat, lon: resolvedLon };
            } else {
                const rawName = currentData?.name;
                let cityName = rawName && rawName !== 'Your Location' && rawName !== 'Unknown'
                    ? cleanLocationName(rawName)
                    : '';

                // Direct browser Nominatim reverse-geocode fallback (English) when backend returns 503/empty name
                if (!cityName && Number.isFinite(Number(resolvedLat)) && Number.isFinite(Number(resolvedLon))) {
                    try {
                        const geoRes = await fetch(
                            `https://nominatim.openstreetmap.org/reverse?format=json&accept-language=en&lat=${resolvedLat}&lon=${resolvedLon}&zoom=14`
                        );
                        if (geoRes.ok) {
                            const geo = await geoRes.json();
                            const a = geo?.address || {};
                            const parts = [
                                a.village || a.hamlet || a.town || a.city || a.suburb || a.neighbourhood,
                                a.county || a.state_district || a.district,
                                a.state,
                            ].filter(Boolean);
                            const unique = [];
                            parts.forEach(p => {
                                if (!unique.some(u => u.toLowerCase() === p.toLowerCase())) unique.push(p);
                            });
                            cityName = unique.slice(0, 3).join(', ') || cleanLocationName(geo?.display_name || '');
                        }
                    } catch {
                        // ignore reverse-geocode failure
                    }
                }

                cityName = cityName || 'Your Location';
                loc = {
                    city: cityName,
                    region: (currentData?.sys?.country === 'IN' && cityName !== 'Your Location' && cityName.split(',').length < 3) ? 'India' : '',
                    isManual: false,
                    lat: resolvedLat,
                    lon: resolvedLon,
                };
            }

            setLocation(loc);
            setLastChecked(new Date().toISOString());

            try {
                localStorage.setItem('cached_location', JSON.stringify(loc));
                if (currentData) localStorage.setItem('cached_weather', JSON.stringify(currentData));
                if (forecastData) localStorage.setItem('cached_forecast', JSON.stringify(forecastData));
                localStorage.setItem('weather_cache_time', Date.now().toString());
            } catch {
                // ignore quota errors
            }

            if (!currentData && !forecastData) {
                showStatus(t('weatherError') || 'Unable to reach weather services right now.', 'error');
            }
        } catch (err) {
            console.error('Weather fetch error:', err);
            setDataSource('offline');
            showStatus(t('weatherError') || 'Weather fetch failed.', 'error');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [t, showStatus]);

    useEffect(() => {
        // Hydrate from cache first for instant display
        let cachedLoc = null;
        try {
            const cachedW = localStorage.getItem('cached_weather');
            const cachedF = localStorage.getItem('cached_forecast');
            const cachedL = localStorage.getItem('cached_location');
            const cacheTime = localStorage.getItem('weather_cache_time');

            if (cachedL) {
                cachedLoc = JSON.parse(cachedL);
                if (cachedLoc.city) cachedLoc.city = cleanLocationName(cachedLoc.city);
                setLocation(cachedLoc);
            }
            if (cachedW) setWeather(JSON.parse(cachedW));
            if (cachedF) {
                const parsedF = JSON.parse(cachedF);
                setForecast(parsedF);
                setDataSource('cache');
            }
            if (cacheTime) setLastChecked(new Date(parseInt(cacheTime, 10)).toISOString());
            if (cachedW || cachedF) setLoading(false);
        } catch (e) {
            console.error('Cache load failed', e);
        }

        // Fetch fresh real forecast on visit (prefer exact high-accuracy GPS first, graceful fallback)
        const timer = setTimeout(() => {
            if (cachedLoc?.isManual && Number.isFinite(cachedLoc.lat) && Number.isFinite(cachedLoc.lon)) {
                fetchAllWeather(cachedLoc.lat, cachedLoc.lon, cachedLoc, false);
            } else if (navigator.geolocation) {
                const onSuccess = (pos) => fetchAllWeather(pos.coords.latitude, pos.coords.longitude, null, false);
                navigator.geolocation.getCurrentPosition(
                    onSuccess,
                    (err) => {
                        if (err?.code === 1) {
                            showStatus('Location permission denied. Allow location access or search your city above.', 'error');
                            fetchAllWeather(cachedLoc?.lat, cachedLoc?.lon, null, false);
                            return;
                        }
                        // Fallback once to standard accuracy if high-accuracy GPS times out indoors
                        navigator.geolocation.getCurrentPosition(
                            onSuccess,
                            () => fetchAllWeather(cachedLoc?.lat, cachedLoc?.lon, null, false),
                            { timeout: 10000, enableHighAccuracy: false, maximumAge: 30000 }
                        );
                    },
                    { timeout: 12000, enableHighAccuracy: true, maximumAge: 0 }
                );
            } else {
                fetchAllWeather(cachedLoc?.lat, cachedLoc?.lon, null, false);
            }
        }, 0);

        return () => clearTimeout(timer);
    }, [fetchAllWeather, showStatus]);

    const currentMetrics = useMemo(() => {
        const fc = forecast?.current;
        const firstHour = forecast?.hourly?.[0];
        const today = forecast?.daily?.[0];
        return {
            temp: fc?.temp ?? (weather?.main?.temp != null ? Math.round(weather.main.temp) : null),
            feelsLike: fc?.feelsLike ?? (weather?.main?.feels_like != null ? Math.round(weather.main.feels_like) : null),
            humidity: fc?.humidity ?? weather?.main?.humidity ?? null,
            windKmh: fc?.windKmh ?? (weather?.wind?.speed != null ? Math.round(weather.wind.speed * 3.6) : null),
            cloudCover: fc?.cloudCover ?? weather?.clouds?.all ?? null,
            pressure: fc?.pressure ?? weather?.main?.pressure ?? null,
            condition: fc?.condition || weather?.weather?.[0]?.main || 'Loading...',
            icon: fc?.icon || 'partly',
            uvMax: today?.uvMax ?? firstHour?.uv ?? null,
            rainProbNow: firstHour?.rainProb ?? 0,
            rainProb: today?.rainProb ?? firstHour?.rainProb ?? 0,
            dewPoint: firstHour?.dewPoint ?? null,
            sunrise: today?.sunrise || null,
            sunset: today?.sunset || null,
            isNight: isNightTime(null, today?.sunrise, today?.sunset),
        };
    }, [forecast, weather]);

    // Compute exact best spraying hour today from real hourly forecast
    const bestSprayWindow = useMemo(() => {
        const hours = forecast?.hourly || [];
        if (hours.length === 0) return null;
        // Prefer daytime farming hours (6 AM - 6 PM) with lowest wind + lowest rain chance
        const scored = hours
            .map(h => {
                const hourNum = new Date(h.time).getHours();
                const isDaytime = hourNum >= 6 && hourNum <= 18;
                const score = (h.rainProb * 2) + (h.windKmh * 3) + (h.temp > 34 ? (h.temp - 34) * 5 : 0) + (isDaytime ? 0 : 40);
                return { ...h, score, isDaytime };
            })
            .sort((a, b) => a.score - b.score);

        const best = scored[0];
        if (!best) return null;
        if (best.rainProb >= 60 || best.windKmh > 20) {
            return { ok: false, text: 'No ideal spraying window in the next 24h (high wind/rain risk).' };
        }
        return {
            ok: true,
            time: formatHourLabel(best.time),
            windKmh: best.windKmh,
            rainProb: best.rainProb,
            temp: best.temp,
        };
    }, [forecast]);

    // Smart crop alerts computed strictly from real weather thresholds
    const cropAlerts = useMemo(() => {
        const alerts = [];
        const temp = currentMetrics.temp ?? 0;
        const hum = currentMetrics.humidity ?? 0;
        const wind = currentMetrics.windKmh ?? 0;
        const todayRainProb = currentMetrics.rainProb ?? 0;
        const todayRainMm = forecast?.daily?.[0]?.rainMm ?? 0;

        if (hum >= 80 && temp >= 18 && temp <= 32) {
            alerts.push({
                id: 'fungal',
                severity: 'high',
                title: 'High Fungal Disease Risk',
                message: `Humidity is ${hum}% at ${temp}°C — ideal for blight, powdery mildew, and leaf spot. Inspect lower leaves early.`,
                actionLabel: 'Scan Leaf Now',
                actionRoute: '/detect',
            });
        }
        if (todayRainProb >= 65 || todayRainMm >= 10) {
            alerts.push({
                id: 'rain',
                severity: 'high',
                title: 'Rain & Waterlogging Watch',
                message: `${todayRainProb}% rain chance (${todayRainMm} mm expected). Delay fertilizer/pesticide spraying and keep drainage channels clear.`,
            });
        }
        if (temp >= 36) {
            alerts.push({
                id: 'heat',
                severity: 'medium',
                title: 'Heat Stress & Irrigation Alert',
                message: `High temperature (${temp}°C). Irrigate early morning or late evening to reduce evaporation and protect seedlings.`,
            });
        }
        if (wind >= 20) {
            alerts.push({
                id: 'wind',
                severity: 'medium',
                title: 'Strong Wind Warning',
                message: `Wind speed is ${wind} km/h. Avoid foliar sprays to prevent chemical drift and check tall crops for lodging.`,
            });
        }
        if (alerts.length === 0 && currentMetrics.temp != null) {
            alerts.push({
                id: 'good',
                severity: 'low',
                title: 'Good Field Conditions',
                message: 'No severe weather risks detected today. Suitable for routine scouting, irrigation, and crop care.',
            });
        }
        return alerts;
    }, [currentMetrics, forecast]);

    // 24-Hour Combined Temperature (Line) & Rain Probability (Bar) Chart
    const hourlyChartData = useMemo(() => {
        const hours = (forecast?.hourly || []).slice(0, 12);
        if (hours.length === 0) return null;
        return {
            labels: hours.map(h => formatHourLabel(h.time)),
            datasets: [
                {
                    type: 'bar',
                    label: 'Rain Chance (%)',
                    data: hours.map(h => h.rainProb),
                    backgroundColor: 'rgba(14, 165, 233, 0.35)',
                    borderColor: '#0284c7',
                    borderWidth: 1,
                    borderRadius: 6,
                    yAxisID: 'yRain',
                    maxBarThickness: 28,
                },
                {
                    type: 'line',
                    label: 'Temp (°C)',
                    data: hours.map(h => h.temp),
                    borderColor: '#059669',
                    backgroundColor: 'rgba(16, 185, 129, 0.12)',
                    borderWidth: 3,
                    pointRadius: 3.5,
                    pointBackgroundColor: '#059669',
                    tension: 0.35,
                    fill: true,
                    yAxisID: 'yTemp',
                },
            ],
        };
    }, [forecast]);

    const hourlyChartOptions = useMemo(() => ({
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
            legend: {
                display: true,
                position: 'top',
                align: 'end',
                labels: { boxWidth: 12, font: { size: 11, weight: 'bold' }, color: '#475569' },
            },
            tooltip: {
                callbacks: {
                    label: (ctx) => ctx.dataset.yAxisID === 'yTemp'
                        ? `Temp: ${ctx.raw}°C`
                        : `Rain Chance: ${ctx.raw}%`,
                },
            },
        },
        scales: {
            x: {
                grid: { display: false },
                ticks: { color: '#64748b', font: { size: 10, weight: 'bold' } },
            },
            yTemp: {
                type: 'linear',
                position: 'left',
                grid: { color: '#f1f5f9' },
                ticks: { color: '#059669', font: { size: 10, weight: 'bold' }, callback: v => `${v}°` },
            },
            yRain: {
                type: 'linear',
                position: 'right',
                min: 0,
                max: 100,
                grid: { drawOnChartArea: false },
                ticks: { color: '#0284c7', font: { size: 10, weight: 'bold' }, callback: v => `${v}%` },
            },
        },
    }), []);

    const isLocationSaved = useMemo(() => {
        if (!location.city || location.city === t('loading')) return false;
        return savedLocations.some(s => s.city.toLowerCase() === location.city.toLowerCase());
    }, [savedLocations, location.city, t]);

    const toggleSaveLocation = () => {
        if (!location.city || location.city === t('loading') || location.city === 'Your Location') return;
        if (isLocationSaved) {
            persistSavedLocations(savedLocations.filter(s => s.city.toLowerCase() !== location.city.toLowerCase()));
        } else {
            const entry = {
                city: location.city,
                region: location.region || '',
                lat: location.lat,
                lon: location.lon,
            };
            persistSavedLocations([entry, ...savedLocations].slice(0, 5));
            showStatus(`Saved "${location.city}"`, 'info');
        }
    };

    const handleSearch = async (e) => {
        e.preventDefault();
        if (!searchCity.trim()) return;

        try {
            setLoading(true);
            const response = await fetch(
                `https://nominatim.openstreetmap.org/search?format=json&accept-language=en&addressdetails=1&limit=1&countrycodes=in&q=${encodeURIComponent(searchCity)}`
            );
            const data = await response.json();

            if (data && data.length > 0) {
                const result = data[0];
                const lat = parseFloat(result.lat);
                const lon = parseFloat(result.lon);
                const address = result.address || {};

                const rawCC = (address.country_code || '').toLowerCase();
                if (rawCC && rawCC !== 'in') {
                    showStatus(t('indiaOnly') || 'Only India locations are supported.', 'error');
                    setLoading(false);
                    return;
                }

                const parts = [
                    address.village || address.hamlet || address.town || address.city || address.suburb,
                    address.state_district || address.district || address.county,
                    address.state,
                ].filter(Boolean);

                const unique = [];
                parts.forEach(p => {
                    if (!unique.some(u => u.toLowerCase() === p.toLowerCase())) unique.push(p);
                });

                const finalCity = unique.slice(0, 3).join(', ') || cleanLocationName(result.display_name);
                const region = unique.length < 3 ? (address.state || 'India') : '';
                setSearchCity('');
                await fetchAllWeather(lat, lon, { city: finalCity, region, isManual: true }, true);
            } else {
                showStatus(t('locationNotFound') || 'Location not found in India.', 'error');
                setLoading(false);
            }
        } catch (err) {
            console.error('Geocoding failed:', err);
            showStatus('Location search failed. Please try again.', 'error');
            setLoading(false);
        }
    };

    const handleUseMyLocation = () => {
        if (!navigator.geolocation) {
            showStatus('GPS is not supported in this browser. Search your city instead.', 'error');
            fetchAllWeather(undefined, undefined, null, true);
            return;
        }
        setRefreshing(true);
        setLocation(prev => ({ ...prev, city: t('detecting') || 'Detecting...', isManual: false }));
        const onSuccess = (pos) => fetchAllWeather(pos.coords.latitude, pos.coords.longitude, null, true);
        navigator.geolocation.getCurrentPosition(
            onSuccess,
            (err) => {
                if (err?.code === 1) {
                    setRefreshing(false);
                    showStatus('Location permission blocked. Allow location in browser settings or search your city.', 'error');
                    return;
                }
                navigator.geolocation.getCurrentPosition(
                    onSuccess,
                    () => {
                        showStatus('Could not detect exact GPS location. Try again or search your city.', 'error');
                        fetchAllWeather(undefined, undefined, null, true);
                    },
                    { timeout: 10000, enableHighAccuracy: false, maximumAge: 30000 }
                );
            },
            { timeout: 15000, enableHighAccuracy: true, maximumAge: 0 }
        );
    };

    const handleShareWhatsApp = () => {
        const lines = [
            `Farm Weather Report - Smart Crop Doctor`,
            `Location: ${location.city}${location.region ? `, ${location.region}` : ''}`,
            `Temp: ${currentMetrics.temp ?? '--'}°C (${currentMetrics.condition})`,
            `Humidity: ${currentMetrics.humidity ?? '--'}% | Wind: ${currentMetrics.windKmh ?? '--'} km/h`,
            `Rain Now: ${currentMetrics.rainProbNow ?? 0}% | Today Peak: ${currentMetrics.rainProb ?? 0}%`,
        ];
        if (bestSprayWindow?.ok) {
            lines.push(`Best Spray Time: ${bestSprayWindow.time} (${bestSprayWindow.windKmh} km/h wind, ${bestSprayWindow.rainProb}% rain)`);
        }
        window.open(`https://wa.me/?text=${encodeURIComponent(lines.join('\n'))}`, '_blank', 'noopener,noreferrer');
    };

    const providerLabel = forecast?.provider === 'weatherapi' ? 'WeatherAPI' : 'Open-Meteo';
    const sourceBadge = dataSource === 'live'
        ? { label: `Live · ${providerLabel}`, cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', icon: Radio }
        : dataSource === 'cache'
            ? { label: `Cached · ${providerLabel}`, cls: 'bg-sky-50 text-sky-700 border-sky-200', icon: Database }
            : { label: 'Offline', cls: 'bg-amber-50 text-amber-700 border-amber-200', icon: AlertTriangle };
    const SourceIcon = sourceBadge.icon;

    const todaySpray = forecast?.daily?.[0];
    const todaySprayStyle = getSprayStyle(todaySpray?.sprayRating || 'Optimal');

    return (
        <div className="max-w-7xl mx-auto space-y-6 pb-24">
            {/* Header */}
            <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
                <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                        <div className="flex items-center gap-1.5 text-emerald-700 font-bold bg-emerald-50 px-3.5 py-1.5 rounded-full border border-emerald-200 text-xs">
                            <MapPin size={14} />
                            <span className="truncate max-w-[240px] sm:max-w-none">
                                {location.city}{location.region ? `, ${location.region}` : ''}
                            </span>
                            <button
                                type="button"
                                onClick={toggleSaveLocation}
                                aria-label={isLocationSaved ? 'Remove saved location' : 'Save location'}
                                className="ml-1 hover:scale-110 transition-transform cursor-pointer"
                            >
                                <Bookmark size={13} className={isLocationSaved ? 'fill-emerald-600 text-emerald-600' : 'text-emerald-500'} />
                            </button>
                        </div>
                        <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-black uppercase tracking-wider border ${sourceBadge.cls}`}>
                            <SourceIcon size={12} className={dataSource === 'live' ? 'animate-pulse' : ''} />
                            {sourceBadge.label}
                        </span>
                    </div>
                    <h1 className="text-4xl md:text-5xl font-black text-slate-900 tracking-tighter">
                        {t('localWeather')}
                    </h1>
                    <p className="text-slate-500 font-medium tracking-wide uppercase text-xs">
                        {t('farmWeatherSubtitle')}
                    </p>
                </div>

                <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-2 w-full lg:w-auto relative">
                    <AnimatePresence>
                        {status.show && (
                            <motion.div
                                initial={{ opacity: 0, y: 8 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: 8 }}
                                className={`sm:absolute sm:-top-11 sm:right-0 px-3.5 py-1.5 rounded-xl border flex items-center gap-2 text-xs font-bold shadow-sm z-20 ${
                                    status.type === 'error'
                                        ? 'bg-red-50 border-red-200 text-red-700'
                                        : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                }`}
                            >
                                {status.type === 'error' ? <AlertTriangle size={13} /> : <Info size={13} />}
                                <span>{status.message}</span>
                                <button type="button" onClick={() => setStatus(s => ({ ...s, show: false }))} className="cursor-pointer">
                                    <X size={12} />
                                </button>
                            </motion.div>
                        )}
                    </AnimatePresence>

                    <div className="relative flex-1 sm:w-80 lg:w-96">
                        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={17} />
                        <input
                            key={lang}
                            id="weather-search"
                            name="weatherSearch"
                            type="text"
                            translate="no"
                            placeholder={t('searchPlaceholder')}
                            value={searchCity}
                            onChange={(e) => setSearchCity(e.target.value)}
                            className="notranslate w-full bg-white border border-slate-200 rounded-2xl py-3 pl-10 pr-4 text-sm font-bold text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10"
                        />
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            type="submit"
                            className="px-4 py-3 bg-slate-900 hover:bg-slate-800 text-white rounded-2xl text-xs font-black uppercase tracking-wider cursor-pointer"
                        >
                            Search
                        </button>
                        <button
                            type="button"
                            onClick={handleUseMyLocation}
                            className="p-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl shadow-sm cursor-pointer"
                            title="Use my GPS location"
                            aria-label="Use my GPS location"
                        >
                            <Navigation size={18} />
                        </button>
                        <button
                            type="button"
                            onClick={() => fetchAllWeather(location.lat, location.lon, location, true)}
                            disabled={refreshing}
                            className="p-3 bg-white border border-slate-200 hover:border-emerald-400 text-slate-700 rounded-2xl cursor-pointer disabled:opacity-60"
                            title="Refresh forecast"
                            aria-label="Refresh forecast"
                        >
                            <RefreshCw size={18} className={refreshing ? 'animate-spin text-emerald-600' : ''} />
                        </button>
                        <button
                            type="button"
                            onClick={handleShareWhatsApp}
                            className="p-3 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-emerald-700 rounded-2xl cursor-pointer"
                            title="Share on WhatsApp"
                            aria-label="Share on WhatsApp"
                        >
                            <Share2 size={18} />
                        </button>
                    </div>
                </form>
            </header>

            {/* Saved Locations Chips */}
            {savedLocations.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 flex items-center gap-1 mr-1">
                        <Bookmark size={12} /> Saved Fields:
                    </span>
                    {savedLocations.map(saved => (
                        <div
                            key={saved.city}
                            className={`inline-flex items-center gap-1.5 pl-3 pr-1.5 py-1.5 rounded-full text-xs font-bold border transition-all ${
                                saved.city === location.city
                                    ? 'bg-emerald-600 text-white border-emerald-600'
                                    : 'bg-white text-slate-600 border-slate-200 hover:border-emerald-400'
                            }`}
                        >
                            <button
                                type="button"
                                onClick={() => fetchAllWeather(saved.lat, saved.lon, { ...saved, isManual: true }, false)}
                                className="cursor-pointer"
                            >
                                {saved.city}
                            </button>
                            <button
                                type="button"
                                onClick={() => persistSavedLocations(savedLocations.filter(s => s.city !== saved.city))}
                                className="p-0.5 rounded-full hover:bg-black/10 cursor-pointer"
                                aria-label={`Remove ${saved.city}`}
                            >
                                <X size={11} />
                            </button>
                        </div>
                    ))}
                </div>
            )}

            {loading ? (
                <div className="flex flex-col items-center justify-center py-28 gap-3">
                    <Loader2 className="w-10 h-10 text-emerald-600 animate-spin" />
                    <p className="text-xs font-black uppercase tracking-widest text-slate-400">Loading real forecast...</p>
                </div>
            ) : (
                <>
                    {/* Hero Card + 7-Day Real Forecast */}
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                        <div className="lg:col-span-2 bg-gradient-to-br from-emerald-600 via-emerald-700 to-teal-800 p-7 sm:p-9 rounded-[2.5rem] text-white shadow-xl relative overflow-hidden flex flex-col justify-between gap-6">
                            <div className="absolute -right-8 -top-8 opacity-10 pointer-events-none animate-float-slow">
                                <WeatherIcon type={currentMetrics.icon} size={220} className="text-white" isNight={currentMetrics.isNight} />
                            </div>
                            <div className="relative z-10 flex flex-col xl:flex-row xl:items-center justify-between gap-6">
                                <div className="space-y-3 min-w-0 flex-1">
                                    <p className="text-sm font-bold text-emerald-100 flex flex-wrap items-center gap-2">
                                        <span>{t('today')}, {new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span>
                                        {lastChecked && (
                                            <span className="text-[10px] bg-white/15 px-2.5 py-0.5 rounded-full font-black uppercase whitespace-nowrap">
                                                Updated <span translate="no" className="notranslate">{formatClockTime(lastChecked)}</span>
                                            </span>
                                        )}
                                    </p>
                                    <div className="flex flex-wrap items-end gap-x-4 gap-y-2 min-w-0">
                                        <h2 translate="no" className="notranslate text-6xl sm:text-7xl font-black tracking-tighter leading-none text-white shrink-0">
                                            {currentMetrics.temp ?? '--'}°C
                                        </h2>
                                        <div className="pb-1 min-w-0">
                                            <p className="text-lg sm:text-xl font-black text-white leading-snug">{currentMetrics.condition}</p>
                                            <p className="text-xs font-bold text-emerald-100">
                                                Feels like <span translate="no" className="notranslate">{currentMetrics.feelsLike ?? '--'}°C</span> · Rain now <span translate="no" className="notranslate">{currentMetrics.rainProbNow ?? 0}%</span>
                                                {(currentMetrics.rainProb ?? 0) > (currentMetrics.rainProbNow ?? 0) + 10 && (
                                                    <span> · Peak today <span translate="no" className="notranslate">{currentMetrics.rainProb}%</span></span>
                                                )}
                                            </p>
                                        </div>
                                    </div>
                                    {bestSprayWindow && (
                                        <div className="inline-flex items-center gap-2 bg-white/15 backdrop-blur-sm border border-white/20 px-4 py-2 rounded-2xl text-xs font-bold mt-2 max-w-full">
                                            <Clock size={14} className="text-emerald-200 shrink-0" />
                                            {bestSprayWindow.ok ? (
                                                <span className="leading-snug">
                                                    Best spray window: <strong translate="no" className="notranslate">{bestSprayWindow.time}</strong> (<span translate="no" className="notranslate">{bestSprayWindow.windKmh} km/h</span> wind · <span translate="no" className="notranslate">{bestSprayWindow.rainProb}%</span> rain)
                                                </span>
                                            ) : (
                                                <span className="leading-snug">{bestSprayWindow.text}</span>
                                            )}
                                        </div>
                                    )}
                                </div>

                                <div className="grid grid-cols-2 gap-4 bg-white/10 backdrop-blur-md p-5 rounded-3xl border border-white/15 w-full xl:w-[270px] shrink-0">
                                    <div className="min-w-0">
                                        <p className="text-[10px] font-black uppercase tracking-widest text-emerald-200 truncate">Humidity</p>
                                        <p translate="no" className="notranslate text-xl sm:text-2xl font-black flex items-center gap-1.5 mt-0.5 whitespace-nowrap">
                                            <Droplets size={18} className="shrink-0" /> {currentMetrics.humidity ?? '--'}%
                                        </p>
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-[10px] font-black uppercase tracking-widest text-emerald-200 truncate">Wind</p>
                                        <p translate="no" className="notranslate text-xl sm:text-2xl font-black flex items-center gap-1.5 mt-0.5 whitespace-nowrap">
                                            <Wind size={18} className="shrink-0" /> {currentMetrics.windKmh ?? '--'} <span className="text-xs font-bold">km/h</span>
                                        </p>
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-[10px] font-black uppercase tracking-widest text-emerald-200 truncate">Sunrise</p>
                                        <p translate="no" className="notranslate text-sm font-black flex items-center gap-1.5 mt-1 whitespace-nowrap">
                                            <Sunrise size={15} className="shrink-0" /> {formatClockTime(currentMetrics.sunrise)}
                                        </p>
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-[10px] font-black uppercase tracking-widest text-emerald-200 truncate">Sunset</p>
                                        <p translate="no" className="notranslate text-sm font-black flex items-center gap-1.5 mt-1 whitespace-nowrap">
                                            <Sunset size={15} className="shrink-0" /> {formatClockTime(currentMetrics.sunset)}
                                        </p>
                                    </div>
                                </div>
                            </div>

                            {/* Real Next-6-Hours Forecast Strip (fills bottom half cleanly) */}
                            {Array.isArray(forecast?.hourly) && forecast.hourly.length > 0 && (
                                <div className="relative z-10 pt-5 border-t border-white/15 space-y-3">
                                    <div className="flex items-center justify-between">
                                        <p className="text-[10px] font-black uppercase tracking-widest text-emerald-100">
                                            Next 6 Hours
                                        </p>
                                        <span className="text-[10px] font-bold text-emerald-200/90">
                                            Hourly Temp · Rain Chance
                                        </span>
                                    </div>
                                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
                                        {forecast.hourly.slice(0, 6).map((hr, idx) => {
                                            const tileIsNight = idx === 0
                                                ? currentMetrics.isNight
                                                : isNightTime(hr.time, currentMetrics.sunrise, currentMetrics.sunset);
                                            const tileTemp = idx === 0 ? (currentMetrics.temp ?? hr.temp) : hr.temp;
                                            const tileRain = idx === 0 ? (currentMetrics.rainProbNow ?? hr.rainProb ?? 0) : (hr.rainProb ?? 0);
                                            const tileIcon = idx === 0 ? (currentMetrics.icon || hr.icon) : (hr.icon || currentMetrics.icon);
                                            return (
                                                <div
                                                    key={hr.time || idx}
                                                    className="bg-white/10 hover:bg-white/20 transition-colors backdrop-blur-sm border border-white/15 rounded-2xl p-3 flex flex-col items-center justify-between gap-1.5 text-center"
                                                >
                                                    <span translate="no" className="notranslate text-[10px] font-black text-emerald-100 uppercase whitespace-nowrap">
                                                        {idx === 0 ? 'Now' : formatHourLabel(hr.time)}
                                                    </span>
                                                    <WeatherIcon type={tileIcon} size={20} className="text-white" isNight={tileIsNight} />
                                                    <span translate="no" className="notranslate text-base font-black text-white leading-none">
                                                        {tileTemp ?? '--'}°C
                                                    </span>
                                                    <span translate="no" className="notranslate text-[10px] font-bold text-sky-200 flex items-center gap-0.5 whitespace-nowrap">
                                                        <Droplets size={10} /> {tileRain}%
                                                    </span>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Real 7-Day Forecast */}
                        <div className="bg-white p-6 rounded-[2.5rem] border border-slate-100 shadow-sm hover-lift space-y-4">
                            <div className="flex items-center justify-between">
                                <h3 className="text-lg font-black text-slate-900">7-Day Forecast</h3>
                                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-full">
                                    Real Data
                                </span>
                            </div>
                            <div className="space-y-2.5">
                                {(forecast?.daily || []).length > 0 ? (
                                    forecast.daily.map((d, idx) => (
                                        <div
                                            key={d.date}
                                            className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-slate-50/70 hover:bg-slate-50 transition-colors"
                                        >
                                            <span className="text-xs font-black text-slate-700 w-20 truncate">
                                                {formatDayLabel(d.date, idx)}
                                            </span>
                                            <div className="flex items-center gap-2 min-w-0">
                                                <WeatherIcon type={d.icon} size={18} />
                                                <span className="text-[11px] font-bold text-sky-600 w-10 text-right">
                                                    {d.rainProb}%
                                                </span>
                                            </div>
                                            <div className="text-xs font-black text-slate-900 whitespace-nowrap">
                                                <span>{d.tempMax}°</span>
                                                <span className="text-slate-400 font-bold ml-1.5">{d.tempMin}°</span>
                                            </div>
                                        </div>
                                    ))
                                ) : (
                                    <p className="text-xs font-bold text-slate-400 py-8 text-center">
                                        7-day forecast unavailable offline.
                                    </p>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Field Metrics Strip */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                        {[
                            { label: 'UV Index (Max)', value: currentMetrics.uvMax != null ? currentMetrics.uvMax : '--', sub: currentMetrics.uvMax >= 8 ? 'Very High' : currentMetrics.uvMax >= 6 ? 'High' : 'Moderate / Low', icon: Sun, cls: 'text-amber-600 bg-amber-50' },
                            { label: 'Rain Chance', value: `${currentMetrics.rainProb ?? 0}%`, sub: `${forecast?.daily?.[0]?.rainMm ?? 0} mm today`, icon: CloudRain, cls: 'text-sky-600 bg-sky-50' },
                            { label: 'Cloud Cover', value: currentMetrics.cloudCover != null ? `${currentMetrics.cloudCover}%` : '--', sub: 'sky coverage', icon: Eye, cls: 'text-slate-600 bg-slate-100' },
                            { label: 'Pressure / Dew Pt', value: currentMetrics.pressure ? `${currentMetrics.pressure} hPa` : '--', sub: currentMetrics.dewPoint != null ? `Dew point ${currentMetrics.dewPoint}°C` : 'surface pressure', icon: Gauge, cls: 'text-indigo-600 bg-indigo-50' },
                        ].map(item => {
                            const MetricIcon = item.icon;
                            return (
                                <div key={item.label} className="bg-white rounded-3xl p-5 border border-slate-100 shadow-sm flex items-start gap-3.5">
                                    <div className={`p-2.5 rounded-2xl shrink-0 ${item.cls}`}>
                                        <MetricIcon size={18} />
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 truncate">{item.label}</p>
                                        <p className="text-xl font-black text-slate-900 mt-0.5">{item.value}</p>
                                        <p className="text-[11px] font-bold text-slate-400 truncate">{item.sub}</p>
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    {/* 24-Hour Chart + Real 7-Day Spraying Windows */}
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                        <div className="lg:col-span-2 bg-white rounded-[2.5rem] p-6 md:p-8 border border-slate-100 shadow-sm">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
                                <div>
                                    <h3 className="text-xl font-black text-slate-900">Next 12 Hours — Temp & Rain</h3>
                                    <p className="text-xs font-bold text-slate-400 mt-0.5">
                                        Plan irrigation and spraying around rain probability and heat peaks
                                    </p>
                                </div>
                            </div>
                            {hourlyChartData ? (
                                <div className="h-[280px] w-full">
                                    <Chart type="bar" data={hourlyChartData} options={hourlyChartOptions} />
                                </div>
                            ) : (
                                <div className="h-[240px] flex items-center justify-center text-sm font-bold text-slate-400">
                                    Hourly forecast unavailable offline.
                                </div>
                            )}
                        </div>

                        <div className="bg-slate-900 text-white rounded-[2.5rem] p-6 md:p-7 shadow-xl hover-lift space-y-5">
                            <div className="flex items-start justify-between gap-3">
                                <div>
                                    <h3 className="text-xl font-black text-white">Spraying Windows</h3>
                                    <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mt-0.5">
                                        Computed from wind, rain & heat
                                    </p>
                                </div>
                                {todaySpray && (
                                    <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase border ${todaySprayStyle.darkBg}`}>
                                        Today: {todaySpray.sprayRating}
                                    </span>
                                )}
                            </div>
                            <div className="space-y-2.5">
                                {(forecast?.daily || []).slice(0, 7).map((d, idx) => {
                                    const st = getSprayStyle(d.sprayRating);
                                    return (
                                        <div
                                            key={d.date}
                                            className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl bg-white/5 border border-white/10"
                                        >
                                            <div className="min-w-0">
                                                <p className="text-xs font-black text-white">{formatDayLabel(d.date, idx)}</p>
                                                <p className="text-[10px] font-bold text-slate-400 truncate">{d.sprayReason}</p>
                                            </div>
                                            <div className="flex items-center gap-2 shrink-0">
                                                <span className="text-[10px] font-black uppercase tracking-wider text-slate-200">
                                                    {d.sprayRating}
                                                </span>
                                                <span className={`w-2.5 h-2.5 rounded-full ${st.dot}`} />
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </div>

                    {/* Smart Crop Alerts / Advisory */}
                    <div className="space-y-3">
                        <div className="flex items-center gap-2">
                            <h3 className="text-lg font-black text-slate-900">{t('CropAdvisory') || 'Crop Advisory'}</h3>
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-slate-100 text-slate-600 border border-slate-200">
                                <Sparkles size={11} /> Weather Advisory
                            </span>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {cropAlerts.map(alert => {
                                const cls = alert.severity === 'high'
                                    ? 'bg-red-50 border-red-200 text-red-900'
                                    : alert.severity === 'medium'
                                        ? 'bg-amber-50 border-amber-200 text-amber-900'
                                        : 'bg-emerald-50 border-emerald-200 text-emerald-900';
                                const Icon = alert.severity === 'high'
                                    ? ShieldAlert
                                    : alert.severity === 'medium'
                                        ? AlertTriangle
                                        : CheckCircle2;
                                return (
                                    <div key={alert.id} className={`rounded-3xl p-5 border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${cls}`}>
                                        <div className="flex items-start gap-3">
                                            <Icon size={22} className="shrink-0 mt-0.5" />
                                            <div>
                                                <h4 className="text-sm font-black">{alert.title}</h4>
                                                <p className="text-xs font-bold opacity-85 mt-1 leading-relaxed">{alert.message}</p>
                                            </div>
                                        </div>
                                        {alert.actionRoute && (
                                            <button
                                                type="button"
                                                onClick={() => navigate(alert.actionRoute)}
                                                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-red-600 hover:bg-red-700 text-white text-[11px] font-black uppercase tracking-wider shrink-0 cursor-pointer"
                                            >
                                                <ScanLine size={14} /> {alert.actionLabel}
                                            </button>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </>
            )}
        </div>
    );
};

export default Weather;
