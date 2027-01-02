import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import {
    Download, Search, Filter, ArrowRight, ExternalLink, Loader2,
    Trash2, X, ArrowUpDown, RotateCcw, MessageSquare, Store,
    FileSpreadsheet, Cloud, HardDrive, StickyNote, GitCompare, Save
} from 'lucide-react';
import { useLanguage } from '../services/LanguageContext';
import { useAuth } from '../services/AuthContext';
import { getHistory, deletePrediction, normalizeConfidencePct } from '../services/api';
import CustomDropdown from '../components/CustomDropdown';

const getSafeTime = (ts) => {
    if (!ts) return 0;
    if (ts.seconds) return ts.seconds * 1000;
    if (ts._seconds) return ts._seconds * 1000;
    const d = new Date(ts);
    return Number.isNaN(d.getTime()) ? 0 : d.getTime();
};

const severityRank = (sev = '') => {
    const s = String(sev).toLowerCase();
    if (s === 'critical') return 4;
    if (s === 'high') return 3;
    if (s === 'medium' || s === 'moderate') return 2;
    if (s === 'low') return 1;
    return 0;
};

const dedupeItems = (local = [], cloud = []) => {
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

const ImageWithFallback = ({ src, alt, disease, severity, onClick, sizeClass = 'w-12 h-12' }) => {
    const [error, setError] = useState(false);

    if (error || !src || src.includes('image-not-stored')) {
        return (
            <div className={`${sizeClass} rounded-xl flex items-center justify-center text-lg shrink-0 ${severity === 'None' || disease === 'Healthy' ? 'bg-emerald-100 text-emerald-600' : 'bg-red-100 text-red-600'}`}>
                <span className="notranslate" translate="no">{disease === 'Healthy' ? '🌿' : '🍂'}</span>
            </div>
        );
    }

    return (
        <button type="button" onClick={onClick} className="cursor-pointer group/img relative shrink-0">
            <img
                src={src}
                alt={alt}
                onError={() => setError(true)}
                className={`${sizeClass} rounded-xl object-cover shadow-sm border border-slate-200 group-hover/img:scale-105 transition-transform`}
            />
        </button>
    );
};

const SORT_OPTIONS = [
    { value: 'newest', label: 'Newest First' },
    { value: 'oldest', label: 'Oldest First' },
    { value: 'severity', label: 'Highest Risk' },
    { value: 'confidence', label: 'Highest Confidence' },
];

const History = () => {
    const { t } = useLanguage();
    const { user } = useAuth();
    const navigate = useNavigate();

    const uid = user?.uid || 'guest';
    const notesKey = `history_notes_${uid}`;

    const [historyItems, setHistoryItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [filter, setFilter] = useState('All');
    const [selectedCrop, setSelectedCrop] = useState('All');
    const [sortBy, setSortBy] = useState('newest');
    const [search, setSearch] = useState('');
    const [selectedItem, setSelectedItem] = useState(null);
    const [visibleCount, setVisibleCount] = useState(20);
    const [compareIds, setCompareIds] = useState([]);
    const [showCompareModal, setShowCompareModal] = useState(false);
    const [noteDraft, setNoteDraft] = useState('');
    const [notes, setNotes] = useState(() => {
        try {
            return JSON.parse(localStorage.getItem(notesKey) || '{}');
        } catch {
            return {};
        }
    });

    useEffect(() => {
        try {
            setNotes(JSON.parse(localStorage.getItem(notesKey) || '{}'));
        } catch {
            setNotes({});
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [uid]);

    const openDetails = (item) => {
        setSelectedItem(item);
        setNoteDraft(notes[String(item.id)] || '');
    };

    const saveNote = () => {
        if (!selectedItem?.id) return;
        const key = String(selectedItem.id);
        const next = { ...notes, [key]: noteDraft.trim() };
        if (!next[key]) delete next[key];
        setNotes(next);
        try { localStorage.setItem(notesKey, JSON.stringify(next)); } catch { /* ignore */ }
    };

    const toggleCompare = (id, e) => {
        e.stopPropagation();
        const key = String(id);
        setCompareIds(prev => {
            if (prev.includes(key)) return prev.filter(x => x !== key);
            if (prev.length >= 2) return [prev[1], key];
            return [...prev, key];
        });
    };

    const handleClearLocal = () => {
        const localCount = historyItems.filter(i => String(i.id || '').startsWith('local')).length;
        if (localCount === 0) return;
        if (!window.confirm(`Remove ${localCount} local-only scan(s) from this browser?`)) return;
        const storageKey = user ? `local_crop_scans_${user.uid}` : 'local_crop_scans';
        localStorage.removeItem(storageKey);
        setHistoryItems(prev => prev.filter(i => !String(i.id || '').startsWith('local')));
        setCompareIds([]);
    };

    const fetchHistory = useCallback(async () => {
        if (!user?.uid) {
            setHistoryItems([]);
            setLoading(false);
            return;
        }
        let localData = [];
        try {
            const storageKey = `local_crop_scans_${user.uid}`;
            const parsed = JSON.parse(localStorage.getItem(storageKey) || '[]');
            localData = Array.isArray(parsed) ? parsed : [];
        } catch {
            localData = [];
        }

        setHistoryItems(dedupeItems(localData, []));
        setLoading(false);

        try {
            const res = await getHistory(user.uid);
            const cloudData = Array.isArray(res) ? res : [];
            setHistoryItems(dedupeItems(localData, cloudData));
        } catch {
            // keep local data cleanly
        }
    }, [user]);

    useEffect(() => {
        const timer = setTimeout(() => fetchHistory(), 0);
        return () => clearTimeout(timer);
    }, [fetchHistory]);

    const handleDelete = async (id, e = null) => {
        if (e) e.stopPropagation();
        try {
            const idStr = String(id ?? '');
            if (idStr.startsWith('local-') || idStr.startsWith('local_')) {
                const storageKey = user ? `local_crop_scans_${user.uid}` : 'local_crop_scans';
                const localData = JSON.parse(localStorage.getItem(storageKey) || '[]');
                const filtered = localData.filter(item => item.id !== id);
                localStorage.setItem(storageKey, JSON.stringify(filtered));
                setHistoryItems(prev => prev.filter(item => item.id !== id));
                if (selectedItem?.id === id) setSelectedItem(null);
                return;
            }
            await deletePrediction(id, user?.uid);
            setHistoryItems(prev => prev.filter(item => item.id !== id));
            if (selectedItem?.id === id) setSelectedItem(null);
        } catch (err) {
            const msg = err.response?.data?.error || err.message || 'Unknown Error';
            alert(`${t('deleteFail')} ${msg}`);
        }
    };

    const formatDate = (timestamp) => {
        const ms = getSafeTime(timestamp);
        return ms ? new Date(ms).toLocaleDateString('en-IN') : 'Just now';
    };

    const formatTime = (timestamp) => {
        const ms = getSafeTime(timestamp);
        return ms ? new Date(ms).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '--:--';
    };

    const stats = useMemo(() => {
        const total = historyItems.length;
        const healthy = historyItems.filter(i => i.disease === 'Healthy' || i.severity === 'None').length;
        const high = historyItems.filter(i => i.severity === 'High' || i.severity === 'Critical').length;
        const issues = total - healthy;
        return { total, healthy, issues, high };
    }, [historyItems]);

    const cropOptions = useMemo(() => {
        const set = new Set(historyItems.map(i => i.crop).filter(Boolean));
        return ['All', ...Array.from(set).sort()];
    }, [historyItems]);

    const localCount = useMemo(
        () => historyItems.filter(i => String(i.id || '').startsWith('local')).length,
        [historyItems]
    );

    const comparePair = useMemo(
        () => compareIds.map(id => historyItems.find(h => String(h.id) === id)).filter(Boolean),
        [compareIds, historyItems]
    );

    const filteredItems = useMemo(() => {
        const q = search.trim().toLowerCase();
        const base = historyItems.filter(item => {
            const matchesSearch = !q ||
                (item.disease || '').toLowerCase().includes(q) ||
                (item.crop || '').toLowerCase().includes(q);
            if (!matchesSearch) return false;
            if (selectedCrop !== 'All' && item.crop !== selectedCrop) return false;
            if (filter === 'Healthy') return item.disease === 'Healthy' || item.severity === 'None';
            if (filter === 'High Severity') return item.severity === 'High' || item.severity === 'Critical';
            if (filter === 'Issues Detected') return item.disease !== 'Healthy' && item.severity !== 'None';
            return true;
        });

        return [...base].sort((a, b) => {
            if (sortBy === 'oldest') return getSafeTime(a.timestamp) - getSafeTime(b.timestamp);
            if (sortBy === 'severity') return severityRank(b.severity) - severityRank(a.severity);
            if (sortBy === 'confidence') return (normalizeConfidencePct(b.confidence) ?? 0) - (normalizeConfidencePct(a.confidence) ?? 0);
            return getSafeTime(b.timestamp) - getSafeTime(a.timestamp);
        });
    }, [historyItems, search, selectedCrop, filter, sortBy]);

    const visibleItems = filteredItems.slice(0, visibleCount);

    const handleExportCSV = () => {
        const rows = [
            ['Crop', 'Disease', 'Confidence (%)', 'Severity', 'Date', 'Time', 'Storage'],
            ...filteredItems.map(item => [
                item.crop || 'Auto-Detect',
                item.disease || '',
                (normalizeConfidencePct(item.confidence) ?? 0).toFixed(1),
                item.severity || 'Unknown',
                formatDate(item.timestamp),
                formatTime(item.timestamp),
                String(item.id || '').startsWith('local') ? 'Local Only' : 'Cloud Synced',
            ]),
        ];
        const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'crop-scan-history.csv';
        a.click();
        URL.revokeObjectURL(url);
    };

    const resetFilters = () => {
        setSearch('');
        setSelectedCrop('All');
        setFilter('All');
        setSortBy('newest');
    };

    return (
        <div className="max-w-7xl mx-auto space-y-6 pb-24">
            {/* Header */}
            <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 print:hidden">
                <div className="space-y-1">
                    <h1 className="text-4xl sm:text-5xl font-black text-slate-900 tracking-tighter">{t('detectionHistory')}</h1>
                    <p className="text-slate-500 font-medium tracking-wide uppercase text-xs">{t('historySubtitle')}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                    {localCount > 0 && (
                        <button
                            type="button"
                            onClick={handleClearLocal}
                            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-amber-50 border border-amber-200 hover:bg-amber-100 text-amber-800 text-xs font-black uppercase tracking-wider cursor-pointer"
                        >
                            <Trash2 size={14} /> Clear Local ({localCount})
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={handleExportCSV}
                        disabled={filteredItems.length === 0}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-white border border-slate-200 hover:border-emerald-400 text-slate-700 text-xs font-black uppercase tracking-wider cursor-pointer disabled:opacity-50"
                    >
                        <FileSpreadsheet size={16} className="text-emerald-600" /> Export CSV
                    </button>
                    <button
                        type="button"
                        onClick={() => window.print()}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black uppercase tracking-wider cursor-pointer"
                    >
                        <Download size={16} /> {t('exportPDF')}
                    </button>
                </div>
            </header>

            {/* Summary KPI Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                    { label: 'Total Scans', value: stats.total, cls: 'text-slate-900' },
                    { label: 'Healthy Crops', value: stats.healthy, cls: 'text-emerald-600' },
                    { label: 'Issues Found', value: stats.issues, cls: 'text-amber-600' },
                    { label: 'High Severity', value: stats.high, cls: 'text-red-600' },
                ].map(k => (
                    <div key={k.label} className="bg-white rounded-3xl p-5 border border-slate-100 shadow-sm hover-lift animate-fade-up">
                        <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">{k.label}</p>
                        <p className={`text-2xl font-black mt-1 ${k.cls}`}>{k.value}</p>
                    </div>
                ))}
            </div>

            {/* Filters Card */}
            <div className="bg-white rounded-[2rem] border border-slate-100 shadow-sm overflow-hidden">
                <div className="p-5 border-b border-slate-100 bg-slate-50/60 space-y-3 print:hidden">
                    <div className="flex flex-col md:flex-row gap-3">
                        <div className="relative flex-1">
                            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" size={17} />
                            <input
                                id="history-search"
                                name="historySearch"
                                type="text"
                                placeholder={t('filterPlaceholder')}
                                className="w-full bg-white border border-slate-200 rounded-2xl py-2.5 pl-10 pr-4 focus:border-emerald-500 outline-none font-bold text-slate-900 text-sm"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                            />
                        </div>
                        <div className="w-full md:w-44 shrink-0">
                            <CustomDropdown
                                id="history-crop-filter"
                                value={selectedCrop}
                                options={cropOptions.map(c => ({ value: c, label: c === 'All' ? 'All Crops' : (t(c) || c) }))}
                                onChange={setSelectedCrop}
                                searchable
                                searchPlaceholder="Search crop..."
                                buttonClassName="bg-white border border-slate-200 rounded-2xl py-2.5 px-4 text-xs font-bold text-slate-700 hover:border-emerald-400"
                            />
                        </div>
                        <div className="w-full md:w-48 shrink-0">
                            <CustomDropdown
                                id="history-sort"
                                value={sortBy}
                                options={SORT_OPTIONS}
                                onChange={setSortBy}
                                align="right"
                                icon={ArrowUpDown}
                                buttonClassName="bg-white border border-slate-200 rounded-2xl py-2.5 px-4 text-xs font-bold text-slate-700 hover:border-emerald-400"
                            />
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1 mr-1">
                                <Filter size={13} /> {t('filterLabel')}:
                            </span>
                            {['All', 'Healthy', 'Issues Detected', 'High Severity'].map(f => (
                                <button
                                    key={f}
                                    type="button"
                                    onClick={() => setFilter(f)}
                                    className={`px-3.5 py-1.5 rounded-full text-[11px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                                        filter === f ? 'bg-emerald-600 text-white shadow-sm' : 'bg-white border border-slate-200 text-slate-500 hover:border-emerald-300'
                                    }`}
                                >
                                    {f === 'All' ? t('all') :
                                        f === 'Healthy' ? t('healthy') :
                                            f === 'Issues Detected' ? t('issues') : t('highSeverity')}
                                </button>
                            ))}
                        </div>

                        {(search || selectedCrop !== 'All' || filter !== 'All' || sortBy !== 'newest') && (
                            <button
                                type="button"
                                onClick={resetFilters}
                                className="inline-flex items-center gap-1 text-[11px] font-black uppercase text-slate-500 hover:text-emerald-700 cursor-pointer"
                            >
                                <RotateCcw size={12} /> Reset
                            </button>
                        )}
                    </div>
                </div>

                {/* Table */}
                <div className="overflow-x-auto">
                    <table className="w-full">
                        <thead className="bg-slate-50 border-b border-slate-100">
                            <tr>
                                <th className="px-6 py-4 text-left text-[10px] font-black text-slate-400 uppercase tracking-widest">{t('cropDisease')}</th>
                                <th className="px-6 py-4 text-left text-[10px] font-black text-slate-400 uppercase tracking-widest">{t('dateTime')}</th>
                                <th className="px-6 py-4 text-left text-[10px] font-black text-slate-400 uppercase tracking-widest">{t('riskLabel')}</th>
                                <th className="px-6 py-4 text-left text-[10px] font-black text-slate-400 uppercase tracking-widest">{t('statusLabel')}</th>
                                <th className="px-6 py-4 text-right text-[10px] font-black text-slate-400 uppercase tracking-widest print:hidden">{t('actionLabel')}</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50">
                            {loading ? (
                                <tr>
                                    <td colSpan="5" className="px-6 py-20 text-center">
                                        <Loader2 className="w-9 h-9 text-emerald-600 animate-spin mx-auto mb-2" />
                                        <p className="text-slate-400 font-black uppercase tracking-widest text-xs">{t('fetchingRecords')}</p>
                                    </td>
                                </tr>
                            ) : visibleItems.length > 0 ? (
                                visibleItems.map((item, idx) => {
                                    const isLocal = String(item.id || '').startsWith('local');
                                    const inCompare = compareIds.includes(String(item.id));
                                    return (
                                        <tr
                                            key={item.id || idx}
                                            onClick={() => openDetails(item)}
                                            className={`hover:bg-slate-50/70 transition-colors cursor-pointer ${inCompare ? 'bg-indigo-50/50' : ''}`}
                                        >
                                            <td className="px-6 py-4">
                                                <div className="flex items-center gap-3.5">
                                                    <ImageWithFallback
                                                        src={item.imageUrl}
                                                        alt={t(item.crop) || item.crop || 'Crop Image'}
                                                        disease={item.disease}
                                                        severity={item.severity}
                                                        onClick={(e) => { e.stopPropagation(); openDetails(item); }}
                                                    />
                                                    <div className="flex flex-col min-w-0">
                                                        {item.crop && (
                                                            <span className="text-[10px] font-black text-indigo-600 uppercase tracking-wide">{t(item.crop) || item.crop}</span>
                                                        )}
                                                        <span className="font-black text-slate-900 truncate flex items-center gap-1.5">
                                                            {t(item.disease) || item.disease}
                                                            {notes[String(item.id)] && <StickyNote size={12} className="text-amber-500 shrink-0" title="Has field note" />}
                                                        </span>
                                                        <span className="text-[10px] font-bold text-slate-400 uppercase">{t('confidence')}: {(normalizeConfidencePct(item.confidence) ?? 0).toFixed(1)}%</span>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-6 py-4 text-xs font-bold text-slate-500 whitespace-nowrap">
                                                {formatDate(item.timestamp)}
                                                <span className="opacity-40 mx-1.5">|</span>
                                                {formatTime(item.timestamp)}
                                            </td>
                                            <td className="px-6 py-4">
                                                <span className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider ${
                                                    (item.severity === 'High' || item.severity === 'Critical') ? 'bg-red-50 text-red-700' :
                                                        item.severity === 'None' || item.disease === 'Healthy' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                                                }`}>
                                                    {t(item.severity) || item.severity || t('unknown')}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4">
                                                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black uppercase ${
                                                    isLocal ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700'
                                                }`}>
                                                    {isLocal ? <HardDrive size={11} /> : <Cloud size={11} />}
                                                    {isLocal ? 'Local Only' : 'Cloud Synced'}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4 text-right print:hidden">
                                                <div className="flex items-center justify-end gap-1.5">
                                                    <button
                                                        type="button"
                                                        onClick={(e) => toggleCompare(item.id, e)}
                                                        className={`p-2 rounded-xl cursor-pointer transition-colors ${
                                                            inCompare
                                                                ? 'bg-indigo-600 text-white'
                                                                : 'bg-slate-100 hover:bg-indigo-50 text-slate-500 hover:text-indigo-700'
                                                        }`}
                                                        title={inCompare ? 'Remove from compare' : 'Compare scan'}
                                                    >
                                                        <GitCompare size={15} />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={(e) => { e.stopPropagation(); openDetails(item); }}
                                                        className="p-2 rounded-xl bg-slate-100 hover:bg-indigo-50 text-slate-600 hover:text-indigo-700 cursor-pointer"
                                                        title="View details"
                                                    >
                                                        <ExternalLink size={15} />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={(e) => handleDelete(item.id, e)}
                                                        className="p-2 rounded-xl bg-slate-100 hover:bg-red-50 text-slate-500 hover:text-red-600 cursor-pointer"
                                                        title={t('delete')}
                                                    >
                                                        <Trash2 size={15} />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            ) : (
                                <tr>
                                    <td colSpan="5" className="px-6 py-16 text-center">
                                        <p className="text-slate-400 font-black uppercase tracking-widest text-xs">{t('noRecordsFound')}</p>
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {visibleCount < filteredItems.length && (
                <div className="text-center print:hidden">
                    <button
                        type="button"
                        onClick={() => setVisibleCount(c => c + 20)}
                        className="text-emerald-600 font-black uppercase tracking-widest text-xs hover:underline inline-flex items-center gap-1.5 cursor-pointer"
                    >
                        {t('loadMore')} <ArrowRight size={14} />
                    </button>
                </div>
            )}

            {/* Scan Details Modal */}
            <AnimatePresence>
                {selectedItem && (
                    <div
                        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4 backdrop-blur-sm"
                        onClick={() => setSelectedItem(null)}
                    >
                        <motion.div
                            initial={{ opacity: 0, scale: 0.94 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.94 }}
                            onClick={(e) => e.stopPropagation()}
                            className="bg-white rounded-[2rem] max-w-lg w-full p-6 shadow-2xl space-y-5"
                        >
                            <div className="flex items-start justify-between gap-3">
                                <div>
                                    {selectedItem.crop && (
                                        <span className="text-[10px] font-black uppercase tracking-wider text-indigo-600">{selectedItem.crop}</span>
                                    )}
                                    <h2 className="text-2xl font-black text-slate-900">{t(selectedItem.disease) || selectedItem.disease}</h2>
                                    <p className="text-xs font-bold text-slate-400 mt-0.5">
                                        {formatDate(selectedItem.timestamp)} · {formatTime(selectedItem.timestamp)}
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setSelectedItem(null)}
                                    className="p-2 rounded-xl hover:bg-slate-100 text-slate-400 cursor-pointer"
                                >
                                    <X size={18} />
                                </button>
                            </div>

                            {selectedItem.imageUrl && !selectedItem.imageUrl.includes('image-not-stored') && (
                                <img
                                    src={selectedItem.imageUrl}
                                    alt={selectedItem.disease}
                                    className="w-full max-h-64 object-cover rounded-2xl border border-slate-100"
                                />
                            )}

                            <div className="grid grid-cols-3 gap-2.5 text-center">
                                <div className="bg-slate-50 rounded-2xl p-3">
                                    <span className="text-[9px] font-black uppercase text-slate-400 block">Confidence</span>
                                    <span className="text-base font-black text-emerald-600">{(normalizeConfidencePct(selectedItem.confidence) ?? 0).toFixed(1)}%</span>
                                </div>
                                <div className="bg-slate-50 rounded-2xl p-3">
                                    <span className="text-[9px] font-black uppercase text-slate-400 block">Severity</span>
                                    <span className="text-base font-black text-slate-900">{selectedItem.severity || 'Unknown'}</span>
                                </div>
                                <div className="bg-slate-50 rounded-2xl p-3">
                                    <span className="text-[9px] font-black uppercase text-slate-400 block">Storage</span>
                                    <span className="text-xs font-black text-slate-700">{String(selectedItem.id || '').startsWith('local') ? 'Local' : 'Cloud'}</span>
                                </div>
                            </div>

                            {/* Personal Field Note */}
                            <div className="space-y-2 pt-2 border-t border-slate-100">
                                <label htmlFor="history-note" className="text-[10px] font-black uppercase tracking-widest text-slate-400 flex items-center gap-1.5">
                                    <StickyNote size={12} className="text-amber-500" /> Personal Field Note
                                </label>
                                <div className="flex gap-2">
                                    <input
                                        id="history-note"
                                        name="fieldNote"
                                        type="text"
                                        value={noteDraft}
                                        onChange={(e) => setNoteDraft(e.target.value)}
                                        placeholder="e.g. Sprayed Neem Oil — leaves improving"
                                        className="flex-1 min-w-0 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-xs font-bold outline-none focus:border-emerald-500"
                                    />
                                    <button
                                        type="button"
                                        onClick={saveNote}
                                        className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-emerald-600 text-white text-[11px] font-black uppercase cursor-pointer"
                                    >
                                        <Save size={12} /> Save
                                    </button>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-2.5">
                                <button
                                    type="button"
                                    onClick={() => navigate('/community')}
                                    className="inline-flex items-center justify-center gap-1.5 py-3 rounded-2xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-black uppercase cursor-pointer"
                                >
                                    <MessageSquare size={14} /> Ask Community
                                </button>
                                <button
                                    type="button"
                                    onClick={() => navigate('/shops')}
                                    className="inline-flex items-center justify-center gap-1.5 py-3 rounded-2xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-black uppercase cursor-pointer"
                                >
                                    <Store size={14} /> Find Agri Shops
                                </button>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            {/* Floating Compare Bar */}
            {compareIds.length > 0 && (
                <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 bg-slate-900 text-white px-5 py-3 rounded-2xl shadow-2xl flex items-center gap-3 print:hidden">
                    <span className="text-xs font-black uppercase tracking-wider flex items-center gap-1.5">
                        <GitCompare size={15} className="text-indigo-400" /> {compareIds.length}/2 Selected
                    </span>
                    {compareIds.length === 2 && (
                        <button
                            type="button"
                            onClick={() => setShowCompareModal(true)}
                            className="px-4 py-1.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-black uppercase cursor-pointer"
                        >
                            Compare Now
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={() => setCompareIds([])}
                        className="p-1 rounded-lg hover:bg-white/10 text-slate-300 cursor-pointer"
                        aria-label="Clear compare selection"
                    >
                        <X size={14} />
                    </button>
                </div>
            )}

            {/* Side-by-Side Compare Modal */}
            <AnimatePresence>
                {showCompareModal && comparePair.length === 2 && (
                    <div
                        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4 backdrop-blur-sm"
                        onClick={() => setShowCompareModal(false)}
                    >
                        <motion.div
                            initial={{ opacity: 0, scale: 0.94 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.94 }}
                            onClick={(e) => e.stopPropagation()}
                            className="bg-white rounded-[2rem] max-w-3xl w-full p-6 shadow-2xl space-y-5"
                        >
                            <div className="flex items-center justify-between">
                                <h2 className="text-xl font-black text-slate-900 flex items-center gap-2">
                                    <GitCompare size={20} className="text-indigo-600" /> Compare Two Scans
                                </h2>
                                <button type="button" onClick={() => setShowCompareModal(false)} className="p-2 rounded-xl hover:bg-slate-100 text-slate-400 cursor-pointer">
                                    <X size={18} />
                                </button>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                {comparePair.map((sc, idx) => (
                                    <div key={sc.id || idx} className="bg-slate-50 rounded-2xl p-4 border border-slate-100 space-y-3">
                                        <span className="text-[10px] font-black uppercase tracking-wider text-indigo-600">
                                            Scan {idx + 1} · {formatDate(sc.timestamp)}
                                        </span>
                                        {sc.imageUrl && !sc.imageUrl.includes('image-not-stored') && (
                                            <img src={sc.imageUrl} alt={sc.disease} className="w-full h-44 object-cover rounded-xl border border-slate-200" />
                                        )}
                                        <div>
                                            <h3 className="text-lg font-black text-slate-900">{t(sc.disease) || sc.disease}</h3>
                                            <p className="text-xs font-bold text-slate-500">
                                                {sc.crop || 'Crop'} · Confidence {(normalizeConfidencePct(sc.confidence) ?? 0).toFixed(1)}% · Risk: {sc.severity || 'Unknown'}
                                            </p>
                                        </div>
                                        {notes[String(sc.id)] && (
                                            <p className="text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                                                Note: {notes[String(sc.id)]}
                                            </p>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </div>
    );
};

export default History;
