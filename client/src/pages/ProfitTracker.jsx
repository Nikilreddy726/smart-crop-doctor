import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useLocation, useNavigate } from 'react-router-dom';
import {
    TrendingUp, TrendingDown, DollarSign, Wallet, BarChart3, PieChart,
    Sparkles, X, Plus, Trash2, Save, Download, Share2, Printer,
    RefreshCw, Loader2, Calculator, RotateCcw, Store, Layers, CheckCircle2,
    Landmark, Cloud, ShieldCheck, AlertTriangle
} from 'lucide-react';
import {
    Chart as ChartJS,
    ArcElement,
    CategoryScale,
    LinearScale,
    BarElement,
    Tooltip,
    Legend,
} from 'chart.js';
import { Doughnut, Bar } from 'react-chartjs-2';
import { useLanguage } from '../services/LanguageContext';
import { useAuth } from '../services/AuthContext';
import { getMandiPrices, getProfitCycles, saveProfitCycle, deleteProfitCycle } from '../services/api';
import CustomDropdown from '../components/CustomDropdown';

ChartJS.register(ArcElement, CategoryScale, LinearScale, BarElement, Tooltip, Legend);

const DEFAULT_EXPENSES = [
    { id: 'seeds', label: 'Seeds & Planting', amount: '', color: '#059669' },
    { id: 'fertilizers', label: 'Fertilizers', amount: '', color: '#0284c7' },
    { id: 'pesticides', label: 'Pesticides & Bio-Inputs', amount: '', color: '#d97706' },
    { id: 'labor', label: 'Labor & Harvesting', amount: '', color: '#7c3aed' },
    { id: 'irrigation', label: 'Irrigation & Power', amount: '', color: '#0891b2' },
    { id: 'machinery', label: 'Tractor / Machinery', amount: '', color: '#dc2626' },
    { id: 'transport', label: 'Transport & Bags', amount: '', color: '#4f46e5' },
    { id: 'rent', label: 'Land Rent / Misc', amount: '', color: '#64748b' },
];

const SEASONS = ['Kharif', 'Rabi', 'Zaid'];

// Reference Govt. MSP (Rs / Quintal, 2024-25 Kharif/Rabi indicative benchmarks)
const MSP_MAP = {
    paddy: 2300,
    rice: 2300,
    wheat: 2425,
    maize: 2225,
    cotton: 7121,
    groundnut: 6783,
    soyabean: 4892,
    soybean: 4892,
    tur: 7550,
    arhar: 7550,
    moong: 8682,
    urad: 7400,
    chana: 5650,
    chickpea: 5650,
    mustard: 5950,
    bajra: 2625,
    ragi: 4290,
    jowar: 3371,
    sunflower: 7280,
};

const getMspForCrop = (name = '') => {
    const lower = name.trim().toLowerCase();
    if (!lower) return null;
    for (const [key, val] of Object.entries(MSP_MAP)) {
        if (lower.includes(key)) return val;
    }
    return null;
};

const CROP_PRESETS = [
    {
        id: 'paddy',
        label: 'Paddy (1 Ac)',
        cropName: 'Paddy',
        season: 'Kharif',
        area: '1',
        yieldAmount: '25',
        marketPrice: '2300',
        costs: { seeds: '1500', fertilizers: '4500', pesticides: '2500', labor: '9000', irrigation: '2000', machinery: '4000', transport: '1500', rent: '0' },
    },
    {
        id: 'tomato',
        label: 'Tomato (1 Ac)',
        cropName: 'Tomato',
        season: 'Rabi',
        area: '1',
        yieldAmount: '80',
        marketPrice: '1800',
        costs: { seeds: '4500', fertilizers: '9000', pesticides: '7500', labor: '18000', irrigation: '4000', machinery: '5000', transport: '6000', rent: '0' },
    },
    {
        id: 'cotton',
        label: 'Cotton (1 Ac)',
        cropName: 'Cotton',
        season: 'Kharif',
        area: '1',
        yieldAmount: '10',
        marketPrice: '7121',
        costs: { seeds: '2200', fertilizers: '5500', pesticides: '6000', labor: '11000', irrigation: '2500', machinery: '4500', transport: '1500', rent: '0' },
    },
    {
        id: 'groundnut',
        label: 'Groundnut (1 Ac)',
        cropName: 'Groundnut',
        season: 'Kharif',
        area: '1',
        yieldAmount: '9',
        marketPrice: '6783',
        costs: { seeds: '6500', fertilizers: '3500', pesticides: '2500', labor: '8500', irrigation: '2000', machinery: '4000', transport: '1200', rent: '0' },
    },
    {
        id: 'wheat',
        label: 'Wheat (1 Ac)',
        cropName: 'Wheat',
        season: 'Rabi',
        area: '1',
        yieldAmount: '18',
        marketPrice: '2425',
        costs: { seeds: '1800', fertilizers: '4000', pesticides: '1800', labor: '5500', irrigation: '2200', machinery: '4500', transport: '1200', rent: '0' },
    },
];

const formatINR = (num) => {
    const val = Number(num) || 0;
    const sign = val < 0 ? '-' : '';
    return `${sign}₹${Math.abs(Math.round(val)).toLocaleString('en-IN')}`;
};

