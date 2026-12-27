import React, { useState, useMemo, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import {
    Beaker, Info, Share2, Printer, Store, DollarSign,
    Leaf, FlaskConical, Calendar, ShoppingBag, Sparkles, RotateCcw,
    Save, Trash2, CheckCircle2, Bookmark
} from 'lucide-react';
import { useLanguage } from '../services/LanguageContext';
import { useAuth } from '../services/AuthContext';
import CustomDropdown from '../components/CustomDropdown';

// Baseline recommended dosage per 1 Acre (kg/acre: Urea, DAP, MOP + Organic options)
const CROP_DATA = {
    'Paddy (Dhan)': { urea: 100, dap: 55, mop: 35, fym: 4000, vermi: 800, neemCake: 100, bio: 'Azospirillum + PSB (2 kg/ac)', icon: '🌾' },
    'Wheat': { urea: 110, dap: 50, mop: 25, fym: 3500, vermi: 700, neemCake: 80, bio: 'Azotobacter + PSB (2 kg/ac)', icon: '🌾' },
    'Maize': { urea: 120, dap: 60, mop: 35, fym: 4000, vermi: 800, neemCake: 100, bio: 'Azotobacter + PSB (2 kg/ac)', icon: '🌽' },
    'Cotton': { urea: 90, dap: 45, mop: 35, fym: 4000, vermi: 800, neemCake: 120, bio: 'Azospirillum + Trichoderma (2 kg/ac)', icon: '☁️' },
    'Chilli': { urea: 110, dap: 60, mop: 50, fym: 5000, vermi: 1000, neemCake: 150, bio: 'PSB + Trichoderma (2.5 kg/ac)', icon: '🌶️' },
    'Tomato': { urea: 115, dap: 65, mop: 55, fym: 6000, vermi: 1200, neemCake: 150, bio: 'Azospirillum + PSB (2.5 kg/ac)', icon: '🍅' },
    'Onion': { urea: 75, dap: 45, mop: 40, fym: 5000, vermi: 1000, neemCake: 100, bio: 'Azotobacter + PSB (2 kg/ac)', icon: '🧅' },
    'Potato': { urea: 120, dap: 70, mop: 65, fym: 6000, vermi: 1200, neemCake: 150, bio: 'Azotobacter + PSB (2.5 kg/ac)', icon: '🥔' },
    'Groundnut': { urea: 25, dap: 45, mop: 30, fym: 3000, vermi: 600, neemCake: 100, bio: 'Rhizobium + PSB (2 kg/ac)', icon: '🥜' },
    'Soyabean': { urea: 25, dap: 50, mop: 25, fym: 3000, vermi: 600, neemCake: 80, bio: 'Rhizobium + PSB (2 kg/ac)', icon: '🫘' },
    'Sugarcane': { urea: 210, dap: 85, mop: 80, fym: 8000, vermi: 1500, neemCake: 200, bio: 'Acetobacter + PSB (3 kg/ac)', icon: '🎋' },
    'Banana': { urea: 180, dap: 65, mop: 140, fym: 8000, vermi: 1600, neemCake: 200, bio: 'Azospirillum + PSB + Trichoderma', icon: '🍌' },
    'Turmeric': { urea: 95, dap: 50, mop: 65, fym: 6000, vermi: 1200, neemCake: 200, bio: 'Azospirillum + Trichoderma (2.5 kg/ac)', icon: '🫚' },
    'Chickpea (Chana)': { urea: 20, dap: 45, mop: 20, fym: 2500, vermi: 500, neemCake: 80, bio: 'Rhizobium + PSB (1.5 kg/ac)', icon: '🫘' },
    'Tur (Arhar)': { urea: 22, dap: 45, mop: 20, fym: 2500, vermi: 500, neemCake: 80, bio: 'Rhizobium + PSB (1.5 kg/ac)', icon: '🌱' },
    'Mustard': { urea: 75, dap: 35, mop: 20, fym: 3000, vermi: 600, neemCake: 80, bio: 'Azotobacter + PSB (2 kg/ac)', icon: '🌼' },
    'Sunflower': { urea: 65, dap: 45, mop: 30, fym: 3000, vermi: 600, neemCake: 100, bio: 'Azotobacter + PSB (2 kg/ac)', icon: '🌻' },
    'Ragi (Finger Millet)': { urea: 55, dap: 30, mop: 20, fym: 3000, vermi: 600, neemCake: 80, bio: 'Azospirillum + PSB (2 kg/ac)', icon: '🌾' },
};

const CROP_NAMES = Object.keys(CROP_DATA);

const BAG_SPECS = {
    urea: { name: 'Urea (46% N)', bagKg: 45, pricePerBag: 266, color: 'bg-emerald-50 border-emerald-200 text-emerald-800', dot: 'bg-emerald-500' },
    dap: { name: 'DAP (18-46-0)', bagKg: 50, pricePerBag: 1350, color: 'bg-amber-50 border-amber-200 text-amber-800', dot: 'bg-amber-600' },
    ssp: { name: 'SSP (16% P₂O₅)', bagKg: 50, pricePerBag: 450, color: 'bg-sky-50 border-sky-200 text-sky-800', dot: 'bg-sky-600' },
    mop: { name: 'MOP (60% K₂O)', bagKg: 50, pricePerBag: 1700, color: 'bg-rose-50 border-rose-200 text-rose-800', dot: 'bg-rose-500' },
};

const SOIL_LEVELS = [
    { id: 'low', label: 'Low (+20%)', factor: 1.2 },
    { id: 'medium', label: 'Medium', factor: 1.0 },
    { id: 'high', label: 'High (−25%)', factor: 0.75 },
];

const AREA_UNITS = [
    { id: 'acres', label: 'Acres', toAcres: 1 },
    { id: 'hectares', label: 'Hectares', toAcres: 2.47105 },
    { id: 'guntas', label: 'Guntas', toAcres: 0.025 },
];

const formatINR = (num) => `₹${Math.round(Number(num) || 0).toLocaleString('en-IN')}`;

const FertilizerCalculator = () => {
    const { t } = useLanguage();
    const { user } = useAuth();
    const navigate = useNavigate();

    const uid = user?.uid || 'guest';
    const plansKey = `fert_plans_${uid}`;

    const [selectedCrop, setSelectedCrop] = useState('Paddy (Dhan)');
    const [fieldName, setFieldName] = useState('');
    const [plotSize, setPlotSize] = useState('1');
    const [areaUnit, setAreaUnit] = useState('acres');
    const [soilN, setSoilN] = useState('medium');
    const [soilP, setSoilP] = useState('medium');
    const [soilK, setSoilK] = useState('medium');
    const [mode, setMode] = useState('standard'); // standard | ssp | organic
    const [notice, setNotice] = useState(null);

    const [savedPlans, setSavedPlans] = useState(() => {
        try {
            const raw = localStorage.getItem(plansKey);
            return raw ? JSON.parse(raw) : [];
        } catch {
            return [];
        }
    });

    useEffect(() => {
        try {
            const raw = localStorage.getItem(plansKey);
            setSavedPlans(raw ? JSON.parse(raw) : []);
        } catch {
            setSavedPlans([]);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [uid]);

    const persistPlans = (next) => {
        setSavedPlans(next);
        try {
            localStorage.setItem(plansKey, JSON.stringify(next));
        } catch {
            // ignore quota errors
        }
    };

    const showNotice = (msg) => {
        setNotice(msg);
        setTimeout(() => setNotice(null), 4000);
    };

    const cropInfo = CROP_DATA[selectedCrop] || CROP_DATA['Paddy (Dhan)'];

    const calc = useMemo(() => {
        const unitObj = AREA_UNITS.find(u => u.id === areaUnit) || AREA_UNITS[0];
        const rawArea = Math.max(parseFloat(plotSize) || 0, 0);
        const acres = rawArea * unitObj.toAcres;

        const nFactor = SOIL_LEVELS.find(s => s.id === soilN)?.factor || 1;
        const pFactor = SOIL_LEVELS.find(s => s.id === soilP)?.factor || 1;
        const kFactor = SOIL_LEVELS.find(s => s.id === soilK)?.factor || 1;

        const ureaBaseKg = cropInfo.urea * acres * nFactor;
        const dapKg = cropInfo.dap * acres * pFactor;
        const mopKg = cropInfo.mop * acres * kFactor;

        // If switching to SSP alternative: replace DAP (46% P2O5, 18% N) with SSP (16% P2O5) + extra Urea for the lost 18% N
        const sspKg = dapKg * (46 / 16);
        const extraUreaFromDap = (dapKg * 0.18) / 0.46;
        const ureaForSspMode = ureaBaseKg + extraUreaFromDap;

        const makeLine = (key, kg) => {
            const spec = BAG_SPECS[key];
            const roundedKg = Number(kg.toFixed(1));
            const exactBags = roundedKg / spec.bagKg;
            const buyBags = roundedKg > 0 ? Math.ceil(exactBags) : 0;
            const cost = Math.round(exactBags * spec.pricePerBag);
            return { key, ...spec, kg: roundedKg, exactBags: Number(exactBags.toFixed(2)), buyBags, cost };
        };

        const lines = mode === 'ssp'
            ? [makeLine('urea', ureaForSspMode), makeLine('ssp', sspKg), makeLine('mop', mopKg)]
            : [makeLine('urea', ureaBaseKg), makeLine('dap', dapKg), makeLine('mop', mopKg)];

        const totalCost = lines.reduce((s, l) => s + l.cost, 0);
        const totalBagsCost = lines.reduce((s, l) => s + (l.buyBags * l.pricePerBag), 0);

        // Organic quantities scaled to acres
        const organic = {
            fymTons: Number(((cropInfo.fym * acres) / 1000).toFixed(2)),
            vermiKg: Math.round(cropInfo.vermi * acres),
            neemCakeKg: Math.round(cropInfo.neemCake * acres),
            bio: cropInfo.bio,
        };

        // Split application schedule (standard agronomic recommendation)
        const ureaLine = lines[0];
        const phosLine = lines[1];
        const mopLine = lines[2];

        const schedule = [
            {
                stage: 'Stage 1 · Basal (At Sowing)',
                timing: 'Day 0 — mix into soil',
                items: [
                    `100% ${phosLine.name.split(' ')[0]}: ${phosLine.kg} kg`,
                    `50% MOP: ${(mopLine.kg * 0.5).toFixed(1)} kg`,
                    `33% Urea: ${(ureaLine.kg * 0.33).toFixed(1)} kg`,
                ],
                tip: 'Apply uniformly before final ploughing or planting.',
            },
            {
                stage: 'Stage 2 · Top Dress 1 (Vegetative)',
                timing: '25–30 days after sowing',
                items: [`33% Urea: ${(ureaLine.kg * 0.33).toFixed(1)} kg`],
                tip: 'Apply on moist soil after weeding; avoid standing flood water.',
            },
            {
                stage: 'Stage 3 · Top Dress 2 (Flowering / Panicle)',
                timing: '45–60 days after sowing',
                items: [
                    `34% Urea: ${(ureaLine.kg * 0.34).toFixed(1)} kg`,
                    `50% MOP: ${(mopLine.kg * 0.5).toFixed(1)} kg`,
                ],
                tip: 'Boosts grain/fruit filling and improves final yield quality.',
            },
        ];

        return { acres: Number(acres.toFixed(2)), lines, totalCost, totalBagsCost, organic, schedule };
    }, [cropInfo, plotSize, areaUnit, soilN, soilP, soilK, mode]);

    const handleReset = () => {
        setSelectedCrop('Paddy (Dhan)');
        setFieldName('');
        setPlotSize('1');
        setAreaUnit('acres');
        setSoilN('medium');
        setSoilP('medium');
        setSoilK('medium');
        setMode('standard');
    };

    const handleSavePlan = () => {
        const entry = {
            id: `plan_${Date.now()}`,
            fieldName: fieldName.trim() || `${selectedCrop.replace(/\s*\(.*\)$/, '')} Field`,
            selectedCrop,
            plotSize,
            areaUnit,
            acres: calc.acres,
            soilN,
            soilP,
            soilK,
            mode,
            totalCost: calc.totalCost,
            savedAt: new Date().toISOString(),
        };
        persistPlans([entry, ...savedPlans].slice(0, 20));
        setFieldName('');
        showNotice(`Saved plan "${entry.fieldName}".`);
    };

    const handleLoadPlan = (plan) => {
        setSelectedCrop(plan.selectedCrop || 'Paddy (Dhan)');
        setFieldName(plan.fieldName || '');
        setPlotSize(String(plan.plotSize || '1'));
        setAreaUnit(plan.areaUnit || 'acres');
        setSoilN(plan.soilN || 'medium');
        setSoilP(plan.soilP || 'medium');
        setSoilK(plan.soilK || 'medium');
        setMode(plan.mode || 'standard');
        showNotice(`Loaded "${plan.fieldName}".`);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const handleDeletePlan = (id) => {
        persistPlans(savedPlans.filter(p => p.id !== id));
        showNotice('Removed saved plan.');
    };

    const handleShareWhatsApp = () => {
        const linesText = mode === 'organic'
            ? [
                `FYM / Compost: ${calc.organic.fymTons} tonnes`,
                `Vermicompost: ${calc.organic.vermiKg} kg`,
                `Neem Cake: ${calc.organic.neemCakeKg} kg`,
                `Bio-Fertilizer: ${calc.organic.bio}`,
            ]
            : [
                ...calc.lines.map(l => `${l.name}: ${l.kg} kg (${l.buyBags} bag${l.buyBags === 1 ? '' : 's'} of ${l.bagKg} kg) — ~${formatINR(l.cost)}`),
                `Estimated Total: ${formatINR(calc.totalCost)}`,
            ];

        const msg = [
            `Fertilizer Shopping List - Smart Crop Doctor`,
            `Crop: ${selectedCrop}`,
            `Area: ${plotSize} ${areaUnit} (${calc.acres} acres)`,
            `Soil NPK: N=${soilN}, P=${soilP}, K=${soilK}`,
            ``,
            ...linesText,
        ].join('\n');
        window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
    };

    const handleAddToProfit = () => {
        navigate('/profit', {
            state: {
                prefill: {
                    crop: selectedCrop.replace(/\s*\(.*\)$/, ''),
                    marketPrice: '',
                },
            },
        });
    };

    return (
        <div className="max-w-7xl mx-auto space-y-6 pb-24">
            {/* Header */}
            <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 print:hidden">
                <div className="flex items-center gap-4">
                    <div className="p-3.5 bg-emerald-600 rounded-2xl shadow-lg shadow-emerald-200 text-white shrink-0">
                        <Beaker size={28} />
                    </div>
                    <div>
                        <h1 className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight">
                            {t('fertilizerCalc')}
                        </h1>
                        <p className="text-slate-500 font-medium text-sm">
                            18+ crops · exact bag count, subsidized cost, soil adjustment &amp; split schedule
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        onClick={() => navigate('/shops')}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-white border border-slate-200 hover:border-indigo-400 text-slate-700 text-xs font-black uppercase tracking-wider cursor-pointer"
                    >
                        <Store size={14} className="text-indigo-600" /> Find Shops
                    </button>
                    <button
                        type="button"
                        onClick={handleAddToProfit}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-white border border-slate-200 hover:border-emerald-400 text-slate-700 text-xs font-black uppercase tracking-wider cursor-pointer"
                    >
                        <DollarSign size={14} className="text-emerald-600" /> Profit Tracker
                    </button>
                    <button
                        type="button"
                        onClick={handleReset}
                        className="inline-flex items-center gap-1 px-3 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-black uppercase cursor-pointer"
                    >
                        <RotateCcw size={13} /> Reset
                    </button>
                </div>
            </header>

            {notice && (
                <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-2.5 rounded-2xl text-xs font-bold flex items-center gap-2 print:hidden">
                    <CheckCircle2 size={15} className="shrink-0" /> {notice}
                </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Left Column: Inputs */}
                <div className="lg:col-span-5 space-y-5">
                    <div className="bg-white rounded-[2rem] p-6 sm:p-7 border border-slate-100 shadow-sm space-y-6">
                        {/* Crop Selector (Searchable) */}
                        <div className="space-y-2">
                            <label htmlFor="fert-crop" className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                                1. Select Crop ({CROP_NAMES.length} Crops)
                            </label>
                            <CustomDropdown
                                id="fert-crop"
                                value={selectedCrop}
                                options={CROP_NAMES.map(name => ({
                                    value: name,
                                    label: `${CROP_DATA[name].icon}  ${t(name) || name}`,
                                }))}
                                onChange={setSelectedCrop}
                                searchable
                                searchPlaceholder="Search crop (e.g. Tomato, Paddy)..."
                                buttonClassName="bg-emerald-50 border border-emerald-200 text-emerald-900 py-3.5 px-4 rounded-2xl text-sm font-black"
                            />
                        </div>

                        {/* Land Area + Unit Toggle */}
                        <div className="space-y-3">
                            <div className="flex items-center justify-between gap-2">
                                <label htmlFor="fert-area" className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                                    2. Plot Size
                                </label>
                                <div className="flex bg-slate-100 p-0.5 rounded-xl">
                                    {AREA_UNITS.map(u => (
                                        <button
                                            key={u.id}
                                            type="button"
                                            onClick={() => setAreaUnit(u.id)}
                                            className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase cursor-pointer transition-all ${
                                                areaUnit === u.id ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-500'
                                            }`}
                                        >
                                            {u.label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="flex items-center gap-3">
                                <input
                                    id="fert-area"
                                    name="plotSize"
                                    type="number"
                                    min="0.1"
                                    step="0.1"
                                    value={plotSize}
                                    onChange={(e) => setPlotSize(e.target.value)}
                                    className="w-28 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-lg font-black text-slate-900 outline-none focus:border-emerald-500"
                                />
                                <input
                                    id="fert-area-slider"
                                    name="plotSizeSlider"
                                    type="range"
                                    min="0.5"
                                    max={areaUnit === 'guntas' ? 200 : 25}
                                    step="0.5"
                                    value={Math.min(parseFloat(plotSize) || 0.5, areaUnit === 'guntas' ? 200 : 25)}
                                    onChange={(e) => setPlotSize(e.target.value)}
                                    className="flex-1 h-2 bg-slate-100 rounded-lg appearance-none cursor-pointer accent-emerald-600"
                                />
                            </div>
                            <p className="text-[11px] font-bold text-slate-400">
                                Effective area: <strong className="text-slate-700">{calc.acres} acres</strong>
                            </p>
                        </div>

                        {/* Soil Health Card NPK Adjustment */}
                        <div className="space-y-3 pt-4 border-t border-slate-100">
                            <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 flex items-center gap-1.5">
                                <Sparkles size={12} className="text-emerald-600" /> 3. Soil Test Level (Optional)
                            </p>
                            {[
                                { label: 'Nitrogen (N)', value: soilN, setter: setSoilN },
                                { label: 'Phosphorus (P)', value: soilP, setter: setSoilP },
                                { label: 'Potassium (K)', value: soilK, setter: setSoilK },
                            ].map(nutrient => (
                                <div key={nutrient.label} className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-bold text-slate-600">{nutrient.label}</span>
                                    <div className="flex gap-1 bg-slate-50 p-1 rounded-xl border border-slate-100">
                                        {SOIL_LEVELS.map(lvl => (
                                            <button
                                                key={lvl.id}
                                                type="button"
                                                onClick={() => nutrient.setter(lvl.id)}
                                                className={`px-2.5 py-1 rounded-lg text-[10px] font-black cursor-pointer transition-all ${
                                                    nutrient.value === lvl.id
                                                        ? 'bg-emerald-600 text-white shadow-sm'
                                                        : 'text-slate-500 hover:text-slate-800'
                                                }`}
                                            >
                                                {lvl.id === 'low' ? 'Low' : lvl.id === 'medium' ? 'Med' : 'High'}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </div>

                        {/* Mode Toggle */}
                        <div className="space-y-2 pt-4 border-t border-slate-100">
                            <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">4. Fertilizer Plan</p>
                            <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-2xl">
                                {[
                                    { id: 'standard', label: 'Urea + DAP', icon: FlaskConical },
                                    { id: 'ssp', label: 'Urea + SSP', icon: Beaker },
                                    { id: 'organic', label: 'Organic', icon: Leaf },
                                ].map(opt => {
                                    const Icon = opt.icon;
                                    const active = mode === opt.id;
                                    return (
                                        <button
                                            key={opt.id}
                                            type="button"
                                            onClick={() => setMode(opt.id)}
                                            className={`flex flex-col items-center gap-1 py-2.5 px-2 rounded-xl text-[10px] font-black uppercase cursor-pointer transition-all ${
                                                active ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                                            }`}
                                        >
                                            <Icon size={15} />
                                            {opt.label}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                        {/* Save Field Plan */}
                        <div className="space-y-2.5 pt-4 border-t border-slate-100 print:hidden">
                            <label htmlFor="fert-field-name" className="text-[10px] font-black uppercase tracking-widest text-slate-400 flex items-center gap-1.5">
                                <Bookmark size={12} className="text-indigo-600" /> Save This Field Plan
                            </label>
                            <div className="flex gap-2">
                                <input
                                    id="fert-field-name"
                                    name="fieldName"
                                    type="text"
                                    value={fieldName}
                                    onChange={(e) => setFieldName(e.target.value)}
                                    placeholder="e.g. East Field, Borewell Plot"
                                    className="flex-1 min-w-0 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-800 outline-none focus:border-emerald-500"
                                />
                                <button
                                    type="button"
                                    onClick={handleSavePlan}
                                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-emerald-600 text-white text-xs font-black uppercase cursor-pointer transition-colors shrink-0"
                                >
                                    <Save size={13} /> Save
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Saved Field Plans List */}
                    {savedPlans.length > 0 && (
                        <div className="bg-white rounded-[2rem] p-6 border border-slate-100 shadow-sm space-y-3 print:hidden">
                            <h3 className="text-xs font-black uppercase tracking-widest text-slate-500 flex items-center justify-between">
                                <span className="flex items-center gap-1.5"><Bookmark size={13} className="text-emerald-600" /> Saved Field Plans</span>
                                <span className="text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">{savedPlans.length}</span>
                            </h3>
                            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                                {savedPlans.map(plan => (
                                    <div key={plan.id} className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-100 rounded-2xl p-3">
                                        <button
                                            type="button"
                                            onClick={() => handleLoadPlan(plan)}
                                            className="flex-1 min-w-0 text-left cursor-pointer"
                                        >
                                            <p className="text-xs font-black text-slate-900 truncate">{plan.fieldName}</p>
                                            <p className="text-[10px] font-bold text-slate-500 truncate">
                                                {plan.selectedCrop} · {plan.acres} ac · {plan.mode === 'organic' ? 'Organic' : formatINR(plan.totalCost)}
                                            </p>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleDeletePlan(plan.id)}
                                            aria-label={`Delete ${plan.fieldName}`}
                                            className="p-2 rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer shrink-0"
                                        >
                                            <Trash2 size={14} />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                {/* Right Column: Live Output, Bags, Cost & Split Schedule */}
                <div className="lg:col-span-7 space-y-6">
                    {mode === 'organic' ? (
                        <motion.div
                            key="organic"
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="bg-gradient-to-br from-emerald-600 to-teal-700 rounded-[2.25rem] p-7 text-white shadow-xl hover-lift space-y-6"
                        >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <p className="text-[10px] font-black uppercase tracking-widest text-emerald-100">Natural &amp; Bio-Fertilizer Plan</p>
                                    <h2 className="text-2xl font-black text-white mt-0.5">{selectedCrop} · {calc.acres} Acres</h2>
                                </div>
                                <Leaf size={28} className="text-emerald-200" />
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                {[
                                    { label: 'FYM / Well-Rotted Compost', val: `${calc.organic.fymTons} tonnes`, note: 'Mix into soil before sowing' },
                                    { label: 'Vermicompost', val: `${calc.organic.vermiKg} kg`, note: 'Improves soil microbes & moisture' },
                                    { label: 'Neem Cake', val: `${calc.organic.neemCakeKg} kg`, note: 'Controls soil pests & slows N loss' },
                                    { label: 'Recommended Bio-Input', val: calc.organic.bio, note: 'Seed treatment / soil drench' },
                                ].map(item => (
                                    <div key={item.label} className="bg-white/15 backdrop-blur-sm rounded-2xl p-4">
                                        <p className="text-[10px] font-black uppercase tracking-wider text-emerald-100">{item.label}</p>
                                        <p className="text-lg font-black text-white mt-1">{item.val}</p>
                                        <p className="text-[11px] font-medium text-emerald-100/90 mt-0.5">{item.note}</p>
                                    </div>
                                ))}
                            </div>

                            <div className="flex flex-wrap gap-2 pt-2 print:hidden">
                                <button
                                    type="button"
                                    onClick={handleShareWhatsApp}
                                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white text-emerald-800 text-xs font-black uppercase cursor-pointer"
                                >
                                    <Share2 size={14} /> WhatsApp List
                                </button>
                                <button
                                    type="button"
                                    onClick={() => window.print()}
                                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-black uppercase cursor-pointer"
                                >
                                    <Printer size={14} /> Print
                                </button>
                            </div>
                        </motion.div>
                    ) : (
                        <>
                            {/* Total Requirement & Cost Hero */}
                            <motion.div
                                key={mode}
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                className="bg-gradient-to-br from-emerald-600 via-emerald-700 to-teal-800 rounded-[2.25rem] p-7 text-white shadow-xl hover-lift space-y-5"
                            >
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                    <div>
                                        <p className="text-[10px] font-black uppercase tracking-widest text-emerald-100">
                                            {mode === 'ssp' ? 'SSP Alternative Plan' : 'Standard Urea + DAP Plan'}
                                        </p>
                                        <h2 className="text-2xl font-black text-white mt-0.5">
                                            {selectedCrop} · {calc.acres} Acres
                                        </h2>
                                    </div>
                                    <div className="bg-white/15 rounded-2xl px-4 py-2.5 text-right">
                                        <p className="text-[9px] font-black uppercase tracking-widest text-emerald-100">Est. Cost (Exact Qty)</p>
                                        <p className="text-2xl font-black text-white">{formatINR(calc.totalCost)}</p>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                    {calc.lines.map(line => (
                                        <div key={line.key} className="bg-white rounded-2xl p-4 text-slate-900 shadow-sm space-y-2">
                                            <div className="flex items-center justify-between">
                                                <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">{line.name}</span>
                                                <span className={`w-2.5 h-2.5 rounded-full ${line.dot}`} />
                                            </div>
                                            <div>
                                                <span className="text-2xl font-black text-slate-900">{line.kg}</span>
                                                <span className="text-xs font-bold text-slate-400 ml-1">kg</span>
                                            </div>
                                            <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] font-bold">
                                                <span className="inline-flex items-center gap-1 text-emerald-700">
                                                    <ShoppingBag size={12} /> {line.buyBags} bag{line.buyBags === 1 ? '' : 's'} ({line.bagKg}kg)
                                                </span>
                                                <span className="text-slate-600">{formatINR(line.cost)}</span>
                                            </div>
                                        </div>
                                    ))}
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 print:hidden">
                                    <span className="text-[11px] font-bold text-emerald-100">
                                        Rounded full-bag purchase: <strong>{formatINR(calc.totalBagsCost)}</strong>
                                    </span>
                                    <div className="flex flex-wrap gap-2">
                                        <button
                                            type="button"
                                            onClick={handleShareWhatsApp}
                                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white text-emerald-800 text-[11px] font-black uppercase cursor-pointer"
                                        >
                                            <Share2 size={13} /> WhatsApp List
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => window.print()}
                                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-[11px] font-black uppercase cursor-pointer"
                                        >
                                            <Printer size={13} /> Print
                                        </button>
                                    </div>
                                </div>
                            </motion.div>

                            {/* Split Application Schedule */}
                            <div className="bg-white rounded-[2rem] p-6 sm:p-7 border border-slate-100 shadow-sm space-y-4">
                                <div className="flex items-center justify-between">
                                    <h3 className="text-lg font-black text-slate-900 flex items-center gap-2">
                                        <Calendar size={18} className="text-emerald-600" /> Split Application Schedule
                                    </h3>
                                    <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700">
                                        3 Stages
                                    </span>
                                </div>

                                <div className="space-y-3">
                                    {calc.schedule.map((step, i) => (
                                        <div key={step.stage} className="bg-slate-50 border border-slate-100 rounded-2xl p-4 space-y-2">
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <span className="text-xs font-black text-slate-900">{step.stage}</span>
                                                <span className="text-[10px] font-black uppercase tracking-wider text-indigo-600 bg-indigo-50 px-2.5 py-0.5 rounded-full">
                                                    {step.timing}
                                                </span>
                                            </div>
                                            <div className="flex flex-wrap gap-2">
                                                {step.items.map(it => (
                                                    <span key={`${i}_${it}`} className="px-3 py-1 rounded-lg bg-white border border-slate-200 text-xs font-bold text-slate-800">
                                                        {it}
                                                    </span>
                                                ))}
                                            </div>
                                            <p className="text-[11px] font-medium text-slate-500">{step.tip}</p>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </>
                    )}

                    {/* Disclaimer Note */}
                    <div className="bg-amber-50 border border-amber-200 text-amber-900 px-5 py-4 rounded-2xl flex items-start gap-3">
                        <Info size={18} className="shrink-0 mt-0.5 text-amber-700" />
                        <p className="text-xs font-bold leading-relaxed">
                            General baseline guide based on standard Indian agronomic recommendations and indicative subsidized MRPs (Urea ₹266/45kg, DAP ₹1,350/50kg, SSP ₹450/50kg, MOP ₹1,700/50kg). For exact dosage, follow your local Krishi Vigyan Kendra (KVK) or Soil Health Card.
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default FertilizerCalculator;
