import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import {
    Store, MapPin, Phone, Navigation, Star, Loader2, Search,
    Bookmark, Share2, ExternalLink, Calculator, Plus, X,
    Radio, Layers, TrendingUp, Compass, FlaskConical, Sprout,
    MessageSquare, CheckCircle2, RotateCcw
} from 'lucide-react';
import { useLanguage } from '../services/LanguageContext';
import { useAuth } from '../services/AuthContext';
import { getShops, getProducts, getNearbyShops, createShop } from '../services/api';
import LiveShopsMap from '../components/LiveShopsMap';

const CATEGORY_OPTIONS = [
    'All',
    'Seeds',
    'Fertilizers',
    'Pesticides',
    'Organic',
    'Irrigation & Tools',
];

const RADIUS_OPTIONS = [0.5, 1, 5, 10, 25];
const formatRadiusLabel = (km) => (km < 1 ? `${Math.round(km * 1000)}m` : `${km} km`);

const FALLBACK_PRODUCTS = [
    { name: 'Neem-Coated Urea 46%', price: '₹266', unit: '45 kg Bag', category: 'Fertilizers', img: '🌿', note: 'Govt. Subsidized MRP', color: 'from-emerald-500 to-green-600' },
    { name: 'DAP (18-46-0)', price: '₹1,350', unit: '50 kg Bag', category: 'Fertilizers', img: '💊', note: 'Govt. Subsidized MRP', color: 'from-blue-500 to-indigo-600' },
    { name: 'NPK 19:19:19 (Water Soluble)', price: '₹1,200', unit: '25 kg Bag', category: 'Fertilizers', img: '🧪', note: 'Approx. Market Rate', color: 'from-purple-500 to-violet-600' },
    { name: 'Hybrid Paddy BPT-5204', price: '₹850', unit: '10 kg Packet', category: 'Seeds', img: '🌾', note: 'Approx. Market Rate', color: 'from-amber-500 to-orange-600' },
    { name: 'Hybrid Tomato F1 Seeds', price: '₹550', unit: '10 g Packet', category: 'Seeds', img: '🍅', note: 'Approx. Market Rate', color: 'from-red-500 to-rose-600' },
    { name: 'Neem Oil (1500 PPM Bio)', price: '₹320', unit: '1 Litre', category: 'Organic', img: '🌱', note: 'Approx. Market Rate', color: 'from-lime-500 to-green-700' },
    { name: 'Trichoderma Viride Powder', price: '₹180', unit: '1 kg Packet', category: 'Organic', img: '🔬', note: 'Approx. Market Rate', color: 'from-teal-500 to-emerald-600' },
    { name: 'Drip Irrigation Starter Kit', price: '₹4,200', unit: '1 Acre Set', category: 'Irrigation & Tools', img: '💧', note: 'Approx. Market Rate', color: 'from-cyan-500 to-sky-600' },
    { name: 'Battery Knapsack Sprayer (16L)', price: '₹2,800', unit: '1 Unit', category: 'Irrigation & Tools', img: '🛠️', note: 'Approx. Market Rate', color: 'from-slate-600 to-slate-800' },
    { name: 'Mancozeb 75% WP Fungicide', price: '₹420', unit: '1 kg Pack', category: 'Pesticides', img: '🛡️', note: 'Approx. Market Rate', color: 'from-orange-500 to-red-600' },
];

const inferShopTags = (tags = {}) => {
    const out = new Set();
    const raw = JSON.stringify(tags).toLowerCase();
    if (tags.shop === 'agrarian' || raw.includes('seed')) out.add('Seeds');
    if (raw.includes('fertil')) out.add('Fertilizers');
    if (raw.includes('pesticid') || raw.includes('agro')) out.add('Pesticides');
    if (raw.includes('organic') || raw.includes('bio') || tags.shop === 'garden_centre' || tags.landuse === 'plant_nursery') out.add('Organic');
    if (raw.includes('irrigat') || raw.includes('tool') || raw.includes('hardware') || tags.shop === 'hardware') out.add('Irrigation & Tools');
    if (out.size === 0) {
        out.add('Seeds');
        out.add('Fertilizers');
    }
    return Array.from(out);
};

const normalizeTagCategory = (tag = '') => {
    const l = tag.toLowerCase();
    if (l.includes('seed')) return 'Seeds';
    if (l.includes('fertil')) return 'Fertilizers';
    if (l.includes('pesticid')) return 'Pesticides';
    if (l.includes('organic') || l.includes('bio') || l.includes('compost')) return 'Organic';
    if (l.includes('irrigat') || l.includes('tool') || l.includes('drip') || l.includes('soil')) return 'Irrigation & Tools';
    return tag;
};

const normalizeProductCategory = (prod) => {
    if (prod.category) return prod.category;
    const l = (prod.name || '').toLowerCase();
    if (l.includes('seed') || l.includes('paddy') || l.includes('tomato')) return 'Seeds';
    if (l.includes('neem') || l.includes('trichoderma') || l.includes('bio') || l.includes('organic')) return 'Organic';
    if (l.includes('drip') || l.includes('spray') || l.includes('kit')) return 'Irrigation & Tools';
    if (l.includes('fungicide') || l.includes('pesticide') || l.includes('mancozeb')) return 'Pesticides';
    return 'Fertilizers';
};