const FinancialTracker = () => {
    const { t } = useLanguage();
    const { user } = useAuth();
    const location = useLocation();
    const navigate = useNavigate();

    const uid = user?.uid || 'guest';
    const cyclesKey = `profit_cycles_${uid}`;
    const prefill = location.state?.prefill || null;

    const [activeTab, setActiveTab] = useState('calculator'); // calculator | saved
    const [cropName, setCropName] = useState(() => prefill?.crop || '');
    const [season, setSeason] = useState('Kharif');
    const [area, setArea] = useState('1');
    const [areaUnit, setAreaUnit] = useState('Acres'); // Acres | Hectares
    const [expenses, setExpenses] = useState(DEFAULT_EXPENSES);
    const [customLabel, setCustomLabel] = useState('');
    const [customAmount, setCustomAmount] = useState('');
    const [yieldAmount, setYieldAmount] = useState('');
    const [marketPrice, setMarketPrice] = useState(() =>
        prefill?.marketPrice ? String(Math.round(Number(prefill.marketPrice))) : ''
    );
    const [scenarioPct, setScenarioPct] = useState(0); // -30 to +40
    const [prefillBanner, setPrefillBanner] = useState(() => (prefill?.crop ? prefill : null));
    const [editingCycleId, setEditingCycleId] = useState(null);
    const [fetchingMandi, setFetchingMandi] = useState(false);
    const [mandiMatch, setMandiMatch] = useState(null);
    const [toast, setToast] = useState(null);
    const [cloudSynced, setCloudSynced] = useState(false);

    // Optional KCC / Crop Loan Interest Tracker
    const [useLoan, setUseLoan] = useState(false);
    const [loanAmount, setLoanAmount] = useState('');
    const [loanRate, setLoanRate] = useState('4'); // KCC subsidized effective rate ~4%/yr
    const [loanMonths, setLoanMonths] = useState('6');

    const [savedCycles, setSavedCycles] = useState(() => {
        try {
            const raw = localStorage.getItem(cyclesKey);
            return raw ? JSON.parse(raw) : [];
        } catch {
            return [];
        }
    });

    useEffect(() => {
        let local = [];
        try {
            const raw = localStorage.getItem(cyclesKey);
            local = raw ? JSON.parse(raw) : [];
            setSavedCycles(local);
        } catch {
            setSavedCycles([]);
        }
        if (uid && uid !== 'guest') {
            getProfitCycles(uid)
                .then((remote) => {
                    if (Array.isArray(remote) && remote.length > 0) {
                        const byId = new Map();
                        [...remote, ...local].forEach(c => {
                            if (c?.id && !byId.has(c.id)) byId.set(c.id, c);
                        });
                        const merged = Array.from(byId.values())
                            .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
                        setSavedCycles(merged);
                        try { localStorage.setItem(cyclesKey, JSON.stringify(merged)); } catch { /* ignore */ }
                    }
                    setCloudSynced(true);
                })
                .catch(() => setCloudSynced(false));
        } else {
            setCloudSynced(false);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [uid]);

    const showToast = (msg, type = 'success') => {
        setToast({ msg, type });
        setTimeout(() => setToast(null), 4000);
    };

    const persistCycles = (next) => {
        setSavedCycles(next);
        try {
            localStorage.setItem(cyclesKey, JSON.stringify(next));
        } catch {
            // ignore quota errors
        }
    };

    const updateExpense = (id, val) => {
        setExpenses(prev => prev.map(item => (item.id === id ? { ...item, amount: val } : item)));
    };

    const addCustomExpense = () => {
        const label = customLabel.trim();
        const amt = parseFloat(customAmount);
        if (!label || !Number.isFinite(amt) || amt <= 0) return;
        const palette = ['#ec4899', '#14b8a6', '#f97316', '#6366f1', '#84cc16'];
        const color = palette[expenses.length % palette.length];
        setExpenses(prev => [
            ...prev,
            { id: `custom_${Date.now()}`, label, amount: String(amt), color, isCustom: true },
        ]);
        setCustomLabel('');
        setCustomAmount('');
    };

    const removeExpense = (id) => {
        setExpenses(prev => prev.filter(item => item.id !== id));
    };

    const handleFetchMandiPrice = async () => {
        const q = cropName.trim().toLowerCase();
        if (!q) {
            showToast('Enter a crop name first (e.g., Paddy, Tomato, Cotton).', 'info');
            return;
        }
        setFetchingMandi(true);
        setMandiMatch(null);
        try {
            const res = await getMandiPrices(true, false);
            const list = Array.isArray(res) ? res : (res?.records || []);
            const matches = list.filter(r => (r.commodity || '').toLowerCase().includes(q) && Number(r.modal_price) > 0);
            if (matches.length === 0) {
                showToast(`No mandi rate found for "${cropName}".`, 'info');
                return;
            }
            const liveMatches = matches.filter(m => m.source === 'live');
            const pool = liveMatches.length > 0 ? liveMatches : matches;
            const avg = Math.round(pool.reduce((s, r) => s + Number(r.modal_price), 0) / pool.length);
            const best = [...pool].sort((a, b) => Number(b.modal_price) - Number(a.modal_price))[0];
            setMarketPrice(String(avg));
            setMandiMatch({
                avg,
                count: pool.length,
                source: liveMatches.length > 0 ? 'live' : 'reference',
                bestMarket: best.market,
                bestPrice: Math.round(Number(best.modal_price)),
            });
            showToast(`Applied ${formatINR(avg)}/quintal (${pool.length} markets).`, 'success');
        } catch {
            showToast('Could not fetch live mandi rates right now.', 'info');
        } finally {
            setFetchingMandi(false);
        }
    };

    const applyPreset = (preset) => {
        setCropName(preset.cropName);
        setSeason(preset.season);
        setArea(preset.area);
        setAreaUnit('Acres');
        setYieldAmount(preset.yieldAmount);
        setMarketPrice(preset.marketPrice);
        setScenarioPct(0);
        setExpenses(DEFAULT_EXPENSES.map(item => ({
            ...item,
            amount: preset.costs[item.id] ?? '',
        })));
        setMandiMatch(null);
        showToast(`Loaded "${preset.label}" baseline estimate. Adjust any field!`, 'info');
    };

    // Real-time financial metrics (including optional KCC loan interest & MSP comparison)
    const metrics = useMemo(() => {
        const baseCost = expenses.reduce((sum, item) => sum + (parseFloat(item.amount) || 0), 0);
        const principal = useLoan ? (parseFloat(loanAmount) || 0) : 0;
        const rate = useLoan ? (parseFloat(loanRate) || 0) : 0;
        const months = useLoan ? (parseFloat(loanMonths) || 0) : 0;
        const loanInterest = useLoan ? Math.round((principal * rate * (months / 12)) / 100) : 0;
        const totalCost = baseCost + loanInterest;

        const yieldNum = parseFloat(yieldAmount) || 0;
        const basePrice = parseFloat(marketPrice) || 0;
        const effectivePrice = basePrice * (1 + scenarioPct / 100);
        const revenue = yieldNum * effectivePrice;
        const netProfit = revenue - totalCost;
        const cashAfterLoan = useLoan ? revenue - (principal + loanInterest) : netProfit;
        const roi = totalCost > 0 ? (netProfit / totalCost) * 100 : 0;
        const margin = revenue > 0 ? (netProfit / revenue) * 100 : 0;
        const breakEvenPrice = yieldNum > 0 ? totalCost / yieldNum : 0;
        const areaNum = Math.max(parseFloat(area) || 1, 0.01);
        const costPerUnit = totalCost / areaNum;
        const profitPerUnit = netProfit / areaNum;
        const msp = getMspForCrop(cropName);
        const mspDiff = (msp && effectivePrice > 0) ? Math.round(effectivePrice - msp) : null;
        const hasData = totalCost > 0 || revenue > 0;
        return {
            baseCost,
            loanPrincipal: principal,
            loanInterest,
            totalCost,
            yieldNum,
            basePrice,
            effectivePrice,
            revenue,
            netProfit,
            cashAfterLoan,
            roi,
            margin,
            breakEvenPrice,
            costPerUnit,
            profitPerUnit,
            msp,
            mspDiff,
            isProfit: netProfit >= 0,
            hasData,
        };
    }, [expenses, useLoan, loanAmount, loanRate, loanMonths, yieldAmount, marketPrice, scenarioPct, area, cropName]);

    // Expense Doughnut Chart Data
    const doughnutData = useMemo(() => {
        const nonZero = expenses.filter(e => (parseFloat(e.amount) || 0) > 0);
        if (nonZero.length === 0) return null;
        return {
            labels: nonZero.map(e => e.label),
            datasets: [{
                data: nonZero.map(e => parseFloat(e.amount) || 0),
                backgroundColor: nonZero.map(e => e.color || '#64748b'),
                borderWidth: 2,
                borderColor: '#ffffff',
                hoverOffset: 6,
            }],
        };
    }, [expenses]);

    // Cost vs Revenue Bar Chart Data
    const barData = useMemo(() => {
        if (!metrics.hasData) return null;
        return {
            labels: ['Total Cost', 'Est. Revenue', metrics.isProfit ? 'Net Profit' : 'Net Loss'],
            datasets: [{
                data: [Math.round(metrics.totalCost), Math.round(metrics.revenue), Math.round(Math.abs(metrics.netProfit))],
                backgroundColor: ['#ef4444', '#4f46e5', metrics.isProfit ? '#059669' : '#dc2626'],
                borderRadius: 12,
                maxBarThickness: 56,
            }],
        };
    }, [metrics]);

    const handleSaveCycle = async () => {
        if (!metrics.hasData) {
            showToast('Enter at least one expense or revenue value before saving.', 'info');
            return;
        }
        const entry = {
            id: editingCycleId || `cycle_${Date.now()}`,
            cropName: cropName.trim() || 'Unnamed Crop',
            season,
            area: parseFloat(area) || 1,
            areaUnit,
            expenses: expenses.map(e => ({ ...e })),
            yieldAmount,
            marketPrice,
            useLoan,
            loanAmount,
            loanRate,
            loanMonths,
            totalCost: Math.round(metrics.totalCost),
            revenue: Math.round(metrics.revenue),
            netProfit: Math.round(metrics.netProfit),
            roi: Number(metrics.roi.toFixed(1)),
            updatedAt: new Date().toISOString(),
        };
        const next = editingCycleId
            ? savedCycles.map(c => (c.id === editingCycleId ? entry : c))
            : [entry, ...savedCycles];
        persistCycles(next);
        if (uid && uid !== 'guest') {
            try {
                await saveProfitCycle({ ...entry, userId: uid });
                setCloudSynced(true);
            } catch {
                setCloudSynced(false);
            }
        }
        setEditingCycleId(null);
        showToast(
            uid && uid !== 'guest'
                ? `Saved "${entry.cropName}" & synced to cloud.`
                : `Saved "${entry.cropName} (${entry.season})" cycle.`,
            'success'
        );
    };

    const handleLoadCycle = (cycle) => {
        setEditingCycleId(cycle.id);
        setCropName(cycle.cropName || '');
        setSeason(cycle.season || 'Kharif');
        setArea(String(cycle.area || 1));
        setAreaUnit(cycle.areaUnit || 'Acres');
        setExpenses(Array.isArray(cycle.expenses) && cycle.expenses.length > 0 ? cycle.expenses : DEFAULT_EXPENSES);
        setYieldAmount(String(cycle.yieldAmount || ''));
        setMarketPrice(String(cycle.marketPrice || ''));
        setUseLoan(Boolean(cycle.useLoan));
        setLoanAmount(String(cycle.loanAmount || ''));
        setLoanRate(String(cycle.loanRate || '4'));
        setLoanMonths(String(cycle.loanMonths || '6'));
        setScenarioPct(0);
        setActiveTab('calculator');
        showToast(`Loaded "${cycle.cropName}" for editing.`, 'info');
    };

    const handleDeleteCycle = async (id) => {
        persistCycles(savedCycles.filter(c => c.id !== id));
        if (editingCycleId === id) setEditingCycleId(null);
        if (uid && uid !== 'guest') {
            try {
                await deleteProfitCycle(id, uid);
            } catch {
                // ignore offline delete error
            }
        }
        showToast('Deleted saved cycle.', 'info');
    };

    const handleReset = () => {
        setCropName('');
        setSeason('Kharif');
        setArea('1');
        setAreaUnit('Acres');
        setExpenses(DEFAULT_EXPENSES);
        setYieldAmount('');
        setMarketPrice('');
        setScenarioPct(0);
        setEditingCycleId(null);
        setMandiMatch(null);
        setPrefillBanner(null);
    };

    const handleExportCSV = () => {
        const rows = [
            ['Crop', cropName || 'Unnamed Crop'],
            ['Season', season],
            ['Land Area', `${area} ${areaUnit}`],
            ['Expected Yield (Quintals)', yieldAmount || '0'],
            ['Selling Price (Rs/Quintal)', Math.round(metrics.effectivePrice)],
            [],
            ['Expense Category', 'Amount (Rs)'],
            ...expenses.filter(e => (parseFloat(e.amount) || 0) > 0).map(e => [e.label, e.amount]),
            [],
            ['Total Cost (Rs)', Math.round(metrics.totalCost)],
            ['Total Revenue (Rs)', Math.round(metrics.revenue)],
            ['Net Profit/Loss (Rs)', Math.round(metrics.netProfit)],
            ['ROI (%)', metrics.roi.toFixed(1)],
            ['Break-Even Price (Rs/qtl)', Math.round(metrics.breakEvenPrice)],
        ];
        const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${(cropName || 'farm-profit').toLowerCase().replace(/\s+/g, '-')}-${season.toLowerCase()}.csv`;
        a.click();
        URL.revokeObjectURL(url);
        showToast('Downloaded CSV report.', 'success');
    };

    const handleShareWhatsApp = () => {
        const text = [
            `Farm Profit Report - Smart Crop Doctor`,
            `Crop: ${cropName || 'My Crop'} (${season})`,
            `Area: ${area} ${areaUnit} | Yield: ${yieldAmount || 0} qtl`,
            `Selling Price: ${formatINR(metrics.effectivePrice)}/qtl`,
            `Total Cost: ${formatINR(metrics.totalCost)}`,
            `Total Revenue: ${formatINR(metrics.revenue)}`,
            `Net ${metrics.isProfit ? 'Profit' : 'Loss'}: ${formatINR(metrics.netProfit)} (ROI: ${metrics.roi.toFixed(1)}%)`,
            `Break-Even: ${formatINR(metrics.breakEvenPrice)}/qtl`,
        ].join('\n');
        window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
    };

    const portfolioStats = useMemo(() => {
        const totalCost = savedCycles.reduce((s, c) => s + (Number(c.totalCost) || 0), 0);
        const totalRev = savedCycles.reduce((s, c) => s + (Number(c.revenue) || 0), 0);
        const net = totalRev - totalCost;
        return { count: savedCycles.length, totalCost, totalRev, net };
    }, [savedCycles]);

    return (
        <div className="max-w-7xl mx-auto space-y-6 pb-24">
            {/* Header */}
            <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 print:hidden">
                <div className="flex items-center gap-4">
                    <div className="p-3.5 bg-indigo-600 rounded-2xl shadow-lg shadow-indigo-200 text-white shrink-0">
                        <DollarSign size={28} />
                    </div>
                    <div>
                        <h1 className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight">
                            {t('financialTracker')}
                        </h1>
                        <p className="text-slate-500 font-medium text-sm">
                            Itemized farm expenses, break-even price, scenario planner &amp; saved crop cycles
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        onClick={() => navigate('/mandi')}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-white border border-slate-200 hover:border-emerald-400 text-slate-700 text-xs font-black uppercase tracking-wider cursor-pointer"
                    >
                        <Store size={14} className="text-emerald-600" /> Mandi Prices
                    </button>
                    <button
                        type="button"
                        onClick={() => navigate('/fertilizer')}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-white border border-slate-200 hover:border-indigo-400 text-slate-700 text-xs font-black uppercase tracking-wider cursor-pointer"
                    >
                        <Calculator size={14} className="text-indigo-600" /> Fertilizer Calc
                    </button>
                </div>
            </header>

            {/* Toast Notification */}
            <AnimatePresence>
                {toast && (
                    <motion.div
                        initial={{ opacity: 0, y: -8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -8 }}
                        className={`px-4 py-3 rounded-2xl border text-xs font-bold flex items-center justify-between gap-2 print:hidden ${
                            toast.type === 'success'
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                : 'bg-sky-50 border-sky-200 text-sky-800'
                        }`}
                    >
                        <span className="flex items-center gap-2"><CheckCircle2 size={15} /> {toast.msg}</span>
                        <button type="button" onClick={() => setToast(null)} className="cursor-pointer"><X size={14} /></button>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Prefill Banner from Mandi Prices */}
            {prefillBanner && (
                <div className="flex items-center justify-between gap-3 bg-emerald-50 border border-emerald-200 text-emerald-800 px-5 py-3 rounded-2xl text-xs font-bold print:hidden">
                    <span className="flex items-center gap-2">
                        <Sparkles size={15} className="text-emerald-600 shrink-0" />
                        <span>
                            Pre-filled from Mandi Prices: <strong>{t(prefillBanner.crop) || prefillBanner.crop}</strong>
                            {prefillBanner.market ? ` (${prefillBanner.market})` : ''} at <strong>{formatINR(prefillBanner.marketPrice)} / quintal</strong>.
                        </span>
                    </span>
                    <button type="button" onClick={() => setPrefillBanner(null)} className="p-1 rounded-lg hover:bg-emerald-100 cursor-pointer">
                        <X size={14} />
                    </button>
                </div>
            )}

            {/* Tabs + Action Buttons */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-2.5 rounded-3xl border border-slate-100 shadow-sm print:hidden">
                <div className="flex items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => setActiveTab('calculator')}
                        className={`px-4 py-2.5 rounded-2xl text-xs font-black uppercase tracking-wider cursor-pointer transition-all ${
                            activeTab === 'calculator' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-500 hover:bg-slate-50'
                        }`}
                    >
                        Profit Calculator
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveTab('saved')}
                        className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl text-xs font-black uppercase tracking-wider cursor-pointer transition-all ${
                            activeTab === 'saved' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-500 hover:bg-slate-50'
                        }`}
                    >
                        <Layers size={13} /> Saved Cycles ({savedCycles.length})
                    </button>
                </div>

                {activeTab === 'calculator' && (
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={handleSaveCycle}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black uppercase tracking-wider cursor-pointer"
                        >
                            <Save size={13} /> {editingCycleId ? 'Update Cycle' : 'Save Cycle'}
                        </button>
                        <button
                            type="button"
                            onClick={handleReset}
                            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-[11px] font-black uppercase cursor-pointer"
                        >
                            <RotateCcw size={13} /> Reset
                        </button>
                    </div>
                )}
            </div>

            {activeTab === 'saved' ? (
                <div className="space-y-6">
                    {/* Portfolio Totals */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                        {[
                            { label: 'Saved Cycles', value: portfolioStats.count, cls: 'text-slate-900' },
                            { label: 'Total Invested', value: formatINR(portfolioStats.totalCost), cls: 'text-red-600' },
                            { label: 'Total Revenue', value: formatINR(portfolioStats.totalRev), cls: 'text-indigo-600' },
                            { label: 'Overall Net', value: formatINR(portfolioStats.net), cls: portfolioStats.net >= 0 ? 'text-emerald-600' : 'text-red-600' },
                        ].map(k => (
                            <div key={k.label} className="bg-white rounded-3xl p-5 border border-slate-100 shadow-sm">
                                <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">{k.label}</p>
                                <p className={`text-2xl font-black mt-1 ${k.cls}`}>{k.value}</p>
                            </div>
                        ))}
                    </div>

                    {/* Compare Saved Cycles Bar Chart */}
                    {savedCycles.length >= 2 && (
                        <div className="bg-white rounded-[2rem] p-6 border border-slate-100 shadow-sm space-y-4">
                            <div className="flex items-center justify-between">
                                <h2 className="text-sm font-black uppercase tracking-widest text-slate-600 flex items-center gap-2">
                                    <BarChart3 size={16} className="text-indigo-600" /> Compare Saved Crop Cycles
                                </h2>
                                {cloudSynced && (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-black uppercase">
                                        <Cloud size={11} /> Cloud Synced
                                    </span>
                                )}
                            </div>
                            <div className="h-[260px]">
                                <Bar
                                    data={{
                                        labels: savedCycles.slice(0, 8).map(c => `${c.cropName} (${c.season})`),
                                        datasets: [
                                            { label: 'Total Cost', data: savedCycles.slice(0, 8).map(c => c.totalCost), backgroundColor: '#f87171', borderRadius: 8 },
                                            { label: 'Revenue', data: savedCycles.slice(0, 8).map(c => c.revenue), backgroundColor: '#818cf8', borderRadius: 8 },
                                            { label: 'Net Profit', data: savedCycles.slice(0, 8).map(c => c.netProfit), backgroundColor: '#10b981', borderRadius: 8 },
                                        ],
                                    }}
                                    options={{
                                        responsive: true,
                                        maintainAspectRatio: false,
                                        plugins: {
                                            legend: { position: 'top', labels: { boxWidth: 10, font: { size: 11, weight: 'bold' } } },
                                            tooltip: { callbacks: { label: (ctx) => `${ctx.dataset.label}: ${formatINR(ctx.raw)}` } },
                                        },
                                        scales: {
                                            x: { grid: { display: false }, ticks: { font: { size: 10, weight: 'bold' } } },
                                            y: { grid: { color: '#f1f5f9' }, ticks: { font: { size: 10 }, callback: (v) => `₹${Number(v).toLocaleString('en-IN')}` } },
                                        },
                                    }}
                                />
                            </div>
                        </div>
                    )}

                    {savedCycles.length > 0 ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                            {savedCycles.map(cycle => (
                                <div key={cycle.id} className="bg-white rounded-[2rem] p-6 border border-slate-100 shadow-sm flex flex-col justify-between">
                                    <div>
                                        <div className="flex items-start justify-between gap-2 mb-3">
                                            <div>
                                                <h3 className="text-lg font-black text-slate-900">{cycle.cropName}</h3>
                                                <p className="text-xs font-bold text-slate-400">{cycle.season} · {cycle.area} {cycle.areaUnit}</p>
                                            </div>
                                            <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase ${
                                                cycle.netProfit >= 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600'
                                            }`}>
                                                ROI {cycle.roi}%
                                            </span>
                                        </div>
                                        <div className="space-y-2 py-3 border-y border-slate-50 text-xs font-bold">
                                            <div className="flex justify-between"><span className="text-slate-400">Total Cost</span><span className="text-slate-800">{formatINR(cycle.totalCost)}</span></div>
                                            <div className="flex justify-between"><span className="text-slate-400">Revenue</span><span className="text-indigo-600">{formatINR(cycle.revenue)}</span></div>
                                            <div className="flex justify-between text-sm"><span className="text-slate-500">Net {cycle.netProfit >= 0 ? 'Profit' : 'Loss'}</span><span className={`font-black ${cycle.netProfit >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>{formatINR(cycle.netProfit)}</span></div>
                                        </div>
                                    </div>
                                    <div className="flex gap-2 mt-4">
                                        <button
                                            type="button"
                                            onClick={() => handleLoadCycle(cycle)}
                                            className="flex-1 py-2.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-black uppercase cursor-pointer"
                                        >
                                            Open / Edit
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleDeleteCycle(cycle.id)}
                                            className="p-2.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 cursor-pointer"
                                            aria-label="Delete cycle"
                                        >
                                            <Trash2 size={16} />
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div className="text-center py-16 bg-white rounded-[2rem] border border-dashed border-slate-200 space-y-3">
                            <p className="text-slate-500 font-bold text-sm">No saved crop cycles yet. Calculate a crop and tap &ldquo;Save Cycle&rdquo;.</p>
                            <button
                                type="button"
                                onClick={() => setActiveTab('calculator')}
                                className="px-5 py-2.5 rounded-2xl bg-indigo-600 text-white text-xs font-black uppercase cursor-pointer"
                            >
                                Go to Calculator
                            </button>
                        </div>
                    )}
                </div>
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    {/* Left Column: Inputs */}
                    <div className="lg:col-span-7 space-y-6">
                        {/* 1-Tap Crop Template Quick-Fill */}
                        <div className="bg-white rounded-[2rem] p-5 border border-slate-100 shadow-sm space-y-2.5 print:hidden">
                            <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 flex items-center gap-1.5">
                                <Sparkles size={12} className="text-amber-500" /> Quick-Fill Crop Templates (1 Acre Baseline)
                            </p>
                            <div className="flex flex-wrap gap-2">
                                {CROP_PRESETS.map(p => (
                                    <button
                                        key={p.id}
                                        type="button"
                                        onClick={() => applyPreset(p)}
                                        className="px-3.5 py-2 rounded-xl bg-slate-50 hover:bg-indigo-50 border border-slate-200 hover:border-indigo-300 text-slate-700 hover:text-indigo-700 text-xs font-black transition-all cursor-pointer"
                                    >
                                        {p.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Crop, Area & Season Card */}
                        <div className="bg-white rounded-[2rem] p-6 sm:p-7 border border-slate-100 shadow-sm space-y-5">
                            <h2 className="text-xs font-black uppercase tracking-[0.18em] text-slate-400">
                                1. Crop &amp; Land Details
                            </h2>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                <div className="space-y-1.5 sm:col-span-1">
                                    <label htmlFor="ft-crop" className="text-[10px] font-black uppercase tracking-widest text-slate-400">Crop Name</label>
                                    <input
                                        id="ft-crop"
                                        name="cropName"
                                        type="text"
                                        value={cropName}
                                        onChange={(e) => setCropName(e.target.value)}
                                        placeholder="e.g. Paddy, Tomato"
                                        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-bold text-slate-900 outline-none focus:border-indigo-500"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <label htmlFor="ft-season" className="text-[10px] font-black uppercase tracking-widest text-slate-400">Season</label>
                                    <CustomDropdown
                                        id="ft-season"
                                        value={season}
                                        options={SEASONS.map(s => ({
                                            value: s,
                                            label: s,
                                            dot: s === 'Kharif' ? 'bg-emerald-500' : s === 'Rabi' ? 'bg-amber-500' : 'bg-sky-500',
                                        }))}
                                        onChange={setSeason}
                                        buttonClassName="bg-slate-50 border border-slate-200 hover:border-indigo-400 rounded-xl px-3.5 py-2.5 text-sm font-bold text-slate-900"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <label htmlFor="ft-area" className="text-[10px] font-black uppercase tracking-widest text-slate-400">Land Area</label>
                                    <div className="flex gap-1.5">
                                        <input
                                            id="ft-area"
                                            name="area"
                                            type="number"
                                            min="0.1"
                                            step="0.1"
                                            value={area}
                                            onChange={(e) => setArea(e.target.value)}
                                            className="w-full min-w-0 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-sm font-bold text-slate-900 outline-none focus:border-indigo-500"
                                        />
                                        <div className="w-[82px] shrink-0">
                                            <CustomDropdown
                                                id="ft-area-unit"
                                                value={areaUnit}
                                                options={[
                                                    { value: 'Acres', label: 'Ac' },
                                                    { value: 'Hectares', label: 'Ha' },
                                                ]}
                                                onChange={setAreaUnit}
                                                align="right"
                                                buttonClassName="bg-slate-50 border border-slate-200 hover:border-indigo-400 rounded-xl px-2.5 py-2.5 text-xs font-black text-slate-700"
                                            />
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Itemized Expenses */}
                        <div className="bg-white rounded-[2rem] p-6 sm:p-7 border border-slate-100 shadow-sm space-y-5">
                            <div className="flex items-center justify-between">
                                <h2 className="text-xs font-black uppercase tracking-[0.18em] text-slate-400 flex items-center gap-2">
                                    <Wallet size={15} className="text-indigo-600" /> 2. Itemized Expenses (₹)
                                </h2>
                                <span className="text-sm font-black text-red-600">Total: {formatINR(metrics.totalCost)}</span>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                {expenses.map(item => (
                                    <div key={item.id} className="space-y-1">
                                        <div className="flex items-center justify-between">
                                            <label htmlFor={`exp-${item.id}`} className="text-[11px] font-bold text-slate-600 flex items-center gap-1.5">
                                                <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                                                {item.label}
                                            </label>
                                            {item.isCustom && (
                                                <button type="button" onClick={() => removeExpense(item.id)} className="text-slate-400 hover:text-red-500 cursor-pointer" aria-label={`Remove ${item.label}`}>
                                                    <Trash2 size={12} />
                                                </button>
                                            )}
                                        </div>
                                        <div className="relative">
                                            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs font-bold">₹</span>
                                            <input
                                                id={`exp-${item.id}`}
                                                name={`exp-${item.id}`}
                                                type="number"
                                                min="0"
                                                value={item.amount}
                                                onChange={(e) => updateExpense(item.id, e.target.value)}
                                                placeholder="0"
                                                className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 pl-8 pr-3 text-sm font-bold text-slate-900 outline-none focus:border-indigo-500"
                                            />
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {/* Add Custom Expense Row */}
                            <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row gap-2 print:hidden">
                                <input
                                    id="ft-custom-label"
                                    name="customExpenseLabel"
                                    type="text"
                                    value={customLabel}
                                    onChange={(e) => setCustomLabel(e.target.value)}
                                    placeholder="Add custom expense (e.g. Drip Pipes)"
                                    className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs font-bold outline-none focus:border-indigo-500"
                                />
                                <input
                                    id="ft-custom-amount"
                                    name="customExpenseAmount"
                                    type="number"
                                    min="0"
                                    value={customAmount}
                                    onChange={(e) => setCustomAmount(e.target.value)}
                                    placeholder="Amount ₹"
                                    className="sm:w-32 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs font-bold outline-none focus:border-indigo-500"
                                />
                                <button
                                    type="button"
                                    onClick={addCustomExpense}
                                    className="inline-flex items-center justify-center gap-1 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black uppercase cursor-pointer"
                                >
                                    <Plus size={14} /> Add
                                </button>
                            </div>
                            {/* Optional KCC / Crop Loan Interest Card */}
                            <div className="pt-4 border-t border-slate-100 space-y-3">
                                <label className="flex items-center justify-between cursor-pointer select-none">
                                    <span className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-slate-700">
                                        <Landmark size={15} className="text-amber-600" /> Include KCC / Crop Loan Interest
                                    </span>
                                    <input
                                        id="ft-use-loan"
                                        name="useLoan"
                                        type="checkbox"
                                        checked={useLoan}
                                        onChange={(e) => setUseLoan(e.target.checked)}
                                        className="w-4 h-4 accent-indigo-600 cursor-pointer"
                                    />
                                </label>
                                {useLoan && (
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-amber-50/60 border border-amber-200/70 rounded-2xl p-3.5">
                                        <div className="space-y-1">
                                            <label htmlFor="ft-loan-amt" className="text-[10px] font-black uppercase text-amber-800">Loan Amount (₹)</label>
                                            <input
                                                id="ft-loan-amt"
                                                name="loanAmount"
                                                type="number"
                                                min="0"
                                                value={loanAmount}
                                                onChange={(e) => setLoanAmount(e.target.value)}
                                                placeholder="e.g. 50000"
                                                className="w-full bg-white border border-amber-200 rounded-xl px-3 py-2 text-xs font-bold outline-none focus:border-amber-500"
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <label htmlFor="ft-loan-rate" className="text-[10px] font-black uppercase text-amber-800">Interest (%/yr)</label>
                                            <input
                                                id="ft-loan-rate"
                                                name="loanRate"
                                                type="number"
                                                min="0"
                                                step="0.5"
                                                value={loanRate}
                                                onChange={(e) => setLoanRate(e.target.value)}
                                                className="w-full bg-white border border-amber-200 rounded-xl px-3 py-2 text-xs font-bold outline-none focus:border-amber-500"
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <label htmlFor="ft-loan-months" className="text-[10px] font-black uppercase text-amber-800">Duration (Months)</label>
                                            <input
                                                id="ft-loan-months"
                                                name="loanMonths"
                                                type="number"
                                                min="1"
                                                max="36"
                                                value={loanMonths}
                                                onChange={(e) => setLoanMonths(e.target.value)}
                                                className="w-full bg-white border border-amber-200 rounded-xl px-3 py-2 text-xs font-bold outline-none focus:border-amber-500"
                                            />
                                        </div>
                                        <p className="sm:col-span-3 text-[11px] font-bold text-amber-900">
                                            Added interest cost: <strong>{formatINR(metrics.loanInterest)}</strong> · Total repayment: <strong>{formatINR(metrics.loanPrincipal + metrics.loanInterest)}</strong>
                                        </p>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Expected Yield & Selling Price */}
                        <div className="bg-white rounded-[2rem] p-6 sm:p-7 border border-slate-100 shadow-sm space-y-5">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                <h2 className="text-xs font-black uppercase tracking-[0.18em] text-slate-400">
                                    3. Expected Yield &amp; Selling Price
                                </h2>
                                <button
                                    type="button"
                                    onClick={handleFetchMandiPrice}
                                    disabled={fetchingMandi}
                                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 text-[11px] font-black uppercase tracking-wider cursor-pointer disabled:opacity-60 print:hidden"
                                >
                                    {fetchingMandi ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
                                    Fetch Live Mandi Price
                                </button>
                            </div>

                            {mandiMatch && (
                                <p className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-100 px-3.5 py-2 rounded-xl">
                                    Avg across {mandiMatch.count} {mandiMatch.source} markets: <strong>{formatINR(mandiMatch.avg)}/qtl</strong> · Highest: <strong>{mandiMatch.bestMarket} ({formatINR(mandiMatch.bestPrice)}/qtl)</strong>
                                </p>
                            )}

                            {metrics.msp && (
                                <div className={`text-[11px] font-bold px-3.5 py-2 rounded-xl border flex items-center justify-between gap-2 ${
                                    metrics.mspDiff === null
                                        ? 'bg-slate-50 border-slate-200 text-slate-600'
                                        : metrics.mspDiff >= 0
                                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                            : 'bg-red-50 border-red-200 text-red-700'
                                }`}>
                                    <span className="flex items-center gap-1.5">
                                        {metrics.mspDiff !== null && metrics.mspDiff < 0
                                            ? <AlertTriangle size={14} className="shrink-0" />
                                            : <ShieldCheck size={14} className="shrink-0" />}
                                        Govt. MSP Benchmark: <strong>{formatINR(metrics.msp)}/qtl</strong>
                                    </span>
                                    {metrics.mspDiff !== null && (
                                        <span className="font-black uppercase text-[10px]">
                                            {metrics.mspDiff >= 0 ? `+${formatINR(metrics.mspDiff)} Above MSP` : `${formatINR(metrics.mspDiff)} Below MSP`}
                                        </span>
                                    )}
                                </div>
                            )}

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div className="space-y-1.5">
                                    <label htmlFor="ft-yield" className="text-[10px] font-black uppercase tracking-widest text-slate-400">Total Yield (Quintals)</label>
                                    <div className="relative">
                                        <input
                                            id="ft-yield"
                                            name="yieldAmount"
                                            type="number"
                                            min="0"
                                            value={yieldAmount}
                                            onChange={(e) => setYieldAmount(e.target.value)}
                                            placeholder="e.g. 25"
                                            className="w-full bg-slate-50 border border-slate-200 rounded-xl py-3 px-4 pr-14 text-sm font-bold text-slate-900 outline-none focus:border-indigo-500"
                                        />
                                        <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[10px] font-black uppercase text-slate-400">QTL</span>
                                    </div>
                                </div>
                                <div className="space-y-1.5">
                                    <label htmlFor="ft-price" className="text-[10px] font-black uppercase tracking-widest text-slate-400">Sale Price (₹ / Quintal)</label>
                                    <div className="relative">
                                        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-sm">₹</span>
                                        <input
                                            id="ft-price"
                                            name="marketPrice"
                                            type="number"
                                            min="0"
                                            value={marketPrice}
                                            onChange={(e) => { setMarketPrice(e.target.value); setScenarioPct(0); }}
                                            placeholder="e.g. 2200"
                                            className="w-full bg-slate-50 border border-slate-200 rounded-xl py-3 pl-8 pr-4 text-sm font-bold text-slate-900 outline-none focus:border-indigo-500"
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* What-If Price Scenario Slider */}
                            <div className="pt-3 border-t border-slate-100 space-y-2 print:hidden">
                                <div className="flex items-center justify-between text-xs font-bold">
                                    <span className="text-slate-500">What-If Mandi Price Scenario</span>
                                    <span className={`font-black ${scenarioPct > 0 ? 'text-emerald-600' : scenarioPct < 0 ? 'text-red-600' : 'text-slate-600'}`}>
                                        {scenarioPct > 0 ? `+${scenarioPct}%` : `${scenarioPct}%`} ({formatINR(metrics.effectivePrice)}/qtl)
                                    </span>
                                </div>
                                <input
                                    id="ft-scenario"
                                    name="scenarioPct"
                                    type="range"
                                    min="-30"
                                    max="40"
                                    step="5"
                                    value={scenarioPct}
                                    onChange={(e) => setScenarioPct(Number(e.target.value))}
                                    className="w-full accent-indigo-600 cursor-pointer"
                                />
                                <div className="flex justify-between text-[10px] font-bold text-slate-400">
                                    <span>−30% (Drop)</span>
                                    <span>Base (0%)</span>
                                    <span>+40% (Jump)</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Right Column: Live Summary, KPIs, Charts & Export */}
                    <div className="lg:col-span-5 space-y-6">
                        {/* Net Profit Hero Card */}
                        <div className={`rounded-[2.25rem] p-7 text-white relative overflow-hidden shadow-xl ${
                            metrics.isProfit ? 'bg-gradient-to-br from-emerald-600 to-teal-700 hover-lift' : 'bg-gradient-to-br from-red-600 to-rose-700 hover-lift'
                        }`}>
                            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-white/80">
                                Estimated Net {metrics.isProfit ? 'Profit' : 'Loss'}
                                {scenarioPct !== 0 ? ` (${scenarioPct > 0 ? '+' : ''}${scenarioPct}% price)` : ''}
                            </p>
                            <div className="flex items-center gap-3 mt-2 mb-6">
                                <span className="text-4xl sm:text-5xl font-black text-white tracking-tight">
                                    {formatINR(metrics.netProfit)}
                                </span>
                                <span className="p-2 rounded-full bg-white/20 text-white">
                                    {metrics.isProfit ? <TrendingUp size={20} /> : <TrendingDown size={20} />}
                                </span>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div className="bg-white/15 rounded-2xl p-3.5">
                                    <span className="text-[9px] font-black uppercase tracking-widest text-white/75 block">ROI</span>
                                    <span className="text-xl font-black text-white">{metrics.roi.toFixed(1)}%</span>
                                </div>
                                <div className="bg-white/15 rounded-2xl p-3.5">
                                    <span className="text-[9px] font-black uppercase tracking-widest text-white/75 block">Margin</span>
                                    <span className="text-xl font-black text-white">{metrics.margin.toFixed(1)}%</span>
                                </div>
                                <div className="bg-white/15 rounded-2xl p-3.5">
                                    <span className="text-[9px] font-black uppercase tracking-widest text-white/75 block">Break-Even Price</span>
                                    <span className="text-base font-black text-white">{formatINR(metrics.breakEvenPrice)}/qtl</span>
                                </div>
                                <div className="bg-white/15 rounded-2xl p-3.5">
                                    <span className="text-[9px] font-black uppercase tracking-widest text-white/75 block">Profit / {areaUnit === 'Acres' ? 'Acre' : 'Ha'}</span>
                                    <span className="text-base font-black text-white">{formatINR(metrics.profitPerUnit)}</span>
                                </div>
                            </div>

                            {useLoan && metrics.loanPrincipal > 0 && (
                                <div className="mt-3 bg-white/15 rounded-2xl px-4 py-2.5 flex items-center justify-between text-xs font-bold text-white">
                                    <span>Cash Left After Loan Repay</span>
                                    <span className="text-sm font-black">{formatINR(metrics.cashAfterLoan)}</span>
                                </div>
                            )}

                            <div className="mt-5 pt-4 border-t border-white/20 grid grid-cols-3 gap-2 print:hidden">
                                <button
                                    type="button"
                                    onClick={handleShareWhatsApp}
                                    className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-[10px] font-black uppercase cursor-pointer"
                                >
                                    <Share2 size={13} /> Share
                                </button>
                                <button
                                    type="button"
                                    onClick={handleExportCSV}
                                    className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-[10px] font-black uppercase cursor-pointer"
                                >
                                    <Download size={13} /> CSV
                                </button>
                                <button
                                    type="button"
                                    onClick={() => window.print()}
                                    className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-[10px] font-black uppercase cursor-pointer"
                                >
                                    <Printer size={13} /> Print
                                </button>
                            </div>
                        </div>

                        {/* Cost vs Revenue Summary Bar Chart */}
                        <div className="bg-white rounded-[2rem] p-6 border border-slate-100 shadow-sm space-y-4">
                            <h3 className="text-xs font-black uppercase tracking-widest text-slate-400 flex items-center gap-2">
                                <BarChart3 size={15} className="text-indigo-600" /> Cost vs Revenue
                            </h3>
                            <div className="grid grid-cols-2 gap-3 text-xs font-bold">
                                <div className="bg-red-50 rounded-xl p-3">
                                    <span className="text-red-500 block text-[10px] uppercase font-black">Total Cost</span>
                                    <span className="text-base font-black text-red-700">{formatINR(metrics.totalCost)}</span>
                                    <span className="block text-[10px] text-red-500/80">{formatINR(metrics.costPerUnit)}/{areaUnit === 'Acres' ? 'ac' : 'ha'}</span>
                                </div>
                                <div className="bg-indigo-50 rounded-xl p-3">
                                    <span className="text-indigo-500 block text-[10px] uppercase font-black">Est. Revenue</span>
                                    <span className="text-base font-black text-indigo-700">{formatINR(metrics.revenue)}</span>
                                    <span className="block text-[10px] text-indigo-500/80">{metrics.yieldNum} qtl × {formatINR(metrics.effectivePrice)}</span>
                                </div>
                            </div>
                            {barData ? (
                                <div className="h-[190px]">
                                    <Bar
                                        data={barData}
                                        options={{
                                            responsive: true,
                                            maintainAspectRatio: false,
                                            plugins: { legend: { display: false }, tooltip: { callbacks: { label: (ctx) => formatINR(ctx.raw) } } },
                                            scales: {
                                                x: { grid: { display: false }, ticks: { font: { size: 11, weight: 'bold' } } },
                                                y: { beginAtZero: true, grid: { color: '#f1f5f9' }, ticks: { font: { size: 10 }, callback: (v) => `₹${Number(v).toLocaleString('en-IN')}` } },
                                            },
                                        }}
                                    />
                                </div>
                            ) : (
                                <p className="text-xs font-bold text-slate-400 text-center py-8">Enter expenses or yield to see chart.</p>
                            )}
                        </div>

                        {/* Expense Breakdown Doughnut Chart */}
                        <div className="bg-white rounded-[2rem] p-6 border border-slate-100 shadow-sm space-y-4">
                            <h3 className="text-xs font-black uppercase tracking-widest text-slate-400 flex items-center gap-2">
                                <PieChart size={15} className="text-emerald-600" /> Expense Breakdown
                            </h3>
                            {doughnutData ? (
                                <div className="space-y-4">
                                    <div className="h-[200px]">
                                        <Doughnut
                                            data={doughnutData}
                                            options={{
                                                responsive: true,
                                                maintainAspectRatio: false,
                                                cutout: '64%',
                                                plugins: {
                                                    legend: { display: false },
                                                    tooltip: {
                                                        callbacks: {
                                                            label: (ctx) => {
                                                                const pct = metrics.totalCost > 0 ? ((ctx.raw / metrics.totalCost) * 100).toFixed(1) : '0';
                                                                return `${ctx.label}: ${formatINR(ctx.raw)} (${pct}%)`;
                                                            },
                                                        },
                                                    },
                                                },
                                            }}
                                        />
                                    </div>
                                    {/* HTML legend (supports full multi-language translation unlike canvas text) */}
                                    <div className="flex flex-wrap justify-center gap-x-3 gap-y-2 pt-2 border-t border-slate-50">
                                        {expenses
                                            .filter(e => (parseFloat(e.amount) || 0) > 0)
                                            .map(e => {
                                                const amt = parseFloat(e.amount) || 0;
                                                const pct = metrics.totalCost > 0 ? ((amt / metrics.totalCost) * 100).toFixed(0) : '0';
                                                return (
                                                    <span
                                                        key={e.id}
                                                        className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-600 bg-slate-50 px-2.5 py-1 rounded-full"
                                                    >
                                                        <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: e.color }} />
                                                        <span>{e.label}</span>
                                                        <span className="text-slate-400 font-black">({pct}%)</span>
                                                    </span>
                                                );
                                            })}
                                    </div>
                                </div>
                            ) : (
                                <p className="text-xs font-bold text-slate-400 text-center py-8">Add expense amounts to view cost share.</p>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default FinancialTracker;
