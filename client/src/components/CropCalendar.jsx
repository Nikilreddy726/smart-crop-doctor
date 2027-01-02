import React, { useState, useEffect, useMemo } from 'react';
import { Calendar, CheckCircle2, Clock, Plus, Trash2, Sprout } from 'lucide-react';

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

const addDays = (dateStr, days) => {
    const d = new Date(`${dateStr}T00:00:00`);
    if (Number.isNaN(d.getTime())) return '';
    d.setDate(d.getDate() + days);
    return d.toISOString().slice(0, 10);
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
    const [sowDate, setSowDate] = useState(() => new Date().toISOString().slice(0, 10));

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

    const persist = (next) => {
        setPlans(next);
        try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* ignore */ }
    };

    const handleAdd = (e) => {
        e.preventDefault();
        if (!sowDate) return;
        const plan = { id: `cal_${Date.now()}`, crop, sowDate, doneDays: [] };
        persist([plan, ...plans].slice(0, 5));
        setShowForm(false);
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
        persist(plans.filter(p => p.id !== planId));
    };

    const todayStr = new Date().toISOString().slice(0, 10);

    const upcomingItems = useMemo(() => {
        const items = [];
        plans.forEach(p => {
            const sched = CROP_SCHEDULES[p.crop] || [];
            const doneSet = new Set(p.doneDays || []);
            sched.forEach(step => {
                const due = addDays(p.sowDate, step.day);
                items.push({
                    planId: p.id,
                    crop: p.crop,
                    day: step.day,
                    task: step.task,
                    due,
                    done: doneSet.has(step.day),
                    overdue: !doneSet.has(step.day) && due < todayStr,
                });
            });
        });
        return items.sort((a, b) => a.done - b.done || a.due.localeCompare(b.due)).slice(0, 6);
    }, [plans, todayStr]);

    return (
        <div className="bg-white rounded-[2rem] border border-slate-100 shadow-sm p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                        <Calendar size={20} />
                    </div>
                    <div>
                        <h3 className="text-base font-black text-slate-900">Crop Advisory Calendar</h3>
                        <p className="text-[11px] font-semibold text-slate-500">Day-by-day reminders from your sowing date</p>
                    </div>
                </div>
                <button
                    type="button"
                    onClick={() => setShowForm(s => !s)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer transition-colors"
                >
                    <Plus size={14} /> Add Crop
                </button>
            </div>

            {showForm && (
                <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-slate-50 p-3.5 rounded-2xl border border-slate-200/80">
                    <select
                        value={crop}
                        onChange={(e) => setCrop(e.target.value)}
                        className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800"
                    >
                        {Object.keys(CROP_SCHEDULES).map(c => (
                            <option key={c} value={c}>{c}</option>
                        ))}
                    </select>
                    <input
                        type="date"
                        value={sowDate}
                        onChange={(e) => setSowDate(e.target.value)}
                        className="bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800"
                        required
                    />
                    <button
                        type="submit"
                        className="bg-slate-900 hover:bg-emerald-600 text-white rounded-xl px-3 py-2 text-xs font-black uppercase tracking-wider cursor-pointer transition-colors"
                    >
                        Start Schedule
                    </button>
                </form>
            )}

            {plans.length === 0 ? (
                <div className="text-center py-6 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                    <Sprout size={26} className="mx-auto text-emerald-500 mb-2" />
                    <p className="text-xs font-bold text-slate-600">No active crop schedule yet.</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">Click <strong>Add Crop</strong> and pick your sowing date to get timely reminders.</p>
                </div>
            ) : (
                <div className="space-y-3">
                    <div className="flex flex-wrap gap-2">
                        {plans.map(p => (
                            <span key={p.id} className="inline-flex items-center gap-1.5 bg-emerald-50 text-emerald-700 border border-emerald-200 px-3 py-1 rounded-full text-[11px] font-bold">
                                {p.crop} · Sown {p.sowDate}
                                <button
                                    type="button"
                                    onClick={() => removePlan(p.id)}
                                    className="hover:text-red-600 cursor-pointer"
                                    aria-label={`Remove ${p.crop}`}
                                >
                                    <Trash2 size={11} />
                                </button>
                            </span>
                        ))}
                    </div>

                    <div className="space-y-2">
                        {upcomingItems.map(item => (
                            <button
                                key={`${item.planId}_${item.day}`}
                                type="button"
                                onClick={() => toggleTask(item.planId, item.day)}
                                className={`w-full flex items-center justify-between gap-3 p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                                    item.done
                                        ? 'bg-slate-50 border-slate-100 opacity-60'
                                        : item.overdue
                                            ? 'bg-amber-50/70 border-amber-200'
                                            : 'bg-white border-slate-200/80 hover:border-emerald-300'
                                }`}
                            >
                                <div className="flex items-start gap-2.5 min-w-0">
                                    <CheckCircle2
                                        size={16}
                                        className={`mt-0.5 shrink-0 ${item.done ? 'text-emerald-600' : 'text-slate-300'}`}
                                    />
                                    <div className="min-w-0">
                                        <p className={`text-xs font-bold ${item.done ? 'line-through text-slate-400' : 'text-slate-800'}`}>
                                            {item.task}
                                        </p>
                                        <p className="text-[10px] font-semibold text-slate-500">
                                            {item.crop} · Day {item.day}
                                        </p>
                                    </div>
                                </div>
                                <span className={`inline-flex items-center gap-1 text-[10px] font-black px-2 py-1 rounded-full whitespace-nowrap shrink-0 ${
                                    item.done
                                        ? 'bg-emerald-100 text-emerald-700'
                                        : item.overdue
                                            ? 'bg-amber-100 text-amber-800'
                                            : 'bg-slate-100 text-slate-600'
                                }`}>
                                    <Clock size={10} /> {item.done ? 'Done' : item.due}
                                </span>
                            </button>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
};

export default CropCalendar;
