import React, { useState, useEffect } from 'react';
import { User, MapPin, Sprout, Printer, CheckCircle2, Globe, Save, Mail } from 'lucide-react';
import { updateProfile } from 'firebase/auth';
import { useAuth } from '../services/AuthContext';
import { useLanguage } from '../services/LanguageContext';
import { getHistory } from '../services/api';

const LANG_OPTIONS = [
    { code: 'en', label: 'English' },
    { code: 'hi', label: 'हिंदी' },
    { code: 'te', label: 'తెలుగు' },
    { code: 'kn', label: 'ಕನ್ನಡ' },
    { code: 'ta', label: 'தமிழ்' },
    { code: 'ml', label: 'മലയാളം' },
];

const Profile = () => {
    const { user } = useAuth();
    const { lang, setLang } = useLanguage();
    const uid = user?.uid || 'guest';
    const profileKey = `farmer_profile_${uid}`;

    const readStoredProfile = () => {
        try {
            const raw = localStorage.getItem(profileKey);
            return raw ? JSON.parse(raw) : {};
        } catch {
            return {};
        }
    };

    const [name, setName] = useState(() => readStoredProfile().name || user?.displayName || '');
    const [village, setVillage] = useState(() => readStoredProfile().village || '');
    const [farmSize, setFarmSize] = useState(() => readStoredProfile().farmSize || '');
    const [primaryCrops, setPrimaryCrops] = useState(() => readStoredProfile().primaryCrops || '');
    const [savedMsg, setSavedMsg] = useState('');
    const [stats, setStats] = useState({ scans: 0, healthy: 0, cycles: 0, netProfit: 0, fertPlans: 0 });

    useEffect(() => {
        const timer = setTimeout(() => {
            try {
                const raw = localStorage.getItem(profileKey);
                if (raw) {
                    const p = JSON.parse(raw);
                    if (p.name) setName(p.name);
                    if (p.village) setVillage(p.village);
                    if (p.farmSize) setFarmSize(p.farmSize);
                    if (p.primaryCrops) setPrimaryCrops(p.primaryCrops);
                } else if (user?.displayName) {
                    setName(user.displayName);
                }
            } catch { /* ignore */ }
        }, 0);
        return () => clearTimeout(timer);
    }, [profileKey, user?.displayName]);

    useEffect(() => {
        let mounted = true;
        const loadSummary = async () => {
            let scans = [];
            try {
                const local = JSON.parse(localStorage.getItem(`local_crop_scans_${uid}`) || '[]');
                if (Array.isArray(local)) scans = local;
            } catch { /* ignore */ }

            if (user?.uid) {
                try {
                    const cloud = await getHistory(user.uid);
                    if (Array.isArray(cloud) && cloud.length > 0) {
                        const map = new Map();
                        [...cloud, ...scans].forEach(s => map.set(String(s.id || `${s.crop}_${s.timestamp}`), s));
                        scans = Array.from(map.values());
                    }
                } catch { /* ignore */ }
            }

            let cycles = [];
            let fertPlans = [];
            try { cycles = JSON.parse(localStorage.getItem(`profit_cycles_${uid}`) || '[]'); } catch { /* ignore */ }
            try { fertPlans = JSON.parse(localStorage.getItem(`fertilizer_plans_${uid}`) || '[]'); } catch { /* ignore */ }

            if (!mounted) return;
            const healthy = scans.filter(s => s.disease === 'Healthy' || s.severity === 'None').length;
            const netProfit = Array.isArray(cycles)
                ? cycles.reduce((sum, c) => sum + (Number(c.netProfit) || 0), 0)
                : 0;
            setStats({
                scans: scans.length,
                healthy,
                cycles: Array.isArray(cycles) ? cycles.length : 0,
                netProfit,
                fertPlans: Array.isArray(fertPlans) ? fertPlans.length : 0,
            });
        };
        loadSummary();
        return () => { mounted = false; };
    }, [uid, user?.uid]);

    const handleSave = async (e) => {
        e.preventDefault();
        const trimmedName = name.trim();
        const payload = {
            name: trimmedName,
            village: village.trim(),
            farmSize: farmSize.trim(),
            primaryCrops: primaryCrops.trim(),
            updatedAt: new Date().toISOString(),
        };
        try { localStorage.setItem(profileKey, JSON.stringify(payload)); } catch { /* ignore */ }

        if (user && trimmedName && user.displayName !== trimmedName) {
            try {
                await updateProfile(user, { displayName: trimmedName });
            } catch { /* ignore if restricted */ }
        }
        setSavedMsg('Profile saved successfully!');
        setTimeout(() => setSavedMsg(''), 3000);
    };

    const handlePrintReport = () => {
        window.print();
    };

    return (
        <div className="max-w-4xl mx-auto space-y-6 pb-24">
            <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h1 className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight">Farmer Profile</h1>
                    <p className="text-xs font-bold uppercase tracking-widest text-slate-400 mt-1">
                        Personal details, preferences & printable seasonal report
                    </p>
                </div>
                <button
                    type="button"
                    onClick={handlePrintReport}
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-slate-900 hover:bg-emerald-600 text-white text-xs font-black uppercase tracking-wider shadow-md cursor-pointer transition-colors print:hidden"
                >
                    <Printer size={16} /> Export Farm Summary PDF
                </button>
            </header>

            {/* Farm Snapshot Summary (included in PDF print) */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-5">
                    <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Total Scans</p>
                    <p className="text-2xl font-black text-slate-900 mt-1">{stats.scans}</p>
                </div>
                <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-5">
                    <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Healthy Crops</p>
                    <p className="text-2xl font-black text-emerald-600 mt-1">{stats.healthy}</p>
                </div>
                <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-5">
                    <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Profit Cycles</p>
                    <p className="text-2xl font-black text-slate-900 mt-1">{stats.cycles}</p>
                </div>
                <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-5">
                    <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Cumulative Net</p>
                    <p className={`text-2xl font-black mt-1 ${stats.netProfit >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                        ₹{Math.round(stats.netProfit).toLocaleString('en-IN')}
                    </p>
                </div>
            </div>

            {/* Profile Form */}
            <form onSubmit={handleSave} className="bg-white rounded-[2rem] border border-slate-100 shadow-sm p-6 sm:p-8 space-y-5">
                <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
                    <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-black text-lg">
                        {(name || user?.email || 'F').charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                        <p className="text-base font-black text-slate-900 truncate">{name || 'Farmer'}</p>
                        <p className="text-xs font-semibold text-slate-500 flex items-center gap-1 truncate">
                            <Mail size={12} /> {user?.email || user?.phoneNumber || 'Registered account'}
                        </p>
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <label className="space-y-1.5">
                        <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1">
                            <User size={12} /> Full Name
                        </span>
                        <input
                            type="text"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="Your name"
                            className="w-full bg-slate-50 focus:bg-white border border-slate-200 focus:border-emerald-500 rounded-2xl px-4 py-3 text-sm font-bold text-slate-800 focus:outline-none"
                        />
                    </label>
                    <label className="space-y-1.5">
                        <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1">
                            <MapPin size={12} /> Village / District / State
                        </span>
                        <input
                            type="text"
                            value={village}
                            onChange={(e) => setVillage(e.target.value)}
                            placeholder="e.g. Guntur, Andhra Pradesh"
                            className="w-full bg-slate-50 focus:bg-white border border-slate-200 focus:border-emerald-500 rounded-2xl px-4 py-3 text-sm font-bold text-slate-800 focus:outline-none"
                        />
                    </label>
                    <label className="space-y-1.5">
                        <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1">
                            <Sprout size={12} /> Primary Crops
                        </span>
                        <input
                            type="text"
                            value={primaryCrops}
                            onChange={(e) => setPrimaryCrops(e.target.value)}
                            placeholder="e.g. Paddy, Tomato, Chilli"
                            className="w-full bg-slate-50 focus:bg-white border border-slate-200 focus:border-emerald-500 rounded-2xl px-4 py-3 text-sm font-bold text-slate-800 focus:outline-none"
                        />
                    </label>
                    <label className="space-y-1.5">
                        <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                            Farm Size (Acres)
                        </span>
                        <input
                            type="number"
                            min="0"
                            step="0.1"
                            value={farmSize}
                            onChange={(e) => setFarmSize(e.target.value)}
                            placeholder="e.g. 5"
                            className="w-full bg-slate-50 focus:bg-white border border-slate-200 focus:border-emerald-500 rounded-2xl px-4 py-3 text-sm font-bold text-slate-800 focus:outline-none"
                        />
                    </label>
                </div>

                <div className="space-y-2 print:hidden">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1">
                        <Globe size={12} /> Preferred Language
                    </span>
                    <div className="flex flex-wrap gap-2">
                        {LANG_OPTIONS.map(l => (
                            <button
                                key={l.code}
                                type="button"
                                onClick={() => setLang(l.code)}
                                className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                                    lang === l.code
                                        ? 'bg-emerald-600 text-white border-emerald-600'
                                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-emerald-400'
                                }`}
                            >
                                {l.label}
                            </button>
                        ))}
                    </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 print:hidden">
                    {savedMsg ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-600">
                            <CheckCircle2 size={15} /> {savedMsg}
                        </span>
                    ) : <span />}
                    <button
                        type="submit"
                        className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase tracking-wider shadow-md cursor-pointer transition-colors"
                    >
                        <Save size={15} /> Save Profile
                    </button>
                </div>
            </form>
        </div>
    );
};

export default Profile;