const AgriShops = () => {
    const { t } = useLanguage();
    const { user } = useAuth();
    const navigate = useNavigate();
    const resultsRef = useRef(null);

    const uid = user?.uid || 'guest';
    const savedKey = `agri_saved_shops_${uid}`;
    const customShopsKey = `agri_custom_shops_${uid}`;

    const [activeTab, setActiveTab] = useState('shops'); // shops | saved | products
    const [refShops, setRefShops] = useState([]);
    const [osmShops, setOsmShops] = useState([]);
    const [products, setProducts] = useState(FALLBACK_PRODUCTS);
    const [shopSource, setShopSource] = useState('reference'); // google | live | reference
    const [hasGoogleKey, setHasGoogleKey] = useState(true);
    const mapRef = useRef(null);
    const [showMap, setShowMap] = useState(true);
    const [selectedRouteShop, setSelectedRouteShop] = useState(null);
    const [loadingNearby, setLoadingNearby] = useState(false);
    const [coords, setCoords] = useState(null);
    const [locationLabel, setLocationLabel] = useState('');
    const [radiusKm, setRadiusKm] = useState(5);
    const [cityQuery, setCityQuery] = useState('');
    const [filterText, setFilterText] = useState('');
    const [selectedCategory, setSelectedCategory] = useState('All');
    const [notice, setNotice] = useState(null);

    const [savedIds, setSavedIds] = useState(() => {
        try {
            const raw = localStorage.getItem(savedKey);
            return raw ? JSON.parse(raw) : [];
        } catch {
            return [];
        }
    });

    const [customShops, setCustomShops] = useState(() => {
        try {
            const raw = localStorage.getItem(customShopsKey);
            return raw ? JSON.parse(raw) : [];
        } catch {
            return [];
        }
    });

    const [showListModal, setShowListModal] = useState(false);
    const [newShop, setNewShop] = useState({ name: '', owner: '', phone: '', location: '', category: 'Seeds' });

    useEffect(() => {
        try {
            const s = localStorage.getItem(savedKey);
            setSavedIds(s ? JSON.parse(s) : []);
            const c = localStorage.getItem(customShopsKey);
            setCustomShops(c ? JSON.parse(c) : []);
        } catch {
            setSavedIds([]);
            setCustomShops([]);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [uid]);

    const showNotice = useCallback((msg, type = 'info') => {
        setNotice({ msg, type });
        setTimeout(() => setNotice(null), 5000);
    }, []);

    // Load baseline reference directory & common input price guide
    useEffect(() => {
        let mounted = true;
        Promise.allSettled([getShops(), getProducts()]).then(([shopsRes, prodsRes]) => {
            if (!mounted) return;
            if (shopsRes.status === 'fulfilled' && Array.isArray(shopsRes.value) && shopsRes.value.length > 0) {
                setRefShops(shopsRes.value.map((s, idx) => ({
                    ...s,
                    id: s.id || `ref_${idx}_${s.name}`,
                    source: s.source === 'community' ? 'community' : 'reference',
                    distanceKm: null,
                    categories: Array.from(new Set((s.tags || []).map(normalizeTagCategory))),
                })));
            }
            if (prodsRes.status === 'fulfilled' && Array.isArray(prodsRes.value) && prodsRes.value.length > 0) {
                setProducts(prodsRes.value.map(p => ({
                    ...p,
                    category: normalizeProductCategory(p),
                    note: p.note || 'Approx. Market Rate',
                })));
            }
        });
        return () => { mounted = false; };
    }, []);

    // Fetch real nearby agri-shops via backend proxy (Overpass w/ User-Agent + Photon India fallback)
    const fetchNearbyOsmShops = useCallback(async (lat, lon, radius, label = '') => {
        setLoadingNearby(true);
        setCoords({ lat, lon });
        if (label) setLocationLabel(label);

        try {
            const data = await getNearbyShops(lat, lon, radius);
            if (typeof data?.hasGoogleKey === 'boolean') setHasGoogleKey(data.hasGoogleKey);
            const list = Array.isArray(data?.shops) ? data.shops : [];
            setOsmShops(list.map(s => ({
                ...s,
                location: s.location && s.location !== 'Nearby Area' ? s.location : (label || 'Nearby Area'),
                tags: s.tags?.length ? s.tags : inferShopTags({ name: s.name }),
                categories: s.categories?.length ? s.categories : inferShopTags({ name: s.name }),
            })));

            if (list.length > 0) {
                setShopSource(data.source === 'google' ? 'google' : 'live');
                setShowMap(true);
                showNotice(
                    data.source === 'google'
                        ? `Found ${list.length} real Google Maps agri shops within ${radius} km.`
                        : `Found ${list.length} nearby agri shops within ${radius} km.`,
                    'success'
                );
            } else {
                setShopSource('reference');
                setShowMap(true);
                showNotice(`No shops returned directly for ${label || 'this area'}. Check the live embedded map below!`, 'info');
            }
        } catch (err) {
            console.error('Nearby shop lookup failed:', err);
            setOsmShops([]);
            setShopSource('reference');
            showNotice(`Could not query map directory right now. Tap "Open Google Maps Near ${label || 'Me'}" below!`, 'info');
        } finally {
            setLoadingNearby(false);
        }
    }, [showNotice]);

    // Auto-show user's exact live GPS point & nearby shops if permission is already granted
    useEffect(() => {
        if (!navigator.geolocation) return;
        let cancelled = false;
        const onLocated = async (pos) => {
            if (cancelled) return;
            const { latitude, longitude } = pos.coords;
            let label = 'Your Live Location';
            try {
                const gRes = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&accept-language=en&lat=${latitude}&lon=${longitude}&zoom=16`);
                if (gRes.ok) {
                    const geo = await gRes.json();
                    const a = geo?.address || {};
                    label = [a.suburb || a.neighbourhood || a.village || a.town || a.city, a.city || a.state_district || a.county].filter((v, i, arr) => v && arr.indexOf(v) === i).slice(0, 2).join(', ') || label;
                }
            } catch {
                // ignore
            }
            if (!cancelled) {
                fetchNearbyOsmShops(latitude, longitude, 10, label);
            }
        };
        const autoLocate = () => {
            navigator.geolocation.getCurrentPosition(
                onLocated,
                (err) => {
                    if (err?.code === 1 || cancelled) return;
                    navigator.geolocation.getCurrentPosition(
                        onLocated,
                        () => {},
                        { timeout: 10000, enableHighAccuracy: false, maximumAge: 30000 }
                    );
                },
                { timeout: 15000, enableHighAccuracy: true, maximumAge: 0 }
            );
        };
        if (navigator.permissions?.query) {
            navigator.permissions.query({ name: 'geolocation' })
                .then((res) => { if (res.state === 'granted') autoLocate(); })
                .catch(() => {});
        }
        return () => { cancelled = true; };
    }, [fetchNearbyOsmShops]);

    const handleFindNearest = () => {
        setActiveTab('shops');
        if (!navigator.geolocation) {
            showNotice('GPS not available in this browser. Search your city instead.', 'info');
            return;
        }
        setLoadingNearby(true);
        const onLocated = async (pos) => {
            const { latitude, longitude, accuracy } = pos.coords;
            let label = 'Near Your GPS';
            try {
                const gRes = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&accept-language=en&lat=${latitude}&lon=${longitude}&zoom=16`);
                if (gRes.ok) {
                    const geo = await gRes.json();
                    const a = geo?.address || {};
                    label = [a.suburb || a.neighbourhood || a.village || a.town || a.city, a.city || a.state_district || a.county].filter((v, i, arr) => v && arr.indexOf(v) === i).slice(0, 2).join(', ') || label;
                }
            } catch {
                // keep generic label
            }
            if (Number.isFinite(accuracy) && accuracy > 1500) {
                showNotice(`Approximate location detected (~${Math.round(accuracy / 1000)} km). Turn on device GPS for exact pinpoint.`, 'info');
            }
            await fetchNearbyOsmShops(latitude, longitude, radiusKm, label);
            resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        };
        navigator.geolocation.getCurrentPosition(
            onLocated,
            (err) => {
                if (err?.code === 1) {
                    setLoadingNearby(false);
                    showNotice('Location permission denied. Allow location in browser settings or search your village/district below.', 'info');
                    return;
                }
                navigator.geolocation.getCurrentPosition(
                    onLocated,
                    () => {
                        setLoadingNearby(false);
                        showNotice('Could not get exact GPS signal. Search your village or district name below.', 'info');
                    },
                    { timeout: 10000, enableHighAccuracy: false, maximumAge: 30000 }
                );
            },
            { timeout: 15000, enableHighAccuracy: true, maximumAge: 0 }
        );
    };

    const handleCitySearch = async (e) => {
        e.preventDefault();
        if (!cityQuery.trim()) return;
        setActiveTab('shops');
        setLoadingNearby(true);
        try {
            let lat = null;
            let lon = null;
            let label = cityQuery.trim();

            // 1. Try Photon (fast, CORS-friendly, no strict User-Agent block)
            try {
                const phRes = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(cityQuery)}&limit=5`);
                if (phRes.ok) {
                    const phData = await phRes.json();
                    const inMatch = (phData.features || []).find(f => f.properties?.countrycode === 'IN');
                    if (inMatch) {
                        [lon, lat] = inMatch.geometry.coordinates;
                        const p = inMatch.properties;
                        label = [p.name, p.city || p.county || p.state].filter(Boolean).slice(0, 2).join(', ');
                    }
                }
            } catch {
                // fallback to Nominatim
            }

            // 2. Fallback: Nominatim India search
            if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
                const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&accept-language=en&limit=1&countrycodes=in&q=${encodeURIComponent(cityQuery)}`);
                if (res.ok) {
                    const data = await res.json();
                    if (Array.isArray(data) && data.length > 0) {
                        lat = parseFloat(data[0].lat);
                        lon = parseFloat(data[0].lon);
                        label = data[0].display_name.split(',').slice(0, 2).map(s => s.trim()).join(', ');
                    }
                }
            }

            if (Number.isFinite(lat) && Number.isFinite(lon)) {
                await fetchNearbyOsmShops(lat, lon, radiusKm, label);
                resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            } else {
                setLoadingNearby(false);
                showNotice('Location not found in India.', 'info');
            }
        } catch {
            setLoadingNearby(false);
            showNotice('City search failed. Please try again.', 'info');
        }
    };

    const toggleSaveShop = (shopId) => {
        const next = savedIds.includes(shopId)
            ? savedIds.filter(id => id !== shopId)
            : [...savedIds, shopId];
        setSavedIds(next);
        try {
            localStorage.setItem(savedKey, JSON.stringify(next));
        } catch {
            // ignore quota errors
        }
    };

    const handleAddCustomShop = async (e) => {
        e.preventDefault();
        if (!newShop.name.trim() || !newShop.location.trim()) return;
        const payload = {
            name: newShop.name.trim(),
            owner: newShop.owner.trim(),
            phone: newShop.phone.replace(/[^\d+]/g, ''),
            location: newShop.location.trim(),
            category: newShop.category,
        };
        let savedEntry = {
            id: `custom_${Date.now()}`,
            ...payload,
            tags: [newShop.category],
            categories: [newShop.category],
            distance: 'Community Listing',
            distanceKm: null,
            source: 'community',
        };
        try {
            const remote = await createShop(payload);
            if (remote?.id) savedEntry = { ...savedEntry, ...remote, source: 'community' };
        } catch {
            // Keep local copy even if backend is temporarily offline
            savedEntry.source = 'custom';
            const next = [savedEntry, ...customShops];
            setCustomShops(next);
            try { localStorage.setItem(customShopsKey, JSON.stringify(next)); } catch { /* ignore */ }
        }
        if (savedEntry.source === 'community') {
            setRefShops(prev => [savedEntry, ...prev]);
        }
        setNewShop({ name: '', owner: '', phone: '', location: '', category: 'Seeds' });
        setShowListModal(false);
        setActiveTab('shops');
        showNotice(`Added "${savedEntry.name}" to the shared agri shop directory.`, 'success');
    };

    const allShops = useMemo(() => {
        return [...customShops, ...osmShops, ...refShops];
    }, [customShops, osmShops, refShops]);

    const filteredShops = useMemo(() => {
        const q = filterText.trim().toLowerCase();
        return allShops.filter(shop => {
            if (activeTab === 'saved' && !savedIds.includes(shop.id)) return false;
            const matchesCat = selectedCategory === 'All' || (shop.categories || []).includes(selectedCategory);
            const matchesText = !q ||
                (shop.name || '').toLowerCase().includes(q) ||
                (shop.location || '').toLowerCase().includes(q) ||
                (shop.tags || []).some(tg => tg.toLowerCase().includes(q));
            return matchesCat && matchesText;
        });
    }, [allShops, activeTab, savedIds, selectedCategory, filterText]);

    const filteredProducts = useMemo(() => {
        const q = filterText.trim().toLowerCase();
        return products.filter(p => {
            const matchesCat = selectedCategory === 'All' || p.category === selectedCategory;
            const matchesText = !q || (p.name || '').toLowerCase().includes(q) || (p.category || '').toLowerCase().includes(q);
            return matchesCat && matchesText;
        });
    }, [products, selectedCategory, filterText]);

    const openDirections = (shop) => {
        setSelectedRouteShop(shop);
        setShowMap(true);
        setTimeout(() => {
            mapRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 50);
    };

    const openExternalDirections = (shop) => {
        const url = shop.mapsUrl
            ? shop.mapsUrl
            : (Number.isFinite(shop.lat) && Number.isFinite(shop.lon))
                ? `https://www.google.com/maps/dir/?api=1&destination=${shop.lat},${shop.lon}`
                : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${shop.name} ${shop.location || 'India'}`)}`;
        window.open(url, '_blank', 'noopener,noreferrer');
    };

    const openWhatsAppInquiry = (shop) => {
        const text = `Hello ${shop.name}, I found your shop on Smart Crop Doctor. Could you please share availability and current rates for seeds/fertilizers?`;
        const cleanNum = (shop.phone || '').replace(/[^\d]/g, '');
        const url = cleanNum.length >= 10
            ? `https://wa.me/${cleanNum.startsWith('91') ? cleanNum : `91${cleanNum.slice(-10)}`}?text=${encodeURIComponent(text)}`
            : `https://wa.me/?text=${encodeURIComponent(text)}`;
        window.open(url, '_blank', 'noopener,noreferrer');
    };

    const openMapsQuickSearch = (query) => {
        const q = locationLabel ? `${query} near ${locationLabel}` : `${query} near me`;
        window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`, '_blank', 'noopener,noreferrer');
    };

    const resetFilters = () => {
        setFilterText('');
        setSelectedCategory('All');
    };

    return (
        <div className="max-w-7xl mx-auto space-y-8 pb-28">
            {/* Hero Banner */}
            <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-gradient-to-br from-indigo-900 via-indigo-800 to-slate-900 rounded-[2.5rem] p-8 md:p-14 text-white overflow-hidden relative shadow-xl hover-lift animate-fade-up"
            >
                <div className="absolute -right-12 -top-12 w-72 h-72 bg-emerald-400/10 rounded-full blur-3xl pointer-events-none" />
                <div className="relative z-10 max-w-3xl space-y-6">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-2 px-3.5 py-1.5 bg-white/10 backdrop-blur-md rounded-full border border-white/15 text-[11px] font-black uppercase tracking-widest text-emerald-200">
                            <Radio size={12} className={(shopSource === 'google' || shopSource === 'live') ? 'animate-pulse text-emerald-400' : ''} />
                            {shopSource === 'google'
                                ? `Live · ${osmShops.length} Google Maps Shops`
                                : shopSource === 'live'
                                    ? `Live Nearby · ${osmShops.length} Shops`
                                    : 'Agri Input Directory'}
                        </span>
                        {locationLabel && (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white/10 rounded-full text-[11px] font-bold text-indigo-100">
                                <MapPin size={12} /> {locationLabel}
                            </span>
                        )}
                    </div>

                    <h1 className="text-4xl sm:text-5xl md:text-6xl font-black tracking-tighter leading-tight text-white">
                        {t('yourLocal')} <span className="text-amber-400">{t('agriHub')}.</span>
                    </h1>
                    <p className="text-sm sm:text-base font-medium text-indigo-100/90 max-w-2xl leading-relaxed">
                        Find real nearby seed, fertilizer, pesticide, and irrigation dealers using GPS or city search. Compare estimated input rates and get instant Google Maps directions.
                    </p>

                    <div className="flex flex-wrap gap-3">
                        <button
                            type="button"
                            onClick={handleFindNearest}
                            disabled={loadingNearby}
                            className="inline-flex items-center gap-2 px-6 py-3.5 bg-amber-400 hover:bg-amber-300 text-indigo-950 rounded-2xl font-black uppercase tracking-wider text-xs transition-all shadow-lg cursor-pointer disabled:opacity-70"
                        >
                            {loadingNearby ? <Loader2 size={15} className="animate-spin" /> : <Navigation size={15} />}
                            {t('findNearestShop') || 'Find Nearest Shop'}
                        </button>
                        <button
                            type="button"
                            onClick={() => navigate('/mandi')}
                            className="inline-flex items-center gap-2 px-6 py-3.5 bg-white/10 hover:bg-white/20 border border-white/20 text-white rounded-2xl font-black uppercase tracking-wider text-xs transition-all cursor-pointer"
                        >
                            <TrendingUp size={15} />
                            {t('priceTrends') || 'Mandi Price Trends'}
                        </button>
                        <button
                            type="button"
                            onClick={() => setShowListModal(true)}
                            className="inline-flex items-center gap-2 px-5 py-3.5 bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-300/30 text-emerald-100 rounded-2xl font-black uppercase tracking-wider text-xs transition-all cursor-pointer"
                        >
                            <Plus size={15} /> List Your Shop
                        </button>
                    </div>
                </div>
            </motion.div>

            {/* Quick Google Maps Shortcuts */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {[
                    { label: 'Fertilizer & Seed Shops', query: 'fertilizer and seed shop', icon: Store, cls: 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100' },
                    { label: 'Soil Testing Labs', query: 'soil testing laboratory', icon: FlaskConical, cls: 'bg-sky-50 text-sky-700 border-sky-200 hover:bg-sky-100' },
                    { label: 'Krishi Vigyan Kendra (KVK)', query: 'Krishi Vigyan Kendra', icon: Sprout, cls: 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100' },
                ].map(item => {
                    const QIcon = item.icon;
                    return (
                        <button
                            key={item.label}
                            type="button"
                            onClick={() => openMapsQuickSearch(item.query)}
                            className={`flex items-center justify-between gap-3 px-5 py-4 rounded-2xl border text-left font-black text-xs uppercase tracking-wider transition-all cursor-pointer ${item.cls}`}
                        >
                            <span className="flex items-center gap-3">
                                <QIcon size={18} />
                                {item.label}
                            </span>
                            <ExternalLink size={14} className="opacity-70 shrink-0" />
                        </button>
                    );
                })}
            </div>

            {/* Setup Notice when Google Places key is not set */}
            {!hasGoogleKey && (
                <div className="bg-amber-50 border border-amber-200 text-amber-900 px-5 py-3.5 rounded-2xl text-xs font-bold flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <span>
                        Add <code className="bg-amber-100 px-1.5 py-0.5 rounded font-mono text-[11px]">GOOGLE_PLACES_API_KEY</code> in <code className="bg-amber-100 px-1.5 py-0.5 rounded font-mono text-[11px]">server/.env</code> &amp; Render to load <strong>real Google Maps shop cards</strong> (ratings, phones &amp; Open/Closed status) for every village.
                    </span>
                    <button
                        type="button"
                        onClick={() => setShowMap(v => !v)}
                        className="px-3.5 py-1.5 rounded-xl bg-amber-200/70 hover:bg-amber-200 text-amber-950 font-black uppercase text-[10px] tracking-wider shrink-0 cursor-pointer"
                    >
                        {showMap ? 'Hide Live Map' : 'Show Live Map'}
                    </button>
                </div>
            )}

            {/* Permanent Interactive Live Map (Your Live Point + All Shops / Directions) */}
            <div ref={mapRef} className="bg-white rounded-[2rem] border border-slate-100 shadow-sm overflow-hidden">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-5 py-3.5 border-b border-slate-100">
                    <span className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-2 min-w-0">
                        {selectedRouteShop ? (
                            <>
                                <Navigation size={14} className="text-indigo-600 shrink-0" />
                                <span className="truncate">
                                    Directions to {selectedRouteShop.name}
                                    {selectedRouteShop.distance ? ` (${selectedRouteShop.distance})` : ''}
                                </span>
                            </>
                        ) : (
                            <>
                                <span className="w-2.5 h-2.5 rounded-full bg-blue-600 ring-4 ring-blue-100 shrink-0" />
                                <span className="truncate">
                                    Live Map: Your Point + {osmShops.length > 0 ? `${osmShops.length} Nearby Shops` : 'Agri Shops'}
                                    {locationLabel ? ` (${locationLabel})` : ''}
                                </span>
                            </>
                        )}
                    </span>

                    <div className="flex items-center gap-2 shrink-0">
                        {selectedRouteShop ? (
                            <>
                                <button
                                    type="button"
                                    onClick={() => openExternalDirections(selectedRouteShop)}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[10px] font-black uppercase tracking-wider cursor-pointer"
                                >
                                    <ExternalLink size={12} /> Open in Maps App
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setSelectedRouteShop(null)}
                                    className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-black uppercase tracking-wider cursor-pointer"
                                >
                                    All Shops
                                </button>
                            </>
                        ) : (
                            <button
                                type="button"
                                onClick={handleFindNearest}
                                disabled={loadingNearby}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 text-[10px] font-black uppercase tracking-wider cursor-pointer disabled:opacity-60"
                            >
                                <Navigation size={11} /> {coords ? 'Update My Point' : 'Show My Live Point'}
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => setShowMap(v => !v)}
                            className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-[10px] font-black uppercase tracking-wider cursor-pointer"
                        >
                            {showMap ? 'Hide' : 'Show Map'}
                        </button>
                    </div>
                </div>
                {showMap && (
                    <LiveShopsMap
                        userCoords={coords}
                        locationLabel={locationLabel}
                        shops={osmShops}
                        radiusKm={radiusKm}
                        radiusOptions={[0.5, 1, 5]}
                        onChangeRadius={(r) => {
                            setRadiusKm(r);
                            if (coords) fetchNearbyOsmShops(coords.lat, coords.lon, r, locationLabel);
                        }}
                        onSelectShop={openDirections}
                        onRequestLocation={handleFindNearest}
                        selectedShop={selectedRouteShop}
                        onClearRoute={() => setSelectedRouteShop(null)}
                        onOpenExternalDirections={openExternalDirections}
                    />
                )}
            </div>

            {/* Notification Banner */}
            <AnimatePresence>
                {notice && (
                    <motion.div
                        initial={{ opacity: 0, y: -8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -8 }}
                        className={`px-5 py-3 rounded-2xl border text-xs font-bold flex items-center justify-between gap-3 ${
                            notice.type === 'success'
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                : 'bg-sky-50 border-sky-200 text-sky-800'
                        }`}
                    >
                        <span className="flex items-center gap-2">
                            <CheckCircle2 size={15} className="shrink-0" /> {notice.msg}
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                            {locationLabel && (
                                <button
                                    type="button"
                                    onClick={() => openMapsQuickSearch('fertilizer seed pesticide shop')}
                                    className="underline font-black text-sky-900 cursor-pointer"
                                >
                                    Open Google Maps
                                </button>
                            )}
                            <button type="button" onClick={() => setNotice(null)} className="cursor-pointer">
                                <X size={14} />
                            </button>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* City Search + Radius Controls */}
            <div ref={resultsRef} className="bg-white p-4 rounded-3xl border border-slate-100 shadow-sm space-y-4">
                <form onSubmit={handleCitySearch} className="flex flex-col md:flex-row gap-3">
                    <div className="relative flex-1">
                        <Compass className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={18} />
                        <input
                            id="agri-city-search"
                            name="agriCitySearch"
                            type="text"
                            value={cityQuery}
                            onChange={(e) => setCityQuery(e.target.value)}
                            placeholder="Search village, mandal, or district (e.g., Guntur, Kadapa, Warangal)..."
                            className="w-full bg-slate-50 border border-slate-200 rounded-2xl pl-11 pr-4 py-3 text-sm font-bold text-slate-700 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
                        />
                    </div>
                    <div className="flex items-center gap-2">
                        <div className="flex items-center bg-slate-50 p-1 rounded-2xl border border-slate-200">
                            {RADIUS_OPTIONS.map(r => (
                                <button
                                    key={r}
                                    type="button"
                                    onClick={() => {
                                        setRadiusKm(r);
                                        if (coords) fetchNearbyOsmShops(coords.lat, coords.lon, r, locationLabel);
                                    }}
                                    className={`px-3 py-2 rounded-xl text-[11px] font-black transition-all cursor-pointer ${
                                        radiusKm === r ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                                    }`}
                                >
                                    {formatRadiusLabel(r)}
                                </button>
                            ))}
                        </div>
                        <button
                            type="submit"
                            disabled={loadingNearby}
                            className="px-5 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl text-xs font-black uppercase tracking-wider cursor-pointer disabled:opacity-60"
                        >
                            {loadingNearby ? 'Searching...' : 'Find'}
                        </button>
                    </div>
                </form>

                {/* Tabs + Filter Input */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-2 border-t border-slate-100">
                    <div className="flex flex-wrap items-center gap-1.5">
                        {[
                            { id: 'shops', label: `All Shops (${allShops.length})` },
                            { id: 'saved', label: `Saved (${savedIds.length})`, icon: Bookmark },
                            { id: 'products', label: `Input Price Guide (${products.length})`, icon: Calculator },
                        ].map(tab => {
                            const TabIcon = tab.icon;
                            const active = activeTab === tab.id;
                            return (
                                <button
                                    key={tab.id}
                                    type="button"
                                    onClick={() => setActiveTab(tab.id)}
                                    className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
                                        active
                                            ? 'bg-slate-900 text-white shadow-sm'
                                            : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'
                                    }`}
                                >
                                    {TabIcon && <TabIcon size={13} />}
                                    {tab.label}
                                </button>
                            );
                        })}
                    </div>

                    <div className="relative w-full lg:w-64">
                        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={15} />
                        <input
                            id="agri-filter-text"
                            name="agriFilterText"
                            type="text"
                            value={filterText}
                            onChange={(e) => setFilterText(e.target.value)}
                            placeholder={activeTab === 'products' ? 'Filter products...' : 'Filter shop name or area...'}
                            className="w-full bg-slate-50 border border-slate-200 rounded-2xl pl-9 pr-4 py-2 text-xs font-bold text-slate-700 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500"
                        />
                    </div>
                </div>

                {/* Category Pills */}
                <div className="flex flex-wrap items-center gap-2">
                    {CATEGORY_OPTIONS.map(cat => (
                        <button
                            key={cat}
                            type="button"
                            onClick={() => setSelectedCategory(cat)}
                            className={`px-3.5 py-1.5 rounded-full text-[11px] font-black uppercase tracking-wider border transition-all cursor-pointer ${
                                selectedCategory === cat
                                    ? 'bg-indigo-600 text-white border-indigo-600'
                                    : 'bg-white text-slate-600 border-slate-200 hover:border-indigo-300'
                            }`}
                        >
                            {cat}
                        </button>
                    ))}
                    {(filterText || selectedCategory !== 'All') && (
                        <button
                            type="button"
                            onClick={resetFilters}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-black uppercase tracking-wider text-slate-500 hover:text-indigo-700 cursor-pointer"
                        >
                            <RotateCcw size={12} /> Reset
                        </button>
                    )}
                </div>
            </div>

            {/* Content Grid */}
            {activeTab === 'products' ? (
                <div className="space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-1">
                        <div>
                            <h2 className="text-2xl font-black text-slate-900">Common Input Price Guide</h2>
                            <p className="text-xs font-bold text-slate-400">
                                Approximate MRP reference rates — confirm live stock & local pricing with the shop directly.
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => navigate('/fertilizer')}
                            className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl text-xs font-black uppercase tracking-wider cursor-pointer shrink-0"
                        >
                            <Calculator size={14} /> Open Fertilizer Calculator
                        </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                        {filteredProducts.map((p, i) => (
                            <motion.div
                                key={`${p.name}_${i}`}
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: Math.min(i * 0.03, 0.25) }}
                                className="bg-white p-6 rounded-[2rem] border border-slate-100 shadow-sm hover:shadow-xl transition-all flex flex-col justify-between"
                            >
                                <div>
                                    <div className="flex items-center justify-between mb-4">
                                        <div className={`w-14 h-14 rounded-2xl bg-gradient-to-br ${p.color || 'from-emerald-500 to-green-600'} flex items-center justify-center text-2xl shadow-md`}>
                                            <span className="notranslate" translate="no">{p.img}</span>
                                        </div>
                                        <span className="text-[9px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                                            EST. MRP
                                        </span>
                                    </div>
                                    <p className="text-[10px] font-black uppercase tracking-wider text-indigo-600 mb-1">{p.category}</p>
                                    <h3 className="text-base font-black text-slate-900 leading-snug">{p.name}</h3>
                                    <p className="text-xs font-bold text-slate-400 mt-1">{p.unit}</p>
                                </div>

                                <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between gap-2">
                                    <div>
                                        <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">{p.note}</p>
                                        <p className="text-xl font-black text-slate-900">{p.price}</p>
                                    </div>
                                    {p.category === 'Fertilizers' && (
                                        <button
                                            type="button"
                                            onClick={() => navigate('/fertilizer')}
                                            className="p-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 cursor-pointer"
                                            title="Calculate bags needed"
                                            aria-label="Calculate bags needed"
                                        >
                                            <Calculator size={16} />
                                        </button>
                                    )}
                                </div>
                            </motion.div>
                        ))}
                    </div>
                </div>
            ) : loadingNearby ? (
                <div className="flex flex-col items-center justify-center py-20 gap-3 bg-white rounded-[2rem] border border-slate-100">
                    <Loader2 className="w-10 h-10 text-indigo-600 animate-spin" />
                    <p className="text-xs font-black uppercase tracking-widest text-slate-400">
                        Searching nearby agri shops within {radiusKm} km...
                    </p>
                </div>
            ) : filteredShops.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {filteredShops.map((shop, i) => {
                    const isSaved = savedIds.includes(shop.id);
                    const isGoogle = shop.source === 'google';
                    const isLive = shop.source === 'live';
                    const isCommunity = shop.source === 'community';
                    const isCustom = shop.source === 'custom';
                    return (
                        <motion.div
                            key={shop.id}
                            initial={{ opacity: 0, y: 12 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: Math.min(i * 0.025, 0.25) }}
                            className="bg-white rounded-[2rem] p-6 border border-slate-100 shadow-sm hover:shadow-xl transition-all flex flex-col justify-between"
                        >
                            <div className="space-y-4">
                                <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0">
                                        <span
                                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider mb-2 border ${
                                                isGoogle
                                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                                    : isLive
                                                        ? 'bg-teal-50 text-teal-700 border-teal-200'
                                                        : (isCommunity || isCustom)
                                                            ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                                            : 'bg-slate-100 text-slate-500 border-slate-200'
                                            }`}
                                        >
                                            {(isGoogle || isLive) ? <Radio size={10} className="animate-pulse" /> : <Layers size={10} />}
                                            {isGoogle ? 'Live · Google' : isLive ? 'Nearby · OSM' : isCommunity ? 'Community' : isCustom ? 'Added By You' : 'Sample · Ref'}
                                        </span>
                                        {shop.status && (
                                            <span className={`ml-1.5 inline-block px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider ${
                                                shop.status === 'Open Now' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-50 text-red-600'
                                            }`}>
                                                {shop.status}
                                            </span>
                                        )}
                                            <h3 className="text-lg font-black text-slate-900 leading-snug">{shop.name}</h3>
                                            <p className="text-xs font-bold text-slate-400 flex items-center gap-1 mt-1">
                                                <MapPin size={12} className="shrink-0" />
                                                <span className="truncate">{shop.location || 'India'}</span>
                                            </p>
                                        </div>

                                        <button
                                            type="button"
                                            onClick={() => toggleSaveShop(shop.id)}
                                            aria-label={isSaved ? 'Remove saved shop' : 'Save shop'}
                                            className={`p-2 rounded-xl border transition-all shrink-0 cursor-pointer ${
                                                isSaved
                                                    ? 'bg-amber-50 border-amber-200 text-amber-500'
                                                    : 'bg-slate-50 border-slate-100 text-slate-400 hover:text-amber-500'
                                            }`}
                                        >
                                            <Bookmark size={16} className={isSaved ? 'fill-amber-400' : ''} />
                                        </button>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-slate-500">
                                        {shop.distance && (
                                            <span className="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-100 text-slate-700 font-black">
                                                {shop.distance}
                                            </span>
                                        )}
                                        {shop.rating && (
                                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 text-amber-700 font-black">
                                                <Star size={11} className="fill-amber-500 text-amber-500" /> {shop.rating}
                                                {shop.reviewCount > 0 && <span className="text-amber-600/80 font-bold">({shop.reviewCount})</span>}
                                            </span>
                                        )}
                                        {shop.owner && <span className="truncate">{shop.owner}</span>}
                                    </div>

                                    {shop.openingHours && (
                                        <p className="text-[11px] font-bold text-emerald-700">Hours: {shop.openingHours}</p>
                                    )}

                                    <div className="flex flex-wrap gap-1.5">
                                        {(shop.tags || []).slice(0, 3).map(tag => (
                                            <span key={tag} className="bg-slate-50 text-slate-600 px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider">
                                                {tag}
                                            </span>
                                        ))}
                                    </div>
                                </div>

                                <div className="mt-5 pt-4 border-t border-slate-100 grid grid-cols-3 gap-2">
                                    <button
                                        type="button"
                                        onClick={() => openDirections(shop)}
                                        className="flex items-center justify-center gap-1 py-2.5 px-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[10px] font-black uppercase cursor-pointer"
                                    >
                                        <Navigation size={12} /> Route
                                    </button>
                                    {shop.phone ? (
                                        <a
                                            href={`tel:${shop.phone}`}
                                            className="flex items-center justify-center gap-1 py-2.5 px-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-[10px] font-black uppercase"
                                        >
                                            <Phone size={12} /> Call
                                        </a>
                                    ) : (
                                        <button
                                            type="button"
                                            onClick={() => openMapsQuickSearch(shop.name)}
                                            className="flex items-center justify-center gap-1 py-2.5 px-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-black uppercase cursor-pointer"
                                        >
                                            <ExternalLink size={12} /> Maps
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => openWhatsAppInquiry(shop)}
                                        className="flex items-center justify-center gap-1 py-2.5 px-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[10px] font-black uppercase cursor-pointer"
                                    >
                                        <Share2 size={12} /> Inquire
                                    </button>
                                </div>
                            </motion.div>
                        );
                    })}
                </div>
            ) : (
                <div className="text-center py-16 bg-white rounded-[2rem] border border-dashed border-slate-200 space-y-3">
                    <p className="text-slate-500 font-bold text-sm">
                        {activeTab === 'saved'
                            ? 'No saved shops yet. Tap the bookmark icon on any shop card to save it here.'
                            : 'No shops match your current filter.'}
                    </p>
                    <button
                        type="button"
                        onClick={() => { resetFilters(); if (activeTab === 'saved') setActiveTab('shops'); }}
                        className="px-5 py-2.5 rounded-2xl bg-indigo-600 text-white text-xs font-black uppercase tracking-wider cursor-pointer"
                    >
                        Show All Shops
                    </button>
                </div>
            )}

            {/* List Your Shop Modal */}
            <AnimatePresence>
                {showListModal && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
                        onClick={() => setShowListModal(false)}
                    >
                        <motion.div
                            initial={{ scale: 0.95, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.95, opacity: 0 }}
                            onClick={(e) => e.stopPropagation()}
                            className="bg-white rounded-[2rem] p-7 w-full max-w-md shadow-2xl space-y-5"
                        >
                            <div className="flex items-center justify-between">
                                <div>
                                    <h3 className="text-xl font-black text-slate-900">List Your Agri Shop</h3>
                                    <p className="text-xs font-bold text-slate-400">Saved in your browser directory instantly</p>
                                </div>
                                <button type="button" onClick={() => setShowListModal(false)} className="p-2 rounded-xl hover:bg-slate-100 cursor-pointer">
                                    <X size={18} />
                                </button>
                            </div>

                            <form onSubmit={handleAddCustomShop} className="space-y-3">
                                <input
                                    id="shop-name"
                                    name="shopName"
                                    required
                                    value={newShop.name}
                                    onChange={(e) => setNewShop(s => ({ ...s, name: e.target.value }))}
                                    placeholder="Shop name *"
                                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm font-bold outline-none focus:border-indigo-500"
                                />
                                <input
                                    id="shop-owner"
                                    name="shopOwner"
                                    value={newShop.owner}
                                    onChange={(e) => setNewShop(s => ({ ...s, owner: e.target.value }))}
                                    placeholder="Owner name"
                                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm font-bold outline-none focus:border-indigo-500"
                                />
                                <input
                                    id="shop-phone"
                                    name="shopPhone"
                                    value={newShop.phone}
                                    onChange={(e) => setNewShop(s => ({ ...s, phone: e.target.value }))}
                                    placeholder="Phone number"
                                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm font-bold outline-none focus:border-indigo-500"
                                />
                                <input
                                    id="shop-location"
                                    name="shopLocation"
                                    required
                                    value={newShop.location}
                                    onChange={(e) => setNewShop(s => ({ ...s, location: e.target.value }))}
                                    placeholder="Address / Village / District *"
                                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm font-bold outline-none focus:border-indigo-500"
                                />
                                <select
                                    id="shop-category"
                                    name="shopCategory"
                                    value={newShop.category}
                                    onChange={(e) => setNewShop(s => ({ ...s, category: e.target.value }))}
                                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm font-bold outline-none focus:border-indigo-500"
                                >
                                    {CATEGORY_OPTIONS.filter(c => c !== 'All').map(c => (
                                        <option key={c} value={c}>{c}</option>
                                    ))}
                                </select>
                                <div className="flex gap-2 pt-2">
                                    <button
                                        type="submit"
                                        className="flex-1 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer"
                                    >
                                        Save Shop
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => navigate('/community')}
                                        className="px-4 py-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-xl text-xs font-black uppercase inline-flex items-center gap-1 cursor-pointer"
                                    >
                                        <MessageSquare size={14} /> Post in Community
                                    </button>
                                </div>
                            </form>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
};

export default AgriShops;
