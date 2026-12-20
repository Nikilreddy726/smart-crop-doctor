import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import {
    FileText, ChevronRight, Landmark, BadgeCheck, X, FileCheck,
    RefreshCw, Search, ShieldCheck, Bookmark, Phone, Printer,
    Sparkles, CheckSquare, Square, Share2, RotateCcw, MapPin, ListChecks,
    MessageSquare, ExternalLink, ClipboardCheck, ChevronDown, Check
} from 'lucide-react';
import { useLanguage } from '../services/LanguageContext';
import { useAuth } from '../services/AuthContext';
import { getSchemes } from '../services/api';

const CATEGORIES = [
    'All',
    'Income Support',
    'Insurance',
    'Loans / Credit',
    'Solar / Subsidies',
    'Equipment',
    'Pension',
];

const STATES = [
    'All India',
    'Andhra Pradesh',
    'Bihar',
    'Gujarat',
    'Haryana',
    'Karnataka',
    'Kerala',
    'Madhya Pradesh',
    'Maharashtra',
    'Odisha',
    'Punjab',
    'Rajasthan',
    'Tamil Nadu',
    'Telangana',
    'Uttar Pradesh',
    'West Bengal',
];

const APP_STATUSES = [
    { id: 'not_started', label: 'Not Started', dot: 'bg-slate-400', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
    { id: 'applied', label: 'Applied', dot: 'bg-blue-500', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
    { id: 'approved', label: 'Approved', dot: 'bg-emerald-500', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
];

const CustomDropdown = ({
    id,
    value,
    options,
    onChange,
    buttonClassName = '',
    menuClassName = '',
    align = 'left',
    icon: Icon = null,
    placeholder = 'Select...',
}) => {
    const [open, setOpen] = useState(false);
    const wrapRef = React.useRef(null);

    const normalized = options.map(opt =>
        typeof opt === 'string' ? { value: opt, label: opt } : { value: opt.id ?? opt.value, label: opt.label, dot: opt.dot }
    );
    const selected = normalized.find(o => o.value === value) || normalized[0];

    useEffect(() => {
        if (!open) return;
        const onClickOutside = (e) => {
            if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
        };
        const onKey = (e) => {
            if (e.key === 'Escape') setOpen(false);
        };
        document.addEventListener('mousedown', onClickOutside);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('mousedown', onClickOutside);
            document.removeEventListener('keydown', onKey);
        };
    }, [open]);

    return (
        <div ref={wrapRef} className="relative">
            <button
                id={id}
                type="button"
                aria-haspopup="listbox"
                aria-expanded={open}
                onClick={() => setOpen(v => !v)}
                className={`w-full flex items-center justify-between gap-2 transition-all cursor-pointer select-none ${buttonClassName}`}
            >
                <span className="flex items-center gap-2 truncate">
                    {Icon && <Icon size={14} className="shrink-0 opacity-80" />}
                    {selected?.dot && <span className={`w-2 h-2 rounded-full shrink-0 ${selected.dot}`} />}
                    <span className="truncate">{selected?.label || placeholder}</span>
                </span>
                <ChevronDown
                    size={15}
                    className={`shrink-0 opacity-65 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
                />
            </button>

            <AnimatePresence>
                {open && (
                    <motion.ul
                        role="listbox"
                        initial={{ opacity: 0, y: 6, scale: 0.97 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 4, scale: 0.97 }}
                        transition={{ duration: 0.14 }}
                        className={`absolute z-40 mt-2 min-w-full bg-white rounded-2xl border border-slate-200 shadow-2xl shadow-slate-900/15 p-1.5 max-h-60 overflow-y-auto scrollbar-hide ${
                            align === 'right' ? 'right-0' : 'left-0'
                        } ${menuClassName}`}
                    >
                        {normalized.map(opt => {
                            const active = opt.value === value;
                            return (
                                <li key={opt.value}>
                                    <button
                                        type="button"
                                        role="option"
                                        aria-selected={active}
                                        onClick={() => { onChange(opt.value); setOpen(false); }}
                                        className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-left text-xs font-bold transition-all ${
                                            active
                                                ? 'bg-emerald-50 text-emerald-700'
                                                : 'text-slate-700 hover:bg-slate-50'
                                        }`}
                                    >
                                        <span className="flex items-center gap-2 truncate">
                                            {opt.dot && <span className={`w-2 h-2 rounded-full shrink-0 ${opt.dot}`} />}
                                            <span className="truncate">{opt.label}</span>
                                        </span>
                                        {active && <Check size={14} className="text-emerald-600 shrink-0" />}
                                    </button>
                                </li>
                            );
                        })}
                    </motion.ul>
                )}
            </AnimatePresence>
        </div>
    );
};

const LAND_SIZES = [
    { id: 'any', label: 'Any Landholding' },
    { id: 'tenant', label: 'Landless / Tenant' },
    { id: 'small', label: 'Small (< 2 ha)' },
    { id: 'medium', label: 'Medium / Large' },
];

