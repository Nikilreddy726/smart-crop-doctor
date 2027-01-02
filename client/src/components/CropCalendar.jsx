import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence, LayoutGroup } from 'framer-motion';
import {
    Calendar, CheckCircle2, Clock, Plus, Trash2, Sprout,
    ChevronDown, ChevronLeft, ChevronRight, Check
} from 'lucide-react';

const CROP_META = {
    Paddy: { icon: '🌾', days: 115 },
    Wheat: { icon: '🌿', days: 120 },
    Tomato: { icon: '🍅', days: 65 },
    Cotton: { icon: '☁️', days: 140 },
    Chilli: { icon: '🌶️', days: 80 },
    Maize: { icon: '🌽', days: 95 },
};

const CROP_SCHEDULES = {
    Paddy: [
        { day: 0, task: 'Transplanting & basal DAP/MOP application' },
        { day: 15, task: 'First weeding & water level check (2–3 cm)' },
        { day: 25, task: 'First top-dress Urea application' },
        { day: 45, task: 'Panicle initiation — inspect for stem borer & blast' },
        { day: 60, task: 'Second Urea top-dressing & potash boost' },
        { day: 85, task: 'Drain field lightly & monitor grain filling' },
        { day: 115, task: 'Harvest window — check 80% golden grains' },
    ],
    Wheat: [
        { day: 0, task: 'Sowing with basal NPK dose' },
        { day: 21, task: 'CRI stage irrigation + 1st Urea top-dress' },
        { day: 45, task: 'Tillering check & yellow rust scouting' },
        { day: 65, task: 'Jointing irrigation & weed control' },
        { day: 90, task: 'Flowering / grain filling irrigation' },
        { day: 120, task: 'Maturity check & harvest preparation' },
    ],
    Tomato: [
        { day: 0, task: 'Transplanting with FYM & basal nutrients' },
        { day: 14, task: 'Staking setup & early blight leaf check' },
        { day: 30, task: 'First flowering — calcium & boron check' },
        { day: 45, task: 'Scout for whitefly / leaf curl & neem spray' },
        { day: 65, task: 'First picking & regular drip irrigation' },
    ],
    Cotton: [
        { day: 0, task: 'Sowing with seed treatment & basal NPK' },
        { day: 20, task: 'Thinning, gap filling & inter-cultivation' },
        { day: 35, task: '1st Urea top-dress & sucking pest scouting' },
        { day: 60, task: 'Flowering — pheromone traps for bollworm' },
        { day: 90, task: 'Boll development irrigation & nutrition' },
        { day: 140, task: 'First picking of fully opened bolls' },
    ],
    Chilli: [
        { day: 0, task: 'Transplanting & light irrigation' },
        { day: 20, task: 'Weeding & thrips / mite scouting' },
        { day: 35, task: '1st top-dressing & neem oil preventive spray' },
        { day: 55, task: 'Flowering nutrition & leaf curl inspection' },
        { day: 80, task: 'Green chilli first harvest window' },
    ],
    Maize: [
        { day: 0, task: 'Sowing with basal DAP/MOP' },
        { day: 18, task: 'Scout for Fall Armyworm in whorl leaves' },
        { day: 30, task: 'Knee-high stage Urea top-dress + earthing up' },
        { day: 55, task: 'Tasseling irrigation (critical stage)' },
        { day: 95, task: 'Check kernel moisture & harvest readiness' },
    ],
};

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const toIsoDate = (d) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
};

const addDays = (dateStr, days) => {
    const d = new Date(`${dateStr}T00:00:00`);
    if (Number.isNaN(d.getTime())) return '';
    d.setDate(d.getDate() + days);
    return toIsoDate(d);
};

