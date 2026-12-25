import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
    ShieldCheck, Users, MessageSquare, Store, Activity, Trash2,
    RefreshCw, Loader2, Ban, CheckCircle2, AlertTriangle, Lock, RotateCcw, X
} from 'lucide-react';
import { useAuth } from '../services/AuthContext';
import {
    getAdminOverview, getAdminUsers, toggleAdminUserDisabled,
    recycleAdminUser, restoreAdminUser, permanentDeleteAdminUser,
    getPosts, deletePost, getAdminShops, deleteAdminShop
} from '../services/api';

const Admin = () => {
    const { user } = useAuth();
    const [tab, setTab] = useState('overview'); // overview | users | community | shops | health
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [overview, setOverview] = useState(null);
    const [users, setUsers] = useState([]);
    const [recycledUsers, setRecycledUsers] = useState([]);
    const [posts, setPosts] = useState([]);
    const [shops, setShops] = useState([]);
    const [busyId, setBusyId] = useState(null);
    const [notice, setNotice] = useState('');
    const [confirmModal, setConfirmModal] = useState(null); // { title, message, confirmLabel, tone, onConfirm }

    const showNotice = (msg) => {
        setNotice(msg);
        setTimeout(() => setNotice(''), 3500);
    };

    const loadAll = useCallback(async () => {
        if (!user) {
            setError('Please sign in with an admin account.');
            setLoading(false);
            return;
        }
        setLoading(true);
        setError('');
        try {
            const token = await user.getIdToken();
            const [ov, us, ps, sh] = await Promise.all([
                getAdminOverview(token),
                getAdminUsers(token),
                getPosts().catch(() => []),
                getAdminShops(token).catch(() => ({ shops: [] })),
            ]);
            setOverview(ov);
            setUsers(Array.isArray(us?.users) ? us.users : []);
            setRecycledUsers(Array.isArray(us?.recycledUsers) ? us.recycledUsers : []);
            setPosts(Array.isArray(ps) ? ps : []);
            setShops(Array.isArray(sh?.shops) ? sh.shops : []);
        } catch (err) {
            const msg = err.response?.data?.error || err.message || 'Access denied';
            setError(msg);
        } finally {
            setLoading(false);
        }
    }, [user]);

    useEffect(() => {
        const timer = setTimeout(() => loadAll(), 0);
        return () => clearTimeout(timer);
    }, [loadAll]);

    const handleToggleUser = async (target) => {
        setBusyId(target.uid);
        try {
            const token = await user.getIdToken();
            const res = await toggleAdminUserDisabled(token, target.uid, !target.disabled);
            setUsers(prev => prev.map(u => (u.uid === target.uid ? { ...u, disabled: res.disabled } : u)));
            showNotice(`${target.email || target.uid} ${res.disabled ? 'disabled' : 'enabled'}.`);
        } catch (err) {
            showNotice(err.response?.data?.error || 'Failed to update user.');
        } finally {
            setBusyId(null);
        }
    };

    const handleRecycleUser = (target) => {
        const label = target.email || target.phoneNumber || target.displayName || target.uid;
        setConfirmModal({
            title: 'Move User to Recycle Bin',
            message: `Move "${label}" to the Recycle Bin? They won't be able to sign in until restored, and all of their data will remain safe.`,
            confirmLabel: 'Move to Recycle Bin',
            tone: 'amber',
            onConfirm: async () => {
                setConfirmModal(null);
                setBusyId(target.uid);
                try {
                    const token = await user.getIdToken();
                    const res = await recycleAdminUser(token, target.uid);
                    setUsers(prev => prev.filter(u => u.uid !== target.uid));
                    if (res?.user) setRecycledUsers(prev => [res.user, ...prev.filter(r => r.uid !== target.uid)]);
                    showNotice(`${label} moved to Recycle Bin.`);
                } catch (err) {
                    showNotice(err.response?.data?.error || 'Failed to move user to Recycle Bin.');
                } finally {
                    setBusyId(null);
                }
            },
        });
    };

    const handleRestoreUser = async (target) => {
        setBusyId(target.uid);
        try {
            const token = await user.getIdToken();
            const res = await restoreAdminUser(token, target.uid);
            setRecycledUsers(prev => prev.filter(r => r.uid !== target.uid));
            if (res?.user) setUsers(prev => [res.user, ...prev.filter(u => u.uid !== target.uid)]);
            showNotice(`${target.email || target.uid} restored successfully.`);
        } catch (err) {
            showNotice(err.response?.data?.error || 'Failed to restore user.');
        } finally {
            setBusyId(null);
        }
    };

    const handlePermanentDeleteUser = (target) => {
        const label = target.email || target.phoneNumber || target.displayName || target.uid;
        setConfirmModal({
            title: 'Permanently Delete User & All Data',
            message: `Permanently delete "${label}" and ALL of their data (crop scans, profit cycles, synced preferences, community posts, shops, and feedback)? This action cannot be undone.`,
            confirmLabel: 'Delete Forever',
            tone: 'red',
            onConfirm: async () => {
                setConfirmModal(null);
                setBusyId(target.uid);
                try {
                    const token = await user.getIdToken();
                    const res = await permanentDeleteAdminUser(token, target.uid);
                    setRecycledUsers(prev => prev.filter(r => r.uid !== target.uid));
                    const extra = typeof res?.totalDeleted === 'number' ? ` (${res.totalDeleted} related records wiped)` : '';
                    showNotice(`${label} and all data deleted permanently${extra}.`);
                } catch (err) {
                    showNotice(err.response?.data?.error || 'Failed to permanently delete user.');
                } finally {
                    setBusyId(null);
                }
            },
        });
    };

    const handleDeletePost = (id) => {
        setConfirmModal({
            title: 'Delete Community Post',
            message: 'Are you sure you want to permanently remove this community post?',
            confirmLabel: 'Delete Post',
            tone: 'red',
            onConfirm: async () => {
                setConfirmModal(null);
                setBusyId(id);
                try {
                    await deletePost(id);
                    setPosts(prev => prev.filter(p => p.id !== id));
                    showNotice('Post deleted.');
                } catch {
                    showNotice('Failed to delete post.');
                } finally {
                    setBusyId(null);
                }
            },
        });
    };

    const handleDeleteShop = (id) => {
        setConfirmModal({
            title: 'Remove Listed Agri-Shop',
            message: 'Are you sure you want to remove this community-submitted shop from Firestore?',
            confirmLabel: 'Remove Shop',
            tone: 'red',
            onConfirm: async () => {
                setConfirmModal(null);
                setBusyId(id);
                try {
                    const token = await user.getIdToken();
                    await deleteAdminShop(token, id);
                    setShops(prev => prev.filter(s => s.id !== id));
                    showNotice('Shop removed.');
                } catch {
                    showNotice('Failed to remove shop.');
                } finally {
                    setBusyId(null);
                }
            },
        });
    };

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[60vh] gap-3">
                <Loader2 className="w-10 h-10 text-indigo-600 animate-spin" />
                <p className="text-xs font-black uppercase tracking-widest text-slate-400">Verifying admin access...</p>
            </div>
        );
    }

    if (error) {
        return (
            <div className="max-w-lg mx-auto my-20 bg-white rounded-[2rem] p-8 border border-red-100 shadow-lg text-center space-y-4">
                <div className="w-14 h-14 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mx-auto">
                    <Lock size={28} />
                </div>
                <h1 className="text-2xl font-black text-slate-900">Admin Access Restricted</h1>
                <p className="text-sm font-bold text-slate-500">{error}</p>
                <p className="text-xs text-slate-400 font-medium">
                    Sign in with a whitelisted admin email configured in <code className="bg-slate-100 px-1.5 py-0.5 rounded">ADMIN_EMAILS</code>.
                </p>
            </div>
        );
    }

    const reportedPosts = posts.filter(p => (p.reportedCount || 0) > 0);
    const counts = overview?.counts || {};
    const health = overview?.health || {};

    return (
        <div className="max-w-7xl mx-auto space-y-6 pb-24">
            <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div className="flex items-center gap-3.5">
                    <div className="p-3.5 rounded-2xl bg-slate-900 text-white shadow-lg">
                        <ShieldCheck size={28} />
                    </div>
                    <div>
                        <h1 className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight">Admin Control Panel</h1>
                        <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                            Signed in as {overview?.adminEmail}
                        </p>
                    </div>
                </div>
                <button
                    type="button"
                    onClick={loadAll}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black uppercase tracking-wider cursor-pointer"
                >
                    <RefreshCw size={14} /> Refresh Data
                </button>
            </header>

            {notice && (
                <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-2.5 rounded-2xl text-xs font-bold">
                    {notice}
                </div>
            )}

            {/* Tabs */}
            <div className="flex flex-wrap gap-1.5 bg-white p-2 rounded-3xl border border-slate-100 shadow-sm">
                {[
                    { id: 'overview', label: 'Overview', icon: Activity },
                    { id: 'users', label: `Users (${users.length})`, icon: Users },
                    { id: 'recycle', label: `Recycle Bin (${recycledUsers.length})`, icon: Trash2 },
                    { id: 'community', label: `Community (${reportedPosts.length} flagged)`, icon: MessageSquare },
                    { id: 'shops', label: `Agri-Shops (${shops.length})`, icon: Store },
                    { id: 'health', label: 'System Health', icon: ShieldCheck },
                ].map(t => {
                    const Icon = t.icon;
                    return (
                        <button
                            key={t.id}
                            type="button"
                            onClick={() => setTab(t.id)}
                            className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl text-xs font-black uppercase tracking-wider cursor-pointer transition-all ${
                                tab === t.id ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-50'
                            }`}
                        >
                            <Icon size={14} /> {t.label}
                        </button>
                    );
                })}
            </div>

            {tab === 'overview' && (
                <div className="space-y-6">
                    <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
                        {[
                            { label: 'Registered Users', value: counts.users ?? 0, cls: 'text-indigo-600' },
                            { label: 'Total Crop Scans', value: counts.predictions ?? 0, cls: 'text-emerald-600' },
                            { label: 'Community Posts', value: counts.communityPosts ?? 0, cls: 'text-sky-600' },
                            { label: 'Reported Posts', value: counts.reportedPosts ?? 0, cls: (counts.reportedPosts || 0) > 0 ? 'text-red-600' : 'text-emerald-600' },
                            { label: 'Listed Agri-Shops', value: counts.communityShops ?? 0, cls: 'text-amber-600' },
                            { label: 'Profit Cycles', value: counts.profitCycles ?? 0, cls: 'text-slate-900' },
                        ].map(k => (
                            <div key={k.label} className="bg-white rounded-3xl p-6 border border-slate-100 shadow-sm">
                                <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">{k.label}</p>
                                <p className={`text-3xl font-black mt-1 ${k.cls}`}>{k.value}</p>
                            </div>
                        ))}
                    </div>

                    <div className="bg-white rounded-[2rem] p-6 border border-slate-100 shadow-sm space-y-3">
                        <h2 className="text-sm font-black uppercase tracking-widest text-slate-500">Top Diseases Across Platform</h2>
                        {(overview?.topDiseases || []).length > 0 ? (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                {overview.topDiseases.map(d => (
                                    <div key={d.name} className="flex items-center justify-between bg-slate-50 px-4 py-3 rounded-2xl border border-slate-100">
                                        <span className="text-xs font-black text-slate-800 truncate">{d.name}</span>
                                        <span className="text-xs font-black text-red-600">{d.count}</span>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <p className="text-xs font-bold text-slate-400">No cloud scans recorded yet.</p>
                        )}
                    </div>
                </div>
            )}

            {tab === 'users' && (
                <div className="bg-white rounded-[2rem] border border-slate-100 shadow-sm overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left">
                            <thead className="bg-slate-50 border-b border-slate-100 text-[10px] font-black uppercase tracking-widest text-slate-400">
                                <tr>
                                    <th className="py-3.5 px-5">User</th>
                                    <th className="py-3.5 px-5">Provider</th>
                                    <th className="py-3.5 px-5">Status</th>
                                    <th className="py-3.5 px-5">Created</th>
                                    <th className="py-3.5 px-5 text-right">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-50 text-xs">
                                {users.map(u => (
                                    <tr key={u.uid} className="hover:bg-slate-50/70">
                                        <td className="py-3.5 px-5">
                                            <p className="font-black text-slate-900">{u.displayName || 'Farmer'}</p>
                                            <p className="text-[11px] font-bold text-slate-400">{u.email || u.phoneNumber || u.uid}</p>
                                        </td>
                                        <td className="py-3.5 px-5 font-bold text-slate-600">{u.provider}</td>
                                        <td className="py-3.5 px-5">
                                            <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase ${
                                                u.disabled ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'
                                            }`}>
                                                {u.disabled ? 'Disabled' : 'Active'}
                                            </span>
                                        </td>
                                        <td className="py-3.5 px-5 font-bold text-slate-500">
                                            {u.createdAt ? new Date(u.createdAt).toLocaleDateString('en-IN') : '—'}
                                        </td>
                                        <td className="py-3.5 px-5 text-right">
                                            <div className="inline-flex items-center gap-1.5">
                                                <button
                                                    type="button"
                                                    disabled={busyId === u.uid || u.uid === user?.uid}
                                                    onClick={() => handleToggleUser(u)}
                                                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-[10px] font-black uppercase cursor-pointer disabled:opacity-40 ${
                                                        u.disabled ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100' : 'bg-amber-50 text-amber-700 hover:bg-amber-100'
                                                    }`}
                                                >
                                                    {u.disabled ? <CheckCircle2 size={12} /> : <Ban size={12} />}
                                                    {u.disabled ? 'Enable' : 'Disable'}
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={busyId === u.uid || u.uid === user?.uid}
                                                    onClick={() => handleRecycleUser(u)}
                                                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 text-[10px] font-black uppercase cursor-pointer disabled:opacity-40"
                                                    title="Move user to Recycle Bin"
                                                >
                                                    <Trash2 size={12} /> Delete
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {tab === 'recycle' && (
                <div className="bg-white rounded-[2rem] border border-slate-100 shadow-sm overflow-hidden">
                    {recycledUsers.length > 0 ? (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left">
                                <thead className="bg-slate-50 border-b border-slate-100 text-[10px] font-black uppercase tracking-widest text-slate-400">
                                    <tr>
                                        <th className="py-3.5 px-5">User</th>
                                        <th className="py-3.5 px-5">Deleted On</th>
                                        <th className="py-3.5 px-5">Deleted By</th>
                                        <th className="py-3.5 px-5 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-50 text-xs">
                                    {recycledUsers.map(u => (
                                        <tr key={u.uid} className="hover:bg-slate-50/70">
                                            <td className="py-3.5 px-5">
                                                <p className="font-black text-slate-900">{u.displayName || 'Farmer'}</p>
                                                <p className="text-[11px] font-bold text-slate-400">{u.email || u.phoneNumber || u.uid}</p>
                                            </td>
                                            <td className="py-3.5 px-5 font-bold text-slate-500">
                                                {u.deletedAt ? new Date(u.deletedAt).toLocaleString('en-IN') : '—'}
                                            </td>
                                            <td className="py-3.5 px-5 font-bold text-slate-500">{u.deletedBy || 'Admin'}</td>
                                            <td className="py-3.5 px-5 text-right">
                                                <div className="inline-flex items-center gap-1.5">
                                                    <button
                                                        type="button"
                                                        disabled={busyId === u.uid}
                                                        onClick={() => handleRestoreUser(u)}
                                                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[10px] font-black uppercase cursor-pointer disabled:opacity-40"
                                                    >
                                                        <RotateCcw size={12} /> Restore
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={busyId === u.uid}
                                                        onClick={() => handlePermanentDeleteUser(u)}
                                                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-[10px] font-black uppercase cursor-pointer disabled:opacity-40"
                                                    >
                                                        <Trash2 size={12} /> Delete Forever
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <div className="text-center py-16 space-y-2">
                            <Trash2 size={32} className="mx-auto text-slate-300" />
                            <p className="text-sm font-black text-slate-500">Recycle Bin is empty</p>
                            <p className="text-xs font-bold text-slate-400">Deleted users appear here so you can restore them anytime.</p>
                        </div>
                    )}
                </div>
            )}

            {tab === 'community' && (
                <div className="space-y-3">
                    {posts.length > 0 ? posts.map(p => (
                        <div key={p.id} className={`bg-white rounded-2xl p-5 border flex items-start justify-between gap-4 ${
                            (p.reportedCount || 0) > 0 ? 'border-red-200 bg-red-50/30' : 'border-slate-100'
                        }`}>
                            <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                                    <span className="font-black text-slate-900">{p.author || 'Farmer'}</span>
                                    <span className="text-slate-400">· {p.location || 'India'}</span>
                                    {(p.reportedCount || 0) > 0 && (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-100 text-red-700 text-[10px] font-black uppercase">
                                            <AlertTriangle size={10} /> Flagged ({p.reportedCount})
                                        </span>
                                    )}
                                </div>
                                <p className="text-sm font-medium text-slate-700">{p.content}</p>
                            </div>
                            <button
                                type="button"
                                disabled={busyId === p.id}
                                onClick={() => handleDeletePost(p.id)}
                                className="p-2.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 cursor-pointer shrink-0"
                                title="Delete post"
                            >
                                <Trash2 size={15} />
                            </button>
                        </div>
                    )) : (
                        <p className="text-center py-12 bg-white rounded-3xl text-xs font-bold text-slate-400">No community posts found.</p>
                    )}
                </div>
            )}

            {tab === 'shops' && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {shops.length > 0 ? shops.map(s => (
                        <div key={s.id} className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm flex items-start justify-between gap-3">
                            <div className="min-w-0">
                                <h3 className="font-black text-slate-900 truncate">{s.name}</h3>
                                <p className="text-xs font-bold text-slate-500 truncate">{s.location}</p>
                                {s.phone && <p className="text-[11px] font-bold text-emerald-600 mt-1">{s.phone}</p>}
                            </div>
                            <button
                                type="button"
                                disabled={busyId === s.id}
                                onClick={() => handleDeleteShop(s.id)}
                                className="p-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 cursor-pointer shrink-0"
                                title="Remove shop"
                            >
                                <Trash2 size={15} />
                            </button>
                        </div>
                    )) : (
                        <p className="col-span-full text-center py-12 bg-white rounded-3xl text-xs font-bold text-slate-400">
                            No community-submitted shops yet.
                        </p>
                    )}
                </div>
            )}

            {tab === 'health' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {[
                        { label: 'Firebase Admin & Firestore', ok: health.firebase },
                        { label: 'Agmarknet API Key (DATA_GOV_API_KEY)', ok: health.agmarknetKey },
                        { label: 'Google Places Key (GOOGLE_PLACES_API_KEY)', ok: health.googlePlacesKey },
                        { label: 'OpenWeatherMap Key (OPENWEATHER_API_KEY)', ok: health.openWeatherKey },
                        { label: 'Gemini Vision Key (GEMINI_API_KEY)', ok: health.geminiKey },
                    ].map(h => (
                        <div key={h.label} className="bg-white rounded-2xl p-5 border border-slate-100 flex items-center justify-between gap-3">
                            <span className="text-xs font-black text-slate-700">{h.label}</span>
                            <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase ${
                                h.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                            }`}>
                                {h.ok ? 'Configured' : 'Missing'}
                            </span>
                        </div>
                    ))}
                </div>
            )}

            {/* Official In-App Confirmation Modal */}
            <AnimatePresence>
                {confirmModal && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={() => setConfirmModal(null)}
                        className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-sm flex items-center justify-center p-4"
                    >
                        <motion.div
                            initial={{ opacity: 0, scale: 0.94, y: 10 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.94, y: 10 }}
                            transition={{ duration: 0.16 }}
                            onClick={(e) => e.stopPropagation()}
                            className="bg-white rounded-[2rem] max-w-md w-full p-7 shadow-2xl border border-slate-100 space-y-5"
                        >
                            <div className="flex items-start justify-between gap-3">
                                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
                                    confirmModal.tone === 'amber'
                                        ? 'bg-amber-50 text-amber-600'
                                        : 'bg-red-50 text-red-600'
                                }`}>
                                    {confirmModal.tone === 'amber' ? <AlertTriangle size={24} /> : <Trash2 size={24} />}
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setConfirmModal(null)}
                                    className="p-2 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer"
                                    aria-label="Close modal"
                                >
                                    <X size={18} />
                                </button>
                            </div>

                            <div className="space-y-1.5">
                                <p className="text-[10px] font-black uppercase tracking-widest text-emerald-600">
                                    Smart Crop Doctor · Admin Action
                                </p>
                                <h2 className="text-xl font-black text-slate-900">{confirmModal.title}</h2>
                                <p className="text-sm font-medium text-slate-600 leading-relaxed">
                                    {confirmModal.message}
                                </p>
                            </div>

                            <div className="flex items-center justify-end gap-2.5 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setConfirmModal(null)}
                                    className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-black uppercase tracking-wider cursor-pointer transition-all"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    onClick={confirmModal.onConfirm}
                                    className={`px-5 py-2.5 rounded-xl text-white text-xs font-black uppercase tracking-wider cursor-pointer shadow-md transition-all ${
                                        confirmModal.tone === 'amber'
                                            ? 'bg-amber-500 hover:bg-amber-600'
                                            : 'bg-red-600 hover:bg-red-700'
                                    }`}
                                >
                                    {confirmModal.confirmLabel}
                                </button>
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
};

export default Admin;