const FALLBACK_SCHEMES = [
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
        steps: ['Register at pmfby.gov.in, bank branch, or CSC before season cut-off.', 'Select your state, district, and notified crop.', 'Pay the farmer share of the premium.', 'Report crop loss within 72 hours via app or helpline 14447.']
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
        details: 'Short-term credit for seeds, fertilizers, pesticides, and harvest costs with interest subvention for prompt repayment.',
        docs: ['KCC Application Form', 'Aadhaar & PAN / ID Proof', 'Land Documents / Lease Agreement', '2 Passport Photos'],
        steps: ['Collect KCC form from your bank branch.', 'Submit ID, land/lease documents, and crop plan.', 'Bank verifies eligibility and sanctions credit limit.', 'Receive KCC card for seasonal withdrawals.']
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
        details: 'Subsidies for installing standalone solar agriculture pumps and solarizing existing grid-connected irrigation pumps.',
        docs: ['Aadhaar Card', 'Land Ownership Papers', 'Bank Account Passbook', 'Existing Electricity Bill (if solarizing)'],
        steps: ['Apply on your state renewable energy portal linked from pmkusum.mnre.gov.in.', 'Choose pump capacity and approved vendor.', 'Pay farmer contribution share after approval.', 'Vendor installs pump and subsidy settles automatically.']
    }
];

const isOfficialPortal = (url = '') =>
    /\.gov\.in|\.nic\.in|maandhan\.in/i.test(url);

const getSchemeKey = (scheme) => scheme.id || scheme.title;

