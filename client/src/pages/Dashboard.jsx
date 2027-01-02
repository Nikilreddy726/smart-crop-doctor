import React, { useState, useEffect, useMemo } from 'react';
import { Line } from 'react-chartjs-2';
import {
    Chart as ChartJS,
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    Title,
    Tooltip,
    Legend,
    Filler
} from 'chart.js';
import {
    Calendar, TrendingUp, AlertCircle, CheckCircle2, ArrowUpRight,
    CloudSun, Loader2, MapPin, ScanLine, Store, DollarSign, Beaker,
    Landmark, MessageSquare, Radio, Layers, Star, RefreshCw, BellRing,
    Droplets, ShieldAlert
} from 'lucide-react';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { useLanguage } from '../services/LanguageContext';
import { useAuth } from '../services/AuthContext';
import AnimatedCounter from '../components/AnimatedCounter';
import CropCalendar from '../components/CropCalendar';
import {
    getHistory, getWeather, getWeatherForecast, getOutbreaks,
    getMandiPrices, cleanLocationName, normalizeConfidencePct
} from '../services/api';

ChartJS.register(
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    Title,
    Tooltip,
    Legend,
    Filler
);

const getSafeTime = (ts) => {
    if (!ts) return 0;
    if (ts.seconds) return ts.seconds * 1000;
    if (ts._seconds) return ts._seconds * 1000;
    const d = new Date(ts);
    return Number.isNaN(d.getTime()) ? 0 : d.getTime();
};

const dedupeHistory = (local = [], cloud = []) => {
    const map = new Map();
    [...cloud, ...local].forEach((item, idx) => {
        if (!item) return;
        const key = item.id
            ? String(item.id)
            : `${item.crop || ''}_${item.disease || ''}_${getSafeTime(item.timestamp)}_${idx}`;
        if (!map.has(key)) map.set(key, item);
    });
    return Array.from(map.values()).sort((a, b) => getSafeTime(b.timestamp) - getSafeTime(a.timestamp));
};

const formatINR = (num) => {
    const val = Number(num) || 0;
    const sign = val < 0 ? '-' : '';
    return `${sign}₹${Math.abs(Math.round(val)).toLocaleString('en-IN')}`;
};