const formatDisplayDate = (dateStr) => {
    const d = new Date(`${dateStr}T00:00:00`);
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const CropCalendar = ({ uid = 'guest' }) => {
    const storageKey = `crop_calendar_${uid}`;
    const [plans, setPlans] = useState(() => {
        try {
            const raw = localStorage.getItem(storageKey);
            const parsed = raw ? JSON.parse(raw) : [];
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    });
    const [showForm, setShowForm] = useState(false);
    const [crop, setCrop] = useState('Paddy');
    const [sowDate, setSowDate] = useState(() => toIsoDate(new Date()));
    const [selectedPlanId, setSelectedPlanId] = useState(null);

    // Custom dropdown & date picker states
    const [cropMenuOpen, setCropMenuOpen] = useState(false);
    const [dateMenuOpen, setDateMenuOpen] = useState(false);
    const [viewMonth, setViewMonth] = useState(() => new Date().getMonth());
    const [viewYear, setViewYear] = useState(() => new Date().getFullYear());
    const cropRef = useRef(null);
    const dateRef = useRef(null);

    useEffect(() => {
        const timer = setTimeout(() => {
            try {
                const raw = localStorage.getItem(storageKey);
                const parsed = raw ? JSON.parse(raw) : [];
                setPlans(Array.isArray(parsed) ? parsed : []);
            } catch {
                setPlans([]);
            }
        }, 0);
        return () => clearTimeout(timer);
    }, [storageKey]);

    // Close custom popovers on click outside or Escape
    useEffect(() => {
        if (!cropMenuOpen && !dateMenuOpen) return;
        const onOutside = (e) => {
            if (cropMenuOpen && cropRef.current && !cropRef.current.contains(e.target)) {
                setCropMenuOpen(false);
            }
            if (dateMenuOpen && dateRef.current && !dateRef.current.contains(e.target)) {
                setDateMenuOpen(false);
            }
        };
        const onKey = (e) => {
            if (e.key === 'Escape') {
                setCropMenuOpen(false);
                setDateMenuOpen(false);
            }
        };
        document.addEventListener('mousedown', onOutside);
        document.addEventListener('touchstart', onOutside);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('mousedown', onOutside);
            document.removeEventListener('touchstart', onOutside);
            document.removeEventListener('keydown', onKey);
        };
    }, [cropMenuOpen, dateMenuOpen]);

    const persist = (next) => {
        setPlans(next);
        try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* ignore */ }
    };

    const handleAdd = (e) => {
        e.preventDefault();
        if (!sowDate) return;
        const plan = { id: `cal_${Date.now()}`, crop, sowDate, doneDays: [] };
        persist([plan, ...plans].slice(0, 5));
        setSelectedPlanId(plan.id);
        setShowForm(false);
        setCropMenuOpen(false);
        setDateMenuOpen(false);
    };

    const toggleTask = (planId, day) => {
        const next = plans.map(p => {
            if (p.id !== planId) return p;
            const done = new Set(p.doneDays || []);
            if (done.has(day)) done.delete(day);
            else done.add(day);
            return { ...p, doneDays: Array.from(done) };
        });
        persist(next);
    };

    const removePlan = (planId) => {
        const next = plans.filter(p => p.id !== planId);
        persist(next);
        if (selectedPlanId === planId) {
            setSelectedPlanId(next[0]?.id || null);
        }
    };

    const activePlan = useMemo(() => {
        if (plans.length === 0) return null;
        return plans.find(p => p.id === selectedPlanId) || plans[0];
    }, [plans, selectedPlanId]);

    const todayStr = toIsoDate(new Date());

    const calendarCells = useMemo(() => {
        const firstDay = new Date(viewYear, viewMonth, 1).getDay();
        const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
        const daysInPrev = new Date(viewYear, viewMonth, 0).getDate();
        const cells = [];

        for (let i = firstDay - 1; i >= 0; i--) {
            const d = new Date(viewYear, viewMonth - 1, daysInPrev - i);
            cells.push({ iso: toIsoDate(d), day: d.getDate(), outside: true });
        }
        for (let i = 1; i <= daysInMonth; i++) {
            const d = new Date(viewYear, viewMonth, i);
            cells.push({ iso: toIsoDate(d), day: i, outside: false });
        }
        while (cells.length % 7 !== 0) {
            const nextDay = cells.length - firstDay - daysInMonth + 1;
            const d = new Date(viewYear, viewMonth + 1, nextDay);
            cells.push({ iso: toIsoDate(d), day: d.getDate(), outside: true });
        }
        return cells;
    }, [viewYear, viewMonth]);

    const goMonth = (delta) => {
        const next = new Date(viewYear, viewMonth + delta, 1);
        setViewMonth(next.getMonth());
        setViewYear(next.getFullYear());
    };

    const selectQuickDate = (offsetDays) => {
        const d = new Date();
        d.setDate(d.getDate() + offsetDays);
        setSowDate(toIsoDate(d));
        setViewMonth(d.getMonth());
        setViewYear(d.getFullYear());
        setDateMenuOpen(false);
    };

    const upcomingItems = useMemo(() => {
        if (!activePlan) return [];
        const sched = CROP_SCHEDULES[activePlan.crop] || [];
        const doneSet = new Set(activePlan.doneDays || []);
        return sched
            .map(step => {
                const due = addDays(activePlan.sowDate, step.day);
                return {
                    planId: activePlan.id,
                    crop: activePlan.crop,
                    day: step.day,
                    task: step.task,
                    due,
                    done: doneSet.has(step.day),
                    overdue: !doneSet.has(step.day) && due < todayStr,
                };
            })
            .sort((a, b) => Number(a.done) - Number(b.done) || a.day - b.day);
    }, [activePlan, todayStr]);

    return (
        <div className="bg-white rounded-[2rem] border border-slate-100 shadow-sm p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-2xl bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center">
                        <Calendar size={20} />
                    </div>
                    <div>
                        <h3 className="text-base font-black text-slate-900">Crop Advisory Calendar</h3>
                        <p className="text-[11px] font-semibold text-slate-500">Day-by-day reminders from your sowing date</p>
                    </div>
                </div>
                <button
                    type="button"
                    onClick={() => {
                        setShowForm(s => !s);
                        setCropMenuOpen(false);
                        setDateMenuOpen(false);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm cursor-pointer transition-colors"
                >
                    <Plus size={14} /> Add Crop
                </button>
            </div>

            <AnimatePresence>
                {showForm && (
                    <motion.form
                        initial={{ opacity: 0, y: -8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -8 }}
                        transition={{ duration: 0.18 }}
                        onSubmit={handleAdd}
                        className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-emerald-50/40 p-4 rounded-2xl border border-emerald-100"
                    >
                        {/* Custom Emerald Crop Dropdown */}
                        <div ref={cropRef} className="relative">
                            <button
                                type="button"
                                onClick={() => {
                                    setCropMenuOpen(o => !o);
                                    setDateMenuOpen(false);
                                }}
                                className={`w-full flex items-center justify-between gap-2 bg-white border rounded-2xl px-4 py-3 text-sm font-bold text-slate-800 shadow-sm cursor-pointer transition-all ${
                                    cropMenuOpen ? 'border-emerald-500 ring-4 ring-emerald-500/10' : 'border-slate-200 hover:border-emerald-400'
                                }`}
                            >
                                <span className="flex items-center gap-2 truncate">
                                    <span className="text-base leading-none">{CROP_META[crop]?.icon}</span>
                                    <span>{crop}</span>
                                </span>
                                <ChevronDown size={16} className={`text-slate-400 transition-transform ${cropMenuOpen ? 'rotate-180 text-emerald-600' : ''}`} />
                            </button>

                            <AnimatePresence>
                                {cropMenuOpen && (
                                    <motion.div
                                        initial={{ opacity: 0, y: 6, scale: 0.97 }}
                                        animate={{ opacity: 1, y: 0, scale: 1 }}
                                        exit={{ opacity: 0, y: 6, scale: 0.97 }}
                                        transition={{ duration: 0.15 }}
                                        className="absolute left-0 right-0 mt-2 z-40 bg-white rounded-2xl shadow-xl border border-emerald-100 p-1.5 space-y-0.5"
                                    >
                                        {Object.keys(CROP_SCHEDULES).map(c => {
                                            const active = crop === c;
                                            return (
                                                <button
                                                    key={c}
                                                    type="button"
                                                    onClick={() => { setCrop(c); setCropMenuOpen(false); }}
                                                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left text-xs font-bold transition-colors cursor-pointer ${
                                                        active
                                                            ? 'bg-emerald-50 text-emerald-700'
                                                            : 'text-slate-700 hover:bg-slate-50'
                                                    }`}
                                                >
                                                    <span className="flex items-center gap-2.5">
                                                        <span className="text-base leading-none">{CROP_META[c]?.icon}</span>
                                                        <span>{c}</span>
                                                        <span className="text-[10px] font-semibold text-slate-400">~{CROP_META[c]?.days}d</span>
                                                    </span>
                                                    {active && <Check size={14} className="text-emerald-600" />}
                                                </button>
                                            );
                                        })}
                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </div>

                        {/* Custom Emerald Sowing Date Picker */}
                        <div ref={dateRef} className="relative">
                            <button
                                type="button"
                                onClick={() => {
                                    const d = new Date(`${sowDate}T00:00:00`);
                                    if (!Number.isNaN(d.getTime())) {
                                        setViewMonth(d.getMonth());
                                        setViewYear(d.getFullYear());
                                    }
                                    setDateMenuOpen(o => !o);
                                    setCropMenuOpen(false);
                                }}
                                className={`w-full flex items-center justify-between gap-2 bg-white border rounded-2xl px-4 py-3 text-sm font-bold text-slate-800 shadow-sm cursor-pointer transition-all ${
                                    dateMenuOpen ? 'border-emerald-500 ring-4 ring-emerald-500/10' : 'border-slate-200 hover:border-emerald-400'
                                }`}
                            >
                                <span translate="no" className="notranslate truncate">{formatDisplayDate(sowDate)}</span>
                                <Calendar size={16} className={dateMenuOpen ? 'text-emerald-600' : 'text-slate-400'} />
                            </button>

                            <AnimatePresence>
                                {dateMenuOpen && (
                                    <motion.div
                                        initial={{ opacity: 0, y: 6, scale: 0.97 }}
                                        animate={{ opacity: 1, y: 0, scale: 1 }}
                                        exit={{ opacity: 0, y: 6, scale: 0.97 }}
                                        transition={{ duration: 0.15 }}
                                        className="absolute left-0 sm:left-auto sm:right-0 mt-2 z-40 w-[290px] max-w-[calc(100vw-3rem)] bg-white rounded-3xl shadow-2xl border border-emerald-100 p-4 space-y-3"
                                    >
                                        {/* Month Navigation */}
                                        <div className="flex items-center justify-between">
                                            <button
                                                type="button"
                                                onClick={() => goMonth(-1)}
                                                className="p-1.5 rounded-xl hover:bg-emerald-50 text-slate-600 hover:text-emerald-700 cursor-pointer transition-colors"
                                                aria-label="Previous month"
                                            >
                                                <ChevronLeft size={16} />
                                            </button>
                                            <span translate="no" className="notranslate text-xs font-black text-slate-900 uppercase tracking-wider">
                                                {MONTHS[viewMonth]} {viewYear}
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => goMonth(1)}
                                                className="p-1.5 rounded-xl hover:bg-emerald-50 text-slate-600 hover:text-emerald-700 cursor-pointer transition-colors"
                                                aria-label="Next month"
                                            >
                                                <ChevronRight size={16} />
                                            </button>
                                        </div>

                                        {/* Weekdays */}
                                        <div className="grid grid-cols-7 gap-1 text-center">
                                            {WEEKDAYS.map(w => (
                                                <span key={w} className="text-[10px] font-black text-slate-400 py-1">{w}</span>
                                            ))}
                                        </div>

                                        {/* Days Grid */}
                                        <div className="grid grid-cols-7 gap-1 text-center">
                                            {calendarCells.map(cell => {
                                                const isSelected = cell.iso === sowDate;
                                                const isToday = cell.iso === todayStr;
                                                return (
                                                    <button
                                                        key={cell.iso}
                                                        type="button"
                                                        onClick={() => {
                                                            setSowDate(cell.iso);
                                                            setDateMenuOpen(false);
                                                        }}
                                                        translate="no"
                                                        className={`notranslate h-8 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                                                            isSelected
                                                                ? 'bg-emerald-600 text-white shadow-sm'
                                                                : isToday
                                                                    ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-400'
                                                                    : cell.outside
                                                                        ? 'text-slate-300 hover:bg-slate-50'
                                                                        : 'text-slate-700 hover:bg-emerald-50 hover:text-emerald-700'
                                                        }`}
                                                    >
                                                        {cell.day}
                                                    </button>
                                                );
                                            })}
                                        </div>

                                        {/* Quick Picks */}
                                        <div className="flex items-center justify-between gap-1.5 pt-2 border-t border-slate-100">
                                            <button
                                                type="button"
                                                onClick={() => selectQuickDate(-15)}
                                                className="flex-1 py-1.5 rounded-xl bg-slate-50 hover:bg-emerald-50 text-[10px] font-black text-slate-600 hover:text-emerald-700 cursor-pointer transition-colors"
                                            >
                                                15d ago
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => selectQuickDate(-1)}
                                                className="flex-1 py-1.5 rounded-xl bg-slate-50 hover:bg-emerald-50 text-[10px] font-black text-slate-600 hover:text-emerald-700 cursor-pointer transition-colors"
                                            >
                                                Yesterday
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => selectQuickDate(0)}
                                                className="flex-1 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-[10px] font-black text-emerald-700 cursor-pointer transition-colors"
                                            >
                                                Today
                                            </button>
                                        </div>
                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </div>

                        <button
                            type="submit"
                            className="bg-slate-900 hover:bg-emerald-600 text-white rounded-2xl px-4 py-3 text-xs font-black uppercase tracking-wider shadow-sm cursor-pointer transition-colors"
                        >
                            Start Schedule
                        </button>
                    </motion.form>
                )}
            </AnimatePresence>

            {plans.length === 0 ? (
                <div className="text-center py-6 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                    <Sprout size={26} className="mx-auto text-emerald-500 mb-2" />
                    <p className="text-xs font-bold text-slate-600">No active crop schedule yet.</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">Click <strong>Add Crop</strong> and pick your sowing date to get timely reminders.</p>
                </div>
            ) : (
                <div className="space-y-3">
                    <div className="flex flex-wrap gap-2">
                        {plans.map(p => {
                            const isActive = activePlan?.id === p.id;
                            const totalSteps = (CROP_SCHEDULES[p.crop] || []).length;
                            const doneCount = (p.doneDays || []).length;
                            return (
                                <div
                                    key={p.id}
                                    onClick={() => setSelectedPlanId(p.id)}
                                    role="button"
                                    tabIndex={0}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter' || e.key === ' ') {
                                            e.preventDefault();
                                            setSelectedPlanId(p.id);
                                        }
                                    }}
                                    className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-[11px] font-bold border transition-all cursor-pointer select-none ${
                                        isActive
                                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                                            : 'bg-emerald-50/70 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                                    }`}
                                >
                                    <span>{CROP_META[p.crop]?.icon}</span>
                                    <span>{p.crop} · {formatDisplayDate(p.sowDate)}</span>
                                    <span className={`text-[9px] font-black px-1.5 py-0.5 rounded-full ${
                                        isActive ? 'bg-white/20 text-white' : 'bg-white text-emerald-700'
                                    }`}>
                                        {doneCount}/{totalSteps}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            removePlan(p.id);
                                        }}
                                        className={`p-0.5 rounded-full transition-colors cursor-pointer ${
                                            isActive ? 'hover:bg-white/20 text-emerald-100 hover:text-white' : 'hover:text-red-600'
                                        }`}
                                        aria-label={`Remove ${p.crop}`}
                                    >
                                        <Trash2 size={11} />
                                    </button>
                                </div>
                            );
                        })}
                    </div>

                    {activePlan && (() => {
                        const doneCount = upcomingItems.filter(i => i.done).length;
                        const totalCount = upcomingItems.length;
                        const allDone = totalCount > 0 && doneCount === totalCount;
                        return (
                            <div className="space-y-3">
                                <div className="flex items-center justify-between px-1">
                                    <p className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                                        {CROP_META[activePlan.crop]?.icon} {activePlan.crop} Schedule
                                    </p>
                                    <p className="text-[11px] font-bold text-emerald-600">
                                        {doneCount}/{totalCount} Done · Sown {formatDisplayDate(activePlan.sowDate)}
                                    </p>
                                </div>
                                <AnimatePresence>
                                    {allDone && (
                                        <motion.div
                                            initial={{ opacity: 0, scale: 0.9, y: -10 }}
                                            animate={{ opacity: 1, scale: 1, y: 0 }}
                                            exit={{ opacity: 0, scale: 0.92, y: -8 }}
                                            transition={{ type: 'spring', stiffness: 300, damping: 22 }}
                                            className="relative overflow-hidden rounded-3xl border border-emerald-200 bg-gradient-to-r from-emerald-50 via-green-50 to-teal-50 p-5 text-center shadow-sm"
                                        >
                                            <motion.div
                                                initial={{ scale: 0.4, rotate: -20 }}
                                                animate={{ scale: [0.4, 1.2, 1], rotate: [-20, 12, -6, 0] }}
                                                transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
                                                className="text-3xl mb-1.5 select-none"
                                            >
                                                🎉
                                            </motion.div>
                                            <p className="text-sm font-black text-emerald-900">
                                                All Stages Completed! Great Harvest Ahead!
                                            </p>
                                            <p className="text-xs font-semibold text-emerald-700 mt-1">
                                                Amazing work — you completed all <strong>{totalCount}</strong> stages for <strong>{activePlan.crop}</strong>.
                                            </p>
                                        </motion.div>
                                    )}
                                </AnimatePresence>
                            </div>
                        );
                    })()}

                    <LayoutGroup>
                        <div className="space-y-2">
                            {upcomingItems.filter(i => !i.done).map(item => (
                                <motion.button
                                    key={`${item.planId}_${item.day}`}
                                    layout="position"
                                    initial={{ opacity: 0, y: -6 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    transition={{ type: 'spring', stiffness: 280, damping: 26 }}
                                    whileTap={{ scale: 0.985 }}
                                    type="button"
                                    onClick={() => toggleTask(item.planId, item.day)}
                                    className={`w-full flex items-center justify-between gap-3 p-3.5 rounded-2xl border text-left transition-colors cursor-pointer ${
                                        item.overdue
                                            ? 'bg-amber-50/70 border-amber-200'
                                            : 'bg-white border-slate-200/80 hover:border-emerald-300 hover:bg-emerald-50/20'
                                    }`}
                                >
                                    <div className="flex items-center gap-3 min-w-0">
                                        <span className="w-6 h-6 rounded-full border-2 border-slate-300 hover:border-emerald-500 flex items-center justify-center shrink-0 transition-colors bg-white" />
                                        <div className="min-w-0">
                                            <p className="text-xs font-bold text-slate-800">{item.task}</p>
                                            <p className="text-[10px] font-semibold text-slate-500">
                                                {CROP_META[item.crop]?.icon} {item.crop} · Day {item.day}
                                            </p>
                                        </div>
                                    </div>
                                    <span translate="no" className={`notranslate inline-flex items-center gap-1 text-[10px] font-black px-2.5 py-1 rounded-full whitespace-nowrap shrink-0 ${
                                        item.overdue
                                            ? 'bg-amber-100 text-amber-800'
                                            : 'bg-slate-100 text-slate-600'
                                    }`}>
                                        <Clock size={10} /> {formatDisplayDate(item.due)}
                                    </span>
                                </motion.button>
                            ))}

                            {upcomingItems.some(i => i.done) && (
                                <motion.div layout className="pt-2 flex items-center gap-2">
                                    <span className="h-px flex-1 bg-slate-200" />
                                    <span className="text-[10px] font-black uppercase tracking-widest text-emerald-600">
                                        Completed ({upcomingItems.filter(i => i.done).length})
                                    </span>
                                    <span className="h-px flex-1 bg-slate-200" />
                                </motion.div>
                            )}

                            {upcomingItems.filter(i => i.done).map(item => (
                                <motion.button
                                    key={`${item.planId}_${item.day}`}
                                    layout="position"
                                    initial={{ opacity: 0, y: -12, scale: 0.97 }}
                                    animate={{ opacity: 1, y: 0, scale: 1 }}
                                    transition={{ type: 'spring', stiffness: 280, damping: 24 }}
                                    whileTap={{ scale: 0.985 }}
                                    type="button"
                                    onClick={() => toggleTask(item.planId, item.day)}
                                    className="w-full flex items-center justify-between gap-3 p-3.5 rounded-2xl border border-emerald-200/80 bg-emerald-50/50 text-left cursor-pointer hover:bg-emerald-50 transition-colors"
                                >
                                    <div className="flex items-center gap-3 min-w-0">
                                        <motion.span
                                            initial={{ scale: 0.3, rotate: -45 }}
                                            animate={{ scale: [0.3, 1.25, 1], rotate: [-45, 8, 0] }}
                                            transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
                                            className="w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0 shadow-md shadow-emerald-500/30"
                                        >
                                            <Check size={14} strokeWidth={3.5} />
                                        </motion.span>
                                        <div className="min-w-0">
                                            <p className="text-xs font-bold line-through text-slate-400">{item.task}</p>
                                            <p className="text-[10px] font-semibold text-emerald-700/70">
                                                {CROP_META[item.crop]?.icon} {item.crop} · Day {item.day}
                                            </p>
                                        </div>
                                    </div>
                                    <span className="inline-flex items-center gap-1 text-[10px] font-black px-2.5 py-1 rounded-full whitespace-nowrap shrink-0 bg-emerald-100 text-emerald-700">
                                        <CheckCircle2 size={11} /> Done
                                    </span>
                                </motion.button>
                            ))}
                        </div>
                    </LayoutGroup>
                </div>
            )}
        </div>
    );
};

export default CropCalendar;