const GovernmentSchemes = () => {
    const { t, translations, en } = useLanguage();
    const { user } = useAuth();
    const navigate = useNavigate();

    const savedKey = user ? `saved_schemes_${user.uid}` : 'saved_schemes_guest';
    const docsKey = user ? `scheme_docs_${user.uid}` : 'scheme_docs_guest';
    const statusKey = user ? `scheme_status_${user.uid}` : 'scheme_status_guest';

    const [schemes, setSchemes] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedScheme, setSelectedScheme] = useState(null);

    // Filters & tabs
    const [viewMode, setViewMode] = useState('all'); // 'all' | 'saved'
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedCategory, setSelectedCategory] = useState('All');
    const [selectedState, setSelectedState] = useState('All India');

    // Quick Eligibility Checker
    const [quizState, setQuizState] = useState('All India');
    const [quizLand, setQuizLand] = useState('any');
    const [quizNeed, setQuizNeed] = useState('All');
    const [quizActive, setQuizActive] = useState(false);

    const [savedIds, setSavedIds] = useState(() => {
        try {
            const raw = localStorage.getItem(savedKey);
            const arr = raw ? JSON.parse(raw) : [];
            return new Set(Array.isArray(arr) ? arr : []);
        } catch {
            return new Set();
        }
    });

    const [checkedDocs, setCheckedDocs] = useState(() => {
        try {
            const raw = localStorage.getItem(docsKey);
            return raw ? JSON.parse(raw) : {};
        } catch {
            return {};
        }
    });

    const [appStatuses, setAppStatuses] = useState(() => {
        try {
            const raw = localStorage.getItem(statusKey);
            return raw ? JSON.parse(raw) : {};
        } catch {
            return {};
        }
    });

    useEffect(() => {
        try {
            localStorage.setItem(statusKey, JSON.stringify(appStatuses));
        } catch {
            // ignore storage errors
        }
    }, [appStatuses, statusKey]);

    useEffect(() => {
        try {
            localStorage.setItem(savedKey, JSON.stringify(Array.from(savedIds)));
        } catch {
            // ignore storage errors
        }
    }, [savedIds, savedKey]);

    useEffect(() => {
        try {
            localStorage.setItem(docsKey, JSON.stringify(checkedDocs));
        } catch {
            // ignore storage errors
        }
    }, [checkedDocs, docsKey]);

    useEffect(() => {
        let mounted = true;
        const fetchSchemes = async () => {
            try {
                const data = await getSchemes();
                if (!mounted) return;
                if (Array.isArray(data) && data.length > 0) {
                    setSchemes(data);
                } else {
                    setSchemes(FALLBACK_SCHEMES.length > 0 ? FALLBACK_SCHEMES : (translations?.schemesData || en?.schemesData || []));
                }
            } catch {
                if (!mounted) return;
                setSchemes(FALLBACK_SCHEMES.length > 0 ? FALLBACK_SCHEMES : (translations?.schemesData || en?.schemesData || []));
            } finally {
                if (mounted) setLoading(false);
            }
        };
        fetchSchemes();
        return () => { mounted = false; };
    }, [translations, en]);

    const toggleSave = (scheme) => {
        const key = getSchemeKey(scheme);
        setSavedIds(prev => {
            const next = new Set(prev);
            if (next.has(key)) next.delete(key);
            else next.add(key);
            return next;
        });
    };

    const toggleDoc = (scheme, docName) => {
        const sKey = getSchemeKey(scheme);
        setCheckedDocs(prev => {
            const current = Array.isArray(prev[sKey]) ? prev[sKey] : [];
            const exists = current.includes(docName);
            return {
                ...prev,
                [sKey]: exists ? current.filter(d => d !== docName) : [...current, docName]
            };
        });
    };

    const setSchemeStatus = (scheme, statusId) => {
        const sKey = getSchemeKey(scheme);
        setAppStatuses(prev => ({ ...prev, [sKey]: statusId }));
        // Automatically save scheme if farmer marks it Applied or Approved
        if (statusId !== 'not_started') {
            setSavedIds(prev => {
                if (prev.has(sKey)) return prev;
                const next = new Set(prev);
                next.add(sKey);
                return next;
            });
        }
    };

    const getStatusMeta = (statusId) =>
        APP_STATUSES.find(s => s.id === statusId) || APP_STATUSES[0];

    const savedSummary = useMemo(() => {
        const savedList = schemes.filter(s => savedIds.has(getSchemeKey(s)));
        let appliedCount = 0;
        let approvedCount = 0;
        let docsReady = 0;
        let docsTotal = 0;
        savedList.forEach(s => {
            const k = getSchemeKey(s);
            const st = appStatuses[k] || 'not_started';
            if (st === 'applied') appliedCount++;
            if (st === 'approved') approvedCount++;
            const dList = s.docs || [];
            docsTotal += dList.length;
            docsReady += dList.filter(d => (checkedDocs[k] || []).includes(d)).length;
        });
        return { count: savedList.length, appliedCount, approvedCount, docsReady, docsTotal };
    }, [schemes, savedIds, appStatuses, checkedDocs]);

    const matchesEligibility = useMemo(() => {
        return (scheme) => {
            if (!quizActive) return false;
            const states = Array.isArray(scheme.states) ? scheme.states : ['All'];
            const stateMatch = quizState === 'All India' || states.includes('All') || states.includes(quizState);
            const landSizes = Array.isArray(scheme.landSizes) ? scheme.landSizes : ['all'];
            const landMatch = quizLand === 'any' || landSizes.includes('all') || landSizes.includes(quizLand);
            const needMatch = quizNeed === 'All' || scheme.category === quizNeed;
            return stateMatch && landMatch && needMatch;
        };
    }, [quizActive, quizState, quizLand, quizNeed]);

    const filteredSchemes = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return schemes
            .filter(scheme => {
                const key = getSchemeKey(scheme);
                if (viewMode === 'saved' && !savedIds.has(key)) return false;

                if (selectedCategory !== 'All' && (scheme.category || '') !== selectedCategory) return false;

                const schemeStates = Array.isArray(scheme.states) ? scheme.states : ['All'];
                if (selectedState !== 'All India' && !schemeStates.includes('All') && !schemeStates.includes(selectedState)) {
                    return false;
                }

                if (quizActive && !matchesEligibility(scheme)) return false;

                if (!q) return true;
                return (
                    (scheme.title || '').toLowerCase().includes(q) ||
                    (scheme.provider || '').toLowerCase().includes(q) ||
                    (scheme.benefit || '').toLowerCase().includes(q) ||
                    (scheme.eligibility || '').toLowerCase().includes(q) ||
                    (scheme.details || '').toLowerCase().includes(q)
                );
            })
            .sort((a, b) => {
                if (quizActive) {
                    const aBest = matchesEligibility(a) ? 1 : 0;
                    const bBest = matchesEligibility(b) ? 1 : 0;
                    return bBest - aBest;
                }
                return 0;
            });
    }, [schemes, viewMode, savedIds, selectedCategory, selectedState, searchQuery, quizActive, matchesEligibility]);

    const resetQuiz = () => {
        setQuizState('All India');
        setQuizLand('any');
        setQuizNeed('All');
        setQuizActive(false);
    };

    const getWhatsappUrl = (scheme) =>
        `https://wa.me/?text=${encodeURIComponent(
            `*${scheme.title}*\nBenefit: ${scheme.benefit}\nEligibility: ${scheme.eligibility}\nHelpline: ${scheme.helpline || '1800-180-1551'}\nApply officially: ${scheme.link}`
        )}`;

    const selectedDocs = selectedScheme ? (selectedScheme.docs || []) : [];
    const selectedChecked = selectedScheme ? (checkedDocs[getSchemeKey(selectedScheme)] || []) : [];
    const readyCount = selectedDocs.filter(d => selectedChecked.includes(d)).length;

    return (
        <div className="max-w-6xl mx-auto space-y-8 pb-24 px-2 sm:px-4">
            {/* HEADER */}
            <header className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div className="space-y-2">
                    <h1 className="text-3xl sm:text-5xl font-black text-slate-900 tracking-tighter">
                        {t('schemesTitle') || 'Government Schemes'}
                    </h1>
                    <p className="text-slate-500 font-semibold tracking-wide uppercase text-xs">
                        {t('schemesSubtitle') || 'Verified Central & State Subsidies, Loans, Insurance & Support'}
                    </p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <span className="inline-flex items-center gap-1.5 bg-emerald-50 text-emerald-700 border border-emerald-200 px-3 py-1.5 rounded-full text-[11px] font-black">
                        <ShieldCheck size={14} /> Official Portals
                    </span>
                    <span className="inline-flex items-center gap-1.5 bg-slate-100 text-slate-700 px-3 py-1.5 rounded-full text-[11px] font-black">
                        {schemes.length} Schemes Available
                    </span>
                </div>
            </header>

            {/* 3-TAP ELIGIBILITY CHECKER */}
            <section className="bg-gradient-to-br from-emerald-700 via-emerald-800 to-green-900 rounded-[2rem] p-5 sm:p-7 text-white shadow-xl">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                    <div>
                        <h2 className="text-lg sm:text-xl font-black text-white flex items-center gap-2">
                            <Sparkles size={18} className="text-amber-300" /> Check My Eligibility (3 Taps)
                        </h2>
                        <p className="text-emerald-100/80 text-xs font-semibold mt-0.5">
                            Pick your state, landholding, and need to highlight your best matching schemes.
                        </p>
                    </div>
                    {quizActive && (
                        <button
                            type="button"
                            onClick={resetQuiz}
                            className="inline-flex items-center gap-1.5 bg-white/15 hover:bg-white/25 text-white px-3.5 py-2 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all"
                        >
                            <RotateCcw size={13} /> Reset Match
                        </button>
                    )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <div>
                        <label htmlFor="quiz-state" className="block text-[10px] font-black uppercase tracking-widest text-emerald-200 mb-1.5">
                            Your State
                        </label>
                        <CustomDropdown
                            id="quiz-state"
                            value={quizState}
                            options={STATES}
                            onChange={setQuizState}
                            icon={MapPin}
                            buttonClassName="bg-white hover:bg-emerald-50 text-slate-900 rounded-xl px-3.5 py-2.5 text-xs font-bold shadow-sm border border-white/60"
                            menuClassName="w-56"
                        />
                    </div>
                    <div>
                        <label htmlFor="quiz-land" className="block text-[10px] font-black uppercase tracking-widest text-emerald-200 mb-1.5">
                            Land Size
                        </label>
                        <CustomDropdown
                            id="quiz-land"
                            value={quizLand}
                            options={LAND_SIZES}
                            onChange={setQuizLand}
                            buttonClassName="bg-white hover:bg-emerald-50 text-slate-900 rounded-xl px-3.5 py-2.5 text-xs font-bold shadow-sm border border-white/60"
                        />
                    </div>
                    <div>
                        <label htmlFor="quiz-need" className="block text-[10px] font-black uppercase tracking-widest text-emerald-200 mb-1.5">
                            What Do You Need?
                        </label>
                        <CustomDropdown
                            id="quiz-need"
                            value={quizNeed}
                            options={CATEGORIES.map(c => ({ id: c, label: c === 'All' ? 'Any Support' : c }))}
                            onChange={setQuizNeed}
                            buttonClassName="bg-white hover:bg-emerald-50 text-slate-900 rounded-xl px-3.5 py-2.5 text-xs font-bold shadow-sm border border-white/60"
                        />
                    </div>
                    <div className="flex items-end">
                        <button
                            type="button"
                            onClick={() => {
                                setViewMode('all');
                                setSelectedCategory('All');
                                setSelectedState('All India');
                                setQuizActive(true);
                            }}
                            className="w-full bg-amber-400 hover:bg-amber-300 text-slate-900 py-2.5 px-4 rounded-xl font-black text-xs uppercase tracking-wider shadow-lg transition-all active:scale-95"
                        >
                            Find My Schemes
                        </button>
                    </div>
                </div>
            </section>

            {/* SEARCH + STATE + SAVED BAR */}
            <div className="space-y-3">
                <div className="flex flex-col sm:flex-row gap-3">
                    <div className="flex-1 flex items-center gap-3 bg-white border border-slate-200 rounded-2xl px-4 py-3 shadow-sm focus-within:border-emerald-400 focus-within:ring-2 focus-within:ring-emerald-100">
                        <Search size={18} className="text-slate-400 shrink-0" />
                        <input
                            id="scheme-search"
                            name="scheme-search"
                            type="text"
                            value={searchQuery}
                            onChange={e => setSearchQuery(e.target.value)}
                            placeholder="Search PM-Kisan, insurance, solar pump, loan..."
                            className="w-full bg-transparent outline-none text-sm font-semibold text-slate-700 placeholder:text-slate-300"
                        />
                        {searchQuery && (
                            <button type="button" onClick={() => setSearchQuery('')}>
                                <X size={16} className="text-slate-400 hover:text-slate-600" />
                            </button>
                        )}
                    </div>

                    <div className="sm:w-52 shrink-0">
                        <CustomDropdown
                            id="scheme-state-filter"
                            value={selectedState}
                            options={STATES}
                            onChange={(val) => { setSelectedState(val); setQuizActive(false); }}
                            icon={MapPin}
                            buttonClassName="h-full bg-white hover:border-emerald-400 border border-slate-200 rounded-2xl px-4 py-3 text-xs font-black text-slate-700 shadow-sm"
                            menuClassName="w-56"
                            align="right"
                        />
                    </div>

                    <div className="flex bg-white border border-slate-200 rounded-2xl p-1 shadow-sm shrink-0">
                        <button
                            type="button"
                            onClick={() => setViewMode('all')}
                            className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wide transition-all ${
                                viewMode === 'all' ? 'bg-slate-900 text-white' : 'text-slate-500 hover:text-slate-800'
                            }`}
                        >
                            All
                        </button>
                        <button
                            type="button"
                            onClick={() => setViewMode('saved')}
                            className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wide transition-all flex items-center gap-1.5 ${
                                viewMode === 'saved' ? 'bg-amber-500 text-white' : 'text-slate-500 hover:text-slate-800'
                            }`}
                        >
                            <Bookmark size={13} className={viewMode === 'saved' ? 'fill-white' : ''} /> Saved ({savedIds.size})
                        </button>
                    </div>
                </div>

                {/* CATEGORY CHIPS */}
                <div className="flex flex-wrap gap-2">
                    {CATEGORIES.map(cat => (
                        <button
                            key={cat}
                            type="button"
                            onClick={() => { setSelectedCategory(cat); setQuizActive(false); }}
                            className={`px-4 py-2 rounded-full text-xs font-bold border transition-all ${
                                selectedCategory === cat && !quizActive
                                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                                    : 'bg-white text-slate-600 border-slate-200 hover:border-emerald-300'
                            }`}
                        >
                            {cat}
                        </button>
                    ))}
                </div>
            </div>

            {/* SAVED SCHEMES SUMMARY BANNER */}
            {viewMode === 'saved' && savedSummary.count > 0 && (
                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-amber-500 text-white rounded-xl flex items-center justify-center shrink-0">
                            <ClipboardCheck size={20} />
                        </div>
                        <div>
                            <p className="text-xs font-black uppercase tracking-wider text-amber-800">
                                Your Saved Schemes Summary
                            </p>
                            <p className="text-xs font-semibold text-amber-900/80">
                                Track applications and gather documents before visiting a bank or CSC.
                            </p>
                        </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <span className="bg-white border border-amber-200 px-3 py-1.5 rounded-xl text-xs font-black text-slate-800">
                            Saved: {savedSummary.count}
                        </span>
                        <span className="bg-blue-50 border border-blue-200 px-3 py-1.5 rounded-xl text-xs font-black text-blue-700">
                            Applied: {savedSummary.appliedCount}
                        </span>
                        <span className="bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl text-xs font-black text-emerald-700">
                            Approved: {savedSummary.approvedCount}
                        </span>
                        <span className="bg-white border border-emerald-200 px-3 py-1.5 rounded-xl text-xs font-black text-emerald-700">
                            Docs Ready: {savedSummary.docsReady}/{savedSummary.docsTotal}
                        </span>
                    </div>
                </div>
            )}

            {/* SCHEMES GRID */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {loading ? (
                    <div className="col-span-full flex flex-col items-center justify-center py-20 gap-4">
                        <RefreshCw className="w-10 h-10 text-green-500 animate-spin" />
                        <p className="text-slate-400 font-black uppercase tracking-widest text-xs">
                            {t('loadingRecords') || 'Loading Schemes...'}
                        </p>
                    </div>
                ) : filteredSchemes.length > 0 ? (
                    filteredSchemes.map((item, idx) => {
                        const key = getSchemeKey(item);
                        const isSaved = savedIds.has(key);
                        const isBestMatch = quizActive && matchesEligibility(item);
                        const official = isOfficialPortal(item.link);
                        const docsTotal = (item.docs || []).length;
                        const docsDone = (item.docs || []).filter(d => (checkedDocs[key] || []).includes(d)).length;

                        return (
                            <motion.div
                                key={key}
                                initial={{ opacity: 0, y: 12 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: Math.min(idx * 0.03, 0.25) }}
                                className={`group bg-white rounded-[2rem] p-6 sm:p-8 flex flex-col justify-between border shadow-sm hover:shadow-xl transition-all ${
                                    isBestMatch ? 'border-emerald-400 ring-2 ring-emerald-100' : 'border-slate-200 hover:border-emerald-300'
                                }`}
                            >
                                <div className="space-y-4">
                                    {/* Top Row */}
                                    <div className="flex justify-between items-start gap-2">
                                        <div className="bg-emerald-50 p-3.5 rounded-2xl text-emerald-600 shrink-0">
                                            <Landmark size={26} />
                                        </div>
                                        <div className="flex flex-wrap justify-end items-center gap-1.5">
                                            {isBestMatch && (
                                                <span className="px-2.5 py-1 bg-emerald-600 text-white rounded-full text-[9px] font-black uppercase tracking-wider">
                                                    Best Match
                                                </span>
                                            )}
                                            <span className={`px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-wider ${
                                                item.level === 'State' ? 'bg-indigo-50 text-indigo-700' : 'bg-slate-100 text-slate-600'
                                            }`}>
                                                {item.level === 'State' ? (item.states?.[0] || 'State') : 'Central'}
                                            </span>
                                            {item.status && (
                                                <span className="px-2.5 py-1 bg-amber-50 text-amber-700 rounded-full text-[9px] font-black uppercase tracking-wider">
                                                    {item.status}
                                                </span>
                                            )}
                                            <button
                                                type="button"
                                                onClick={() => toggleSave(item)}
                                                className={`p-2 rounded-xl border transition-all ${
                                                    isSaved ? 'bg-amber-50 border-amber-300 text-amber-600' : 'bg-white border-slate-200 text-slate-400 hover:text-amber-500'
                                                }`}
                                                title={isSaved ? 'Remove bookmark' : 'Save scheme'}
                                            >
                                                <Bookmark size={15} className={isSaved ? 'fill-amber-500' : ''} />
                                            </button>
                                        </div>
                                    </div>

                                    {/* Title & Benefit */}
                                    <div className="space-y-1.5">
                                        <div className="flex flex-wrap items-center gap-2">
                                            {item.category && (
                                                <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                                                    {item.category}
                                                </span>
                                            )}
                                            {official && (
                                                <span className="inline-flex items-center gap-1 text-[10px] font-black text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                                                    <ShieldCheck size={11} /> Official Portal
                                                </span>
                                            )}
                                        </div>
                                        <h3 className="text-2xl font-black text-slate-900 leading-tight group-hover:text-emerald-700 transition-colors">
                                            {item.title}
                                        </h3>
                                        <div className="flex items-center gap-1.5 text-emerald-600 font-black text-sm">
                                            <BadgeCheck size={17} /> {item.benefit}
                                        </div>
                                    </div>

                                    {/* Eligibility & Helpline */}
                                    <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                                        <div>
                                            <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest block">
                                                {t('eligibilityLabel') || 'Eligibility'}
                                            </span>
                                            <span className="text-slate-700 font-bold">{item.eligibility}</span>
                                        </div>
                                        {item.helpline && (
                                            <a
                                                href={`tel:${item.helpline}`}
                                                className="inline-flex items-center gap-1 bg-slate-50 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 border border-slate-200 px-2.5 py-1.5 rounded-xl font-black text-[10px] transition-all"
                                            >
                                                <Phone size={11} /> {item.helpline}
                                            </a>
                                        )}
                                    </div>

                                    {(() => {
                                        const curStatus = appStatuses[key] || 'not_started';
                                        const meta = getStatusMeta(curStatus);
                                        return (
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <div className="flex items-center gap-2">
                                                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Status:</span>
                                                    <div className="w-36">
                                                        <CustomDropdown
                                                            id={`scheme-status-${key}`}
                                                            value={curStatus}
                                                            options={APP_STATUSES}
                                                            onChange={(val) => setSchemeStatus(item, val)}
                                                            buttonClassName={`text-[10px] font-black px-2.5 py-1.5 rounded-xl border ${meta.cls}`}
                                                            menuClassName="w-40"
                                                        />
                                                    </div>
                                                </div>
                                                {docsDone > 0 && docsTotal > 0 && (
                                                    <span className="text-[10px] font-black text-emerald-700 bg-emerald-50 rounded-lg px-2.5 py-1">
                                                        Docs: {docsDone}/{docsTotal}
                                                    </span>
                                                )}
                                            </div>
                                        );
                                    })()}
                                </div>

                                {/* Actions */}
                                <div className="flex flex-wrap gap-2 pt-6">
                                    <a
                                        href={item.link}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="flex-1 min-w-[130px] btn-primary py-3 flex items-center justify-center gap-1.5 text-xs uppercase tracking-wider"
                                    >
                                        {t('applyNow') || 'Apply Now'} <ChevronRight size={16} />
                                    </a>
                                    <button
                                        type="button"
                                        onClick={() => setSelectedScheme(item)}
                                        className="btn-outline py-3 px-4 flex items-center justify-center gap-1.5 text-xs uppercase tracking-wider"
                                    >
                                        <FileText size={15} /> {t('details') || 'Details'}
                                    </button>
                                    <a
                                        href={getWhatsappUrl(item)}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="py-3 px-3.5 rounded-2xl bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white border border-emerald-200 flex items-center justify-center transition-all"
                                        title="Share on WhatsApp"
                                    >
                                        <Share2 size={15} />
                                    </a>
                                </div>
                            </motion.div>
                        );
                    })
                ) : (
                    <div className="col-span-full bg-white rounded-3xl border-2 border-dashed border-slate-200 p-16 text-center space-y-3">
                        <Landmark className="w-12 h-12 text-slate-200 mx-auto" />
                        <p className="text-slate-500 font-black uppercase tracking-widest text-xs">
                            {viewMode === 'saved' ? 'No saved schemes yet' : 'No schemes match your filters'}
                        </p>
                        <button
                            type="button"
                            onClick={() => {
                                setViewMode('all');
                                setSelectedCategory('All');
                                setSelectedState('All India');
                                setSearchQuery('');
                                resetQuiz();
                            }}
                            className="bg-emerald-600 text-white px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider hover:bg-emerald-700"
                        >
                            Show All Schemes
                        </button>
                    </div>
                )}
            </div>

            {/* DETAILS MODAL WITH STEP-BY-STEP GUIDE & INTERACTIVE DOCUMENT CHECKLIST */}
            <AnimatePresence>
                {selectedScheme && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center px-3 py-4">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
                            onClick={() => setSelectedScheme(null)}
                        />
                        <motion.div
                            initial={{ scale: 0.92, opacity: 0, y: 18 }}
                            animate={{ scale: 1, opacity: 1, y: 0 }}
                            exit={{ scale: 0.92, opacity: 0, y: 18 }}
                            className="bg-white rounded-[2rem] p-6 sm:p-10 w-full max-w-2xl relative z-10 shadow-2xl max-h-[88vh] overflow-y-auto scrollbar-hide"
                        >
                            <div className="flex justify-between items-start gap-3 mb-6">
                                <div className="space-y-2">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="px-3 py-1 bg-emerald-100 text-emerald-700 rounded-full text-[10px] font-black uppercase tracking-widest">
                                            {selectedScheme.provider}
                                        </span>
                                        <span className="px-3 py-1 bg-slate-100 text-slate-600 rounded-full text-[10px] font-black uppercase tracking-widest">
                                            {selectedScheme.benefit}
                                        </span>
                                        {isOfficialPortal(selectedScheme.link) && (
                                            <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-50 text-emerald-700 rounded-full text-[10px] font-black">
                                                <ShieldCheck size={12} /> Verified Official Site
                                            </span>
                                        )}
                                    </div>
                                    <h2 className="text-2xl sm:text-3xl font-black text-slate-900 leading-tight">
                                        {selectedScheme.title}
                                    </h2>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setSelectedScheme(null)}
                                    className="p-2.5 bg-slate-50 hover:bg-slate-100 rounded-full transition-colors shrink-0"
                                >
                                    <X size={20} className="text-slate-500" />
                                </button>
                            </div>

                            <div className="space-y-6">
                                {/* About */}
                                <div>
                                    <h4 className="flex items-center gap-2 text-xs font-black text-emerald-700 uppercase tracking-widest mb-2">
                                        <FileText size={16} /> {t('aboutScheme') || 'About This Scheme'}
                                    </h4>
                                    <p className="text-slate-600 font-medium leading-relaxed text-sm sm:text-base">
                                        {selectedScheme.details}
                                    </p>
                                </div>

                                {/* Step-by-step How to Apply */}
                                {selectedScheme.steps?.length > 0 && (
                                    <div className="bg-emerald-50/70 rounded-2xl p-5 border border-emerald-100 space-y-3">
                                        <h4 className="flex items-center gap-2 text-xs font-black text-emerald-800 uppercase tracking-widest">
                                            <ListChecks size={16} /> How to Apply (Step-by-Step)
                                        </h4>
                                        <ol className="space-y-2">
                                            {selectedScheme.steps.map((step, i) => (
                                                <li key={i} className="flex items-start gap-3 text-xs sm:text-sm font-semibold text-slate-700">
                                                    <span className="w-6 h-6 rounded-full bg-emerald-600 text-white text-[11px] font-black flex items-center justify-center shrink-0 mt-0.5">
                                                        {i + 1}
                                                    </span>
                                                    <span>{step}</span>
                                                </li>
                                            ))}
                                        </ol>
                                    </div>
                                )}

                                {/* Interactive Document Checklist */}
                                <div className="bg-slate-50 rounded-2xl p-5 border border-slate-100 space-y-3">
                                    <div className="flex items-center justify-between gap-2">
                                        <h4 className="flex items-center gap-2 text-xs font-black text-slate-900 uppercase tracking-widest">
                                            <FileCheck size={16} /> {t('reqDocs') || 'Required Documents Checklist'}
                                        </h4>
                                        <span className="text-[11px] font-black text-emerald-700">
                                            {readyCount} / {selectedDocs.length} Ready
                                        </span>
                                    </div>
                                    <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                                        <div
                                            className="h-full bg-emerald-500 rounded-full transition-all"
                                            style={{ width: `${selectedDocs.length ? (readyCount / selectedDocs.length) * 100 : 0}%` }}
                                        />
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                                        {selectedDocs.map((doc, i) => {
                                            const checked = selectedChecked.includes(doc);
                                            return (
                                                <button
                                                    key={i}
                                                    type="button"
                                                    onClick={() => toggleDoc(selectedScheme, doc)}
                                                    className={`flex items-center gap-2.5 p-3 rounded-xl border text-left transition-all ${
                                                        checked
                                                            ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                                                            : 'bg-white border-slate-200 text-slate-700 hover:border-emerald-300'
                                                    }`}
                                                >
                                                    {checked ? (
                                                        <CheckSquare size={16} className="text-emerald-600 shrink-0" />
                                                    ) : (
                                                        <Square size={16} className="text-slate-400 shrink-0" />
                                                    )}
                                                    <span className="text-xs font-bold">{doc}</span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>

                                {/* Application Status Tracker inside modal */}
                                <div className="bg-slate-50 rounded-2xl p-4 border border-slate-100 flex flex-wrap items-center justify-between gap-3">
                                    <span className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                                        <ClipboardCheck size={15} className="text-emerald-600" /> Application Status
                                    </span>
                                    <div className="flex flex-wrap gap-1.5">
                                        {APP_STATUSES.map(st => {
                                            const active = (appStatuses[getSchemeKey(selectedScheme)] || 'not_started') === st.id;
                                            return (
                                                <button
                                                    key={st.id}
                                                    type="button"
                                                    onClick={() => setSchemeStatus(selectedScheme, st.id)}
                                                    className={`px-3 py-1.5 rounded-xl text-[11px] font-black border transition-all ${
                                                        active ? `${st.cls} ring-2 ring-offset-1 ring-emerald-200` : 'bg-white text-slate-500 border-slate-200 hover:border-slate-400'
                                                    }`}
                                                >
                                                    {st.label}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>

                                {/* Modal Footer Actions */}
                                <div className="flex flex-wrap gap-2.5 pt-2">
                                    <a
                                        href={selectedScheme.link}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="flex-1 min-w-[180px] btn-primary py-3.5 flex items-center justify-center gap-2 text-sm shadow-lg shadow-green-200"
                                    >
                                        {t('applyWebsite') || 'Apply on Official Portal'} <ChevronRight size={18} />
                                    </a>
                                    <a
                                        href="https://locator.csccloud.in/"
                                        target="_blank"
                                        rel="noreferrer"
                                        className="btn-outline py-3.5 px-4 flex items-center justify-center gap-1.5 text-xs font-black"
                                        title="Find nearest Common Service Center"
                                    >
                                        <ExternalLink size={14} /> Nearest CSC
                                    </a>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            const title = selectedScheme.title;
                                            const benefit = selectedScheme.benefit;
                                            setSelectedScheme(null);
                                            navigate('/community', {
                                                state: {
                                                    prefillPost: {
                                                        type: 'help',
                                                        crops: [],
                                                        content: `Hi everyone! Has anyone applied for "${title}" (${benefit})? Please share how long approval took or any tips for documents.`
                                                    }
                                                }
                                            });
                                        }}
                                        className="py-3.5 px-4 rounded-2xl bg-blue-50 hover:bg-blue-600 text-blue-700 hover:text-white border border-blue-200 flex items-center justify-center gap-1.5 text-xs font-black transition-all"
                                    >
                                        <MessageSquare size={14} /> Ask Community
                                    </button>
                                    {selectedScheme.helpline && (
                                        <a
                                            href={`tel:${selectedScheme.helpline}`}
                                            className="btn-outline py-3.5 px-4 flex items-center justify-center gap-1.5 text-xs font-black"
                                        >
                                            <Phone size={15} /> {selectedScheme.helpline}
                                        </a>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => window.print()}
                                        className="btn-outline py-3.5 px-4 flex items-center justify-center gap-1.5 text-xs font-black"
                                        title="Print checklist"
                                    >
                                        <Printer size={15} /> Print
                                    </button>
                                    <a
                                        href={getWhatsappUrl(selectedScheme)}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="py-3.5 px-4 rounded-2xl bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white border border-emerald-200 flex items-center justify-center gap-1.5 text-xs font-black transition-all"
                                    >
                                        <Share2 size={15} /> WhatsApp
                                    </a>
                                </div>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </div>
    );
};

export default GovernmentSchemes;