const Dashboard = () => {
    const { t } = useLanguage();
    const { user } = useAuth();
    const uid = user?.uid || 'guest';

    const [history, setHistory] = useState([]);
    const [weatherInfo, setWeatherInfo] = useState(null); // { temp, condition, city, humidity, windKmh, sprayRating, sprayReason, bestSprayTime, topTip }
    const [mandiItems, setMandiItems] = useState([]);
    const [mandiAll, setMandiAll] = useState([]);
    const [mandiSource, setMandiSource] = useState('reference');
    const [outbreaks, setOutbreaks] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [refreshTick, setRefreshTick] = useState(0);
    const [stats, setStats] = useState({
        totalScans: 0,
        healthyCount: 0,
        diseasedCount: 0,
        healthPercentage: 0
    });
    const [currentTime, setCurrentTime] = useState(new Date());

    const hour = currentTime.getHours();
    const greeting = hour < 12 ? t('goodMorning') : hour < 18 ? t('goodAfternoon') : t('goodEvening');

    useEffect(() => {
        const timer = setInterval(() => setCurrentTime(new Date()), 60000);
        return () => clearInterval(timer);
    }, []);

    // Farm summary stats pulled from other upgraded sections
    const farmSummary = useMemo(() => {
        try {
            const cycles = JSON.parse(localStorage.getItem(`profit_cycles_${uid}`) || '[]');
            const totalNet = Array.isArray(cycles)
                ? cycles.reduce((s, c) => s + (Number(c.netProfit) || 0), 0)
                : 0;
            const watchlist = JSON.parse(localStorage.getItem(`mandi_watchlist_${uid}`) || '[]');
            const savedShops = JSON.parse(localStorage.getItem(`agri_saved_shops_${uid}`) || '[]');
            return {
                cyclesCount: Array.isArray(cycles) ? cycles.length : 0,
                totalNet,
                watchlistCount: Array.isArray(watchlist) ? watchlist.length : 0,
                savedShopsCount: Array.isArray(savedShops) ? savedShops.length : 0,
            };
        } catch {
            return { cyclesCount: 0, totalNet: 0, watchlistCount: 0, savedShopsCount: 0 };
        }
    }, [uid]);

    useEffect(() => {
        let mounted = true;

        const applyHistory = (local, cloud = []) => {
            if (!mounted) return;
            const combined = dedupeHistory(local, cloud);
            const totalScans = combined.length;
            const healthyCount = combined.filter(h => h.disease === 'Healthy' || h.severity === 'None').length;
            const diseasedCount = totalScans - healthyCount;
            const healthPercentage = totalScans > 0 ? Math.round((healthyCount / totalScans) * 100) : 0;

            setHistory(combined);
            setStats({ totalScans, healthyCount, diseasedCount, healthPercentage });
        };

        // 1. Instant per-user local load (strictly scoped to signed-in user.uid)
        let localData = [];
        try {
            if (user?.uid) {
                const storageKey = `local_crop_scans_${user.uid}`;
                const parsed = JSON.parse(localStorage.getItem(storageKey) || '[]');
                localData = Array.isArray(parsed) ? parsed : [];
            }
        } catch {
            localData = [];
        }
        const initTimer = setTimeout(() => {
            applyHistory(localData);
            setLoading(false);
        }, 0);

        // 2. Cloud history (strictly for this user.uid) + outbreaks + live mandi snapshot
        if (user?.uid) {
            getHistory(user.uid)
                .then(cloud => applyHistory(localData, Array.isArray(cloud) ? cloud : []))
                .catch(() => {});
        }

        getOutbreaks()
            .then(data => { if (mounted && Array.isArray(data)) setOutbreaks(data); })
            .catch(() => {});

        getMandiPrices(true, false)
            .then(res => {
                if (!mounted) return;
                const list = Array.isArray(res) ? res : (res?.records || []);
                const liveFirst = [...list].sort((a, b) => {
                    const al = a.source === 'live' ? 1 : 0;
                    const bl = b.source === 'live' ? 1 : 0;
                    if (al !== bl) return bl - al;
                    return (Number(b.modal_price) || 0) - (Number(a.modal_price) || 0);
                });
                setMandiAll(list);
                setMandiItems(liveFirst.slice(0, 4));
                setMandiSource(res?.source || (liveFirst.some(x => x.source === 'live') ? 'live' : 'reference'));
            })
            .catch(() => {});

        // 3. Reliable Weather (with Open-Meteo + English Nominatim fallback)
        const loadWeatherFor = async (lat, lon) => {
            try {
                const [curRes, fcRes] = await Promise.allSettled([
                    getWeather(lat, lon, Date.now()),
                    getWeatherForecast(lat, lon, false),
                ]);
                const cur = curRes.status === 'fulfilled' ? curRes.value : null;
                const fc = fcRes.status === 'fulfilled' ? fcRes.value : null;

                let city = cur?.name && cur.name !== 'Your Location' ? cleanLocationName(cur.name) : '';
                if (!city && Number.isFinite(Number(lat)) && Number.isFinite(Number(lon))) {
                    try {
                        const geoRes = await fetch(
                            `https://nominatim.openstreetmap.org/reverse?format=json&accept-language=en&lat=${lat}&lon=${lon}&zoom=13`
                        );
                        if (geoRes.ok) {
                            const geo = await geoRes.json();
                            const a = geo?.address || {};
                            city = [a.town || a.city || a.village, a.county || a.state_district, a.state]
                                .filter(Boolean).slice(0, 2).join(', ');
                        }
                    } catch {
                        // ignore
                    }
                }

                if (!mounted) return;
                const temp = fc?.current?.temp ?? (cur?.main?.temp != null ? Math.round(cur.main.temp) : null);
                const condition = fc?.current?.condition || cur?.weather?.[0]?.main || 'Loading...';
                const humidity = fc?.current?.humidity ?? cur?.main?.humidity ?? null;
                const windKmh = fc?.current?.windKmh ?? (cur?.wind?.speed != null ? Math.round(cur.wind.speed * 3.6) : null);
                const todayFc = fc?.daily?.[0];
                const hours = fc?.hourly || [];
                let bestSprayTime = null;
                if (hours.length > 0) {
                    const best = [...hours]
                        .map(h => {
                            const hr = new Date(h.time).getHours();
                            const day = hr >= 6 && hr <= 18;
                            return { ...h, score: (h.rainProb * 2) + (h.windKmh * 3) + (day ? 0 : 40) };
                        })
                        .sort((a, b) => a.score - b.score)[0];
                    if (best && best.rainProb < 60 && best.windKmh <= 20) {
                        bestSprayTime = new Date(best.time).toLocaleTimeString('en-IN', { hour: 'numeric', hour12: true });
                    }
                }
                let topTip = 'Good conditions for scouting and routine field care.';
                if (humidity >= 80 && temp >= 18 && temp <= 32) {
                    topTip = `High humidity (${humidity}%) increases fungal blight risk — check lower leaves early.`;
                } else if ((todayFc?.rainProb ?? 0) >= 60) {
                    topTip = `Rain expected (${todayFc.rainProb}%) — delay spraying and urea top dressing.`;
                } else if (temp >= 36) {
                    topTip = `Hot day (${temp}°C) — irrigate early morning or evening to cut evaporation.`;
                } else if (windKmh >= 18) {
                    topTip = `Breezy (${windKmh} km/h) — avoid foliar spray drift.`;
                }

                if (temp != null) {
                    setWeatherInfo({
                        temp,
                        condition,
                        city: city || 'Your Location',
                        humidity,
                        windKmh,
                        sprayRating: todayFc?.sprayRating || 'Optimal',
                        sprayReason: todayFc?.sprayReason || 'Low wind & rain risk',
                        bestSprayTime,
                        topTip,
                    });
                }
            } catch {
                // ignore
            } finally {
                if (mounted) setRefreshing(false);
            }
        };

        if (navigator.geolocation) {
            navigator.geolocation.getCurrentPosition(
                (pos) => loadWeatherFor(pos.coords.latitude, pos.coords.longitude),
                () => loadWeatherFor(16.3067, 80.4365),
                { timeout: 10000, enableHighAccuracy: false, maximumAge: 60000 }
            );
        } else {
            loadWeatherFor(16.3067, 80.4365);
        }

        return () => {
            mounted = false;
            clearTimeout(initTimer);
        };
    }, [user, refreshTick]);

    // Watchlist target-hit detection from live Agmarknet rates
    const targetHits = useMemo(() => {
        if (mandiAll.length === 0) return [];
        try {
            const watchlist = JSON.parse(localStorage.getItem(`mandi_watchlist_${uid}`) || '[]');
            const targets = JSON.parse(localStorage.getItem(`mandi_targets_${uid}`) || '{}');
            return mandiAll.filter(item => {
                const key = `${item.commodity}__${item.market}__${item.state}`;
                const target = Number(targets[key]);
                return watchlist.includes(key) && Number.isFinite(target) && target > 0 && Number(item.modal_price) >= target;
            });
        } catch {
            return [];
        }
    }, [mandiAll, uid]);

    // Top detected diseases breakdown across farmer's scan history
    const topDiseases = useMemo(() => {
        const counts = new Map();
        history.forEach(h => {
            const name = h.disease || 'Unknown';
            if (name === 'Healthy' || h.severity === 'None') return;
            counts.set(name, (counts.get(name) || 0) + 1);
        });
        const sorted = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 5);
        const maxCount = sorted[0]?.[1] || 1;
        return sorted.map(([name, count]) => ({
            name,
            count,
            pct: Math.round((count / maxCount) * 100),
        }));
    }, [history]);

    const handleRefreshAll = () => {
        setRefreshing(true);
        setRefreshTick(n => n + 1);
    };

    const chartData = useMemo(() => ({
        labels: history.length > 0
            ? history.slice(0, 7).map((_, i) => `${t('detect')} ${i + 1}`).reverse()
            : [t('mon'), t('tue'), t('wed'), t('thu'), t('fri'), t('sat'), t('sun')],
        datasets: [
            {
                label: t('confidenceScore'),
                data: history.length > 0
                    ? history.slice(0, 7).map(h => Math.round(normalizeConfidencePct(h.confidence) ?? 85)).reverse()
                    : [0, 0, 0, 0, 0, 0, 0],
                borderColor: '#059669',
                backgroundColor: 'rgba(16, 185, 129, 0.12)',
                borderWidth: 3,
                fill: true,
                tension: 0.4,
            },
        ],
    }), [history, t]);

    const chartOptions = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: { y: { min: 0, max: 100 } },
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-[60vh]">
                <Loader2 className="w-12 h-12 text-emerald-600 animate-spin" />
            </div>
        );
    }

    const quickActions = [
        { label: 'Scan Leaf', to: '/detect', icon: ScanLine, cls: 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100' },
        { label: 'Mandi Prices', to: '/mandi', icon: TrendingUp, cls: 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100' },
        { label: 'Weather', to: '/weather', icon: CloudSun, cls: 'bg-sky-50 text-sky-700 border-sky-200 hover:bg-sky-100' },
        { label: 'Agri-Shops', to: '/shops', icon: Store, cls: 'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100' },
        { label: 'Profit Calc', to: '/profit', icon: DollarSign, cls: 'bg-purple-50 text-purple-700 border-purple-200 hover:bg-purple-100' },
        { label: 'Fertilizer', to: '/fertilizer', icon: Beaker, cls: 'bg-teal-50 text-teal-700 border-teal-200 hover:bg-teal-100' },
        { label: 'Schemes', to: '/schemes', icon: Landmark, cls: 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100' },
        { label: 'Community', to: '/community', icon: MessageSquare, cls: 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200' },
    ];

    return (
        <div className="max-w-7xl mx-auto space-y-8 pb-16">
            {/* Header */}
            <header className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <motion.div initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} className="flex-1 w-full">
                    <h1 className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight">
                        {greeting}, {user?.displayName || user?.email?.split('@')[0] || t('farmer')}! <span className="notranslate" translate="no">🌾</span>
                    </h1>
                    <p className="text-slate-500 font-medium mt-1 text-sm">{t('dashboardSubtitle')}</p>
                </motion.div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <div className="bg-white px-4 py-2.5 rounded-2xl shadow-sm border border-slate-100 flex items-center gap-2.5 font-bold text-emerald-700 text-xs sm:text-sm">
                        <Calendar size={16} />
                        <span>{currentTime.toLocaleDateString('en-IN', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</span>
                        <span className="text-slate-300">|</span>
                        <span>{currentTime.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                    <button
                        type="button"
                        onClick={handleRefreshAll}
                        disabled={refreshing}
                        className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-2xl text-xs font-black uppercase tracking-wider shadow-sm cursor-pointer disabled:opacity-70"
                    >
                        <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
                        {refreshing ? 'Syncing...' : 'Refresh All'}
                    </button>
                </div>
            </header>

            {/* Watchlist Target-Hit Banner */}
            {targetHits.length > 0 && (
                <div className="bg-emerald-600 text-white px-5 py-4 rounded-2xl shadow-lg shadow-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-white/15 rounded-xl shrink-0">
                            <BellRing size={20} />
                        </div>
                        <div className="text-xs font-bold">
                            <span className="block text-[10px] font-black uppercase tracking-widest text-emerald-100">
                                Mandi Target Hit! ({targetHits.length})
                            </span>
                            <span>
                                {targetHits.slice(0, 3).map(h => `${h.commodity} at ${h.market}`).join(' · ')}
                                {targetHits.length > 3 ? ` +${targetHits.length - 3} more` : ''}
                            </span>
                        </div>
                    </div>
                    <Link
                        to="/mandi"
                        className="bg-white text-emerald-700 px-4 py-2 rounded-xl text-[11px] font-black uppercase tracking-wider hover:bg-emerald-50 shrink-0 text-center"
                    >
                        View Mandi
                    </Link>
                </div>
            )}

            {/* Quick Actions Hub */}
            <section className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
                {quickActions.map(action => {
                    const Icon = action.icon;
                    return (
                        <Link
                            key={action.to}
                            to={action.to}
                            className={`flex flex-col items-center justify-center gap-1.5 py-3.5 px-2 rounded-2xl border text-[11px] font-black uppercase tracking-wider transition-all ${action.cls}`}
                        >
                            <Icon size={18} />
                            <span className="truncate max-w-full">{action.label}</span>
                        </Link>
                    );
                })}
            </section>

            {/* Core KPIs + Cross-Section Farm Snapshot */}
            <section className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                {[
                    {
                        label: t('overallHealth'),
                        value: stats.totalScans > 0 ? <AnimatedCounter value={stats.healthPercentage} suffix="%" /> : t('noData'),
                        sub: stats.totalScans > 0 ? `${stats.healthyCount} ${t('healthyScans')}` : t('startScanning'),
                        icon: TrendingUp,
                        color: 'text-emerald-600',
                        bg: 'bg-emerald-50',
                    },
                    {
                        label: t('activeAlerts'),
                        value: <AnimatedCounter value={stats.diseasedCount} />,
                        sub: stats.diseasedCount > 0 ? t('diseasesDetected') : t('allClear'),
                        icon: AlertCircle,
                        color: stats.diseasedCount > 0 ? 'text-red-600' : 'text-emerald-600',
                        bg: stats.diseasedCount > 0 ? 'bg-red-50' : 'bg-emerald-50',
                    },
                    {
                        label: t('tasksCompleted'),
                        value: <AnimatedCounter value={stats.totalScans} />,
                        sub: t('totalScans'),
                        icon: CheckCircle2,
                        color: 'text-sky-600',
                        bg: 'bg-sky-50',
                    },
                    {
                        label: 'Saved Profit Net',
                        value: farmSummary.cyclesCount > 0 ? <AnimatedCounter value={farmSummary.totalNet} prefix="₹" formatIndian /> : '—',
                        sub: `${farmSummary.cyclesCount} crop cycle${farmSummary.cyclesCount === 1 ? '' : 's'}`,
                        icon: DollarSign,
                        color: farmSummary.totalNet >= 0 ? 'text-indigo-600' : 'text-red-600',
                        bg: 'bg-indigo-50',
                    },
                    {
                        label: 'Watchlist & Shops',
                        value: `${farmSummary.watchlistCount} / ${farmSummary.savedShopsCount}`,
                        sub: 'mandi · agri shops',
                        icon: Star,
                        color: 'text-amber-600',
                        bg: 'bg-amber-50',
                    },
                ].map((stat, idx) => {
                    const StatIcon = stat.icon;
                    return (
                        <motion.div
                            key={stat.label}
                            initial={{ opacity: 0, y: 16 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.38, delay: idx * 0.06, ease: [0.22, 1, 0.36, 1] }}
                            whileHover={{ y: -5, transition: { type: 'spring', stiffness: 320, damping: 20 } }}
                            whileTap={{ scale: 0.98 }}
                            className="bg-white rounded-3xl p-5 border border-slate-100 shadow-sm hover:shadow-lg transition-shadow space-y-3"
                        >
                            <div className={`${stat.bg} ${stat.color} w-10 h-10 rounded-xl flex items-center justify-center`}>
                                <StatIcon size={18} />
                            </div>
                            <div>
                                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest truncate">{stat.label}</p>
                                <p className="text-2xl font-black text-slate-900 mt-0.5 truncate">{stat.value}</p>
                                <p className={`text-[11px] font-bold mt-1 truncate ${stat.color}`}>{stat.sub}</p>
                            </div>
                        </motion.div>
                    );
                })}
            </section>

            {/* Weather & Scan Confidence Chart */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <motion.div
                    initial={{ opacity: 0, y: 18 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.15 }}
                    transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                    className="lg:col-span-2 bg-white p-6 sm:p-8 rounded-[2rem] border border-slate-100 shadow-sm hover:shadow-md transition-shadow space-y-5"
                >
                    <div className="flex justify-between items-center">
                        <h2 className="font-black text-xl text-slate-900">{t('performanceIndex')}</h2>
                        {stats.totalScans === 0 && (
                            <Link to="/detect" className="text-emerald-600 text-xs font-black uppercase hover:underline">
                                {t('startScanning')} →
                            </Link>
                        )}
                    </div>
                    <div className="h-[260px]">
                        {stats.totalScans > 0 ? (
                            <Line data={chartData} options={chartOptions} />
                        ) : (
                            <div className="h-full flex items-center justify-center bg-slate-50 rounded-2xl border-2 border-dashed border-slate-200">
                                <div className="text-center">
                                    <p className="text-slate-400 font-bold text-sm">{t('noScanData')}</p>
                                    <Link to="/detect" className="text-emerald-600 font-black text-xs uppercase mt-2 inline-block hover:underline">
                                        {t('scanFirstCrop')} →
                                    </Link>
                                </div>
                            </div>
                        )}
                    </div>
                </motion.div>

                {/* Live Weather Card */}
                <div className="bg-gradient-to-br from-emerald-600 to-teal-700 text-white p-7 rounded-[2rem] shadow-xl hover:shadow-2xl transition-shadow flex flex-col justify-between relative overflow-hidden">
                    <div className="absolute -right-6 -top-6 opacity-15 pointer-events-none animate-float-slow">
                        <CloudSun size={160} className="text-white" />
                    </div>
                    <div className="relative z-10 space-y-2">
                        <p className="text-[10px] font-black text-emerald-100 uppercase tracking-widest">{t('localWeather')}</p>
                        <h3 className="text-6xl font-black text-white leading-none">
                            {weatherInfo?.temp != null ? `${weatherInfo.temp}°C` : '--°C'}
                        </h3>
                        <p className="text-lg font-bold text-white/95">
                            {weatherInfo?.condition || t('loading')}
                        </p>
                        {weatherInfo?.humidity != null && (
                            <p className="text-xs font-bold text-emerald-100">
                                Humidity {weatherInfo.humidity}% · Wind {weatherInfo.windKmh ?? '--'} km/h
                            </p>
                        )}
                        <div className="pt-2">
                            <span className="inline-flex items-center gap-1.5 bg-white/15 px-3 py-1.5 rounded-xl text-xs font-bold text-white max-w-full">
                                <MapPin size={13} className="shrink-0" />
                                <span className="truncate">{weatherInfo?.city || t('useMyLocation')}</span>
                            </span>
                        </div>
                    </div>
                    <Link
                        to="/weather"
                        className="relative z-10 mt-6 w-full bg-white text-emerald-700 py-3.5 rounded-2xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 hover:bg-emerald-50 transition-all shadow-md"
                    >
                        {t('detailedForecast')} <ArrowUpRight size={16} />
                    </Link>
                </div>
            </div>

            {/* Today's Spraying & Top Detected Diseases Row */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white p-6 sm:p-7 rounded-[2rem] border border-slate-100 shadow-sm space-y-4">
                    <div className="flex items-center justify-between gap-2">
                        <h2 className="font-black text-lg text-slate-900 flex items-center gap-2">
                            <Droplets size={18} className="text-sky-600" /> Today&apos;s Farming &amp; Spray Task
                        </h2>
                        {weatherInfo?.sprayRating && (
                            <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border ${
                                weatherInfo.sprayRating === 'Avoid'
                                    ? 'bg-red-50 text-red-700 border-red-200'
                                    : weatherInfo.sprayRating === 'Caution'
                                        ? 'bg-amber-50 text-amber-700 border-amber-200'
                                        : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            }`}>
                                Spray: {weatherInfo.sprayRating}
                            </span>
                        )}
                    </div>
                    <p className="text-sm font-bold text-slate-700 bg-slate-50 border border-slate-100 rounded-2xl p-4">
                        {weatherInfo?.topTip || 'Syncing live weather guidance for your location...'}
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-500">
                        <span>
                            {weatherInfo?.bestSprayTime
                                ? <>Best spray window today: <strong className="text-emerald-700">{weatherInfo.bestSprayTime}</strong></>
                                : (weatherInfo?.sprayReason || 'Check full hourly forecast')}
                        </span>
                        <Link to="/weather" className="text-sky-600 font-black uppercase text-[11px] hover:underline">
                            Open Weather →
                        </Link>
                    </div>
                </div>

                <div className="bg-white p-6 sm:p-7 rounded-[2rem] border border-slate-100 shadow-sm space-y-4">
                    <div className="flex items-center justify-between gap-2">
                        <h2 className="font-black text-lg text-slate-900 flex items-center gap-2">
                            <ShieldAlert size={18} className="text-red-500" /> Top Detected Diseases
                        </h2>
                        <Link to="/history" className="text-emerald-600 font-black uppercase text-[11px] hover:underline">
                            Full History →
                        </Link>
                    </div>
                    {topDiseases.length > 0 ? (
                        <div className="space-y-3">
                            {topDiseases.map(d => (
                                <div key={d.name} className="space-y-1">
                                    <div className="flex items-center justify-between text-xs font-bold">
                                        <span className="text-slate-800 truncate">{t(d.name) || d.name}</span>
                                        <span className="text-red-600 font-black shrink-0 ml-2">{d.count} scan{d.count === 1 ? '' : 's'}</span>
                                    </div>
                                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                                        <div className="h-full bg-gradient-to-r from-red-500 to-amber-500 rounded-full" style={{ width: `${d.pct}%` }} />
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <p className="text-xs font-bold text-slate-400 bg-slate-50 rounded-2xl p-6 text-center">
                            No disease issues detected yet. Healthy crops so far!
                        </p>
                    )}
                </div>
            </div>

            {/* Live Market Snapshot (Real Agmarknet Data) */}
            <section className="bg-white p-6 sm:p-8 rounded-[2rem] border border-slate-100 shadow-sm space-y-5">
                <div className="flex flex-wrap justify-between items-center gap-3">
                    <div>
                        <div className="flex items-center gap-2">
                            <h2 className="font-black text-xl text-slate-900">{t('liveMarket')}</h2>
                            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider border ${
                                mandiSource === 'live' || mandiSource === 'cache'
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : 'bg-slate-100 text-slate-500 border-slate-200'
                            }`}>
                                {mandiSource === 'live' || mandiSource === 'cache' ? <Radio size={10} className="animate-pulse" /> : <Layers size={10} />}
                                {mandiSource === 'live' ? 'Live · Agmarknet' : mandiSource === 'cache' ? 'Latest Cached' : 'Reference'}
                            </span>
                        </div>
                        <p className="text-slate-400 text-xs font-bold mt-0.5">Real modal rates (₹ / quintal) from Agmarknet</p>
                    </div>
                    <Link to="/mandi" className="bg-indigo-50 text-indigo-700 px-4 py-2.5 rounded-xl font-black text-[11px] uppercase tracking-wider hover:bg-indigo-600 hover:text-white transition-all">
                        {t('viewAll')}
                    </Link>
                </div>

                {mandiItems.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        {mandiItems.map((m, i) => (
                            <Link
                                key={`${m.commodity}_${m.market}_${i}`}
                                to="/mandi"
                                className="bg-slate-50 rounded-2xl p-4 border border-slate-100 hover:bg-white hover:border-emerald-200 hover:shadow-md transition-all flex items-center justify-between gap-2"
                            >
                                <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                        <span className="text-[10px] font-black text-slate-500 uppercase truncate">{m.commodity}</span>
                                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${m.source === 'live' ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                                    </div>
                                    <p className="font-black text-slate-900 text-lg mt-0.5">{formatINR(m.modal_price)}</p>
                                    <p className="text-[10px] font-bold text-slate-400 truncate">{m.market}, {m.state}</p>
                                </div>
                                <ArrowUpRight size={18} className="text-emerald-600 shrink-0" />
                            </Link>
                        ))}
                    </div>
                ) : (
                    <p className="text-xs font-bold text-slate-400 text-center py-6">Loading live market rates...</p>
                )}
            </section>

            {/* Disease Alerts */}
            {outbreaks.length > 0 && (
                <section className="bg-white p-6 sm:p-8 rounded-[2rem] border border-slate-100 shadow-sm space-y-5">
                    <div className="flex justify-between items-center">
                        <div>
                            <h2 className="font-black text-xl text-slate-900">{t('alerts')}</h2>
                            <p className="text-slate-400 text-xs font-bold mt-0.5">{t('diseaseMonitoring')}</p>
                        </div>
                        <span className="bg-red-50 text-red-600 border border-red-200 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider">
                            {t('liveTracking')}
                        </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        {outbreaks.slice(0, 4).map((alert, i) => (
                            <div key={i} className="bg-slate-50 rounded-2xl p-5 border border-slate-100 relative hover:bg-white hover:shadow-md transition-all">
                                <span className={`absolute top-4 right-4 ${alert.color || 'bg-red-500'} text-white px-2 py-0.5 rounded-md text-[8px] font-black uppercase tracking-wider`}>
                                    {alert.status}
                                </span>
                                <p className="font-black text-slate-400 text-[10px] uppercase tracking-widest">{alert.crop}</p>
                                <p className="font-black text-slate-900 text-sm mt-1">{alert.disease}</p>
                                <Link to="/detect" className="mt-4 inline-flex items-center gap-1 text-[10px] font-black uppercase text-emerald-600 hover:underline">
                                    {t('preventiveMeasures')} <ArrowUpRight size={12} />
                                </Link>
                            </div>
                        ))}
                    </div>
                </section>
            )}

            {/* Crop Advisory Calendar (per-user sowing reminders) */}
            <CropCalendar uid={uid} />

            {/* Recent Detection History */}
            <section className="bg-white p-6 sm:p-8 rounded-[2rem] border border-slate-100 shadow-sm space-y-5">
                <div className="flex justify-between items-center">
                    <h2 className="font-black text-xl text-slate-900">{t('detectionHistory')}</h2>
                    <Link to="/history" className="text-emerald-600 font-black text-xs uppercase hover:underline">
                        {t('viewAll')} →
                    </Link>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {history.length > 0 ? (
                        history.slice(0, 3).map((p, i) => (
                            <Link
                                key={p.id || i}
                                to="/history"
                                className="p-5 rounded-2xl border border-slate-100 bg-slate-50/60 hover:bg-white hover:border-emerald-200 hover:shadow-md transition-all"
                            >
                                <div className="flex items-center justify-between mb-3">
                                    <span className="text-2xl notranslate" translate="no">
                                        {p.disease === 'Healthy' || p.severity === 'None' ? '🌿' : '🍂'}
                                    </span>
                                    <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${
                                        String(p.id || '').startsWith('local')
                                            ? 'bg-amber-50 text-amber-700'
                                            : 'bg-emerald-50 text-emerald-700'
                                    }`}>
                                        {String(p.id || '').startsWith('local') ? 'Local' : 'Cloud'}
                                    </span>
                                </div>
                                <h3 className="font-black text-base text-slate-900 truncate">{t(p.disease) || p.disease}</h3>
                                <p className="text-xs font-bold text-slate-400 mt-1">
                                    {getSafeTime(p.timestamp) ? new Date(getSafeTime(p.timestamp)).toLocaleDateString('en-IN') : t('today')}
                                    {' · '}
                                    {(normalizeConfidencePct(p.confidence) ?? 0).toFixed(1)}%
                                </p>
                            </Link>
                        ))
                    ) : (
                        <div className="col-span-full text-center py-8">
                            <p className="text-slate-400 font-bold text-xs uppercase tracking-widest">{t('noHistory')}</p>
                            <Link to="/detect" className="text-emerald-600 font-black text-xs uppercase mt-2 inline-block hover:underline">
                                {t('startFirstScan')} →
                            </Link>
                        </div>
                    )}
                </div>
            </section>
        </div>
    );
};

export default Dashboard;
