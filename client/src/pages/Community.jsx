import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useLocation, useNavigate } from 'react-router-dom';
import {
    MessageSquare, Heart, Share2, Plus, Users, Trash2, Clock,
    Loader2, X, Send, Camera, Leaf, Lightbulb, Award, MapPin,
    Bookmark, Search, Bug, Sprout, HelpCircle, CheckCircle,
    Mic, MicOff, Pencil, Flag, Image as ImageIcon, Check,
    BadgeCheck, ArrowUpDown
} from 'lucide-react';
import { ref as storageRef, uploadBytes, getDownloadURL } from 'firebase/storage';
import { storage } from '../services/firebase';
import { useLanguage } from '../services/LanguageContext';
import { useAuth } from '../services/AuthContext';
import {
    getPosts, deletePost, createPost, updatePost,
    likePost, commentPost, updateComment, deleteComment,
    toggleSolvedPost, reportPost
} from '../services/api';

const POST_TYPES = [
    { id: 'disease', label: 'diseaseReport', fallback: 'Disease Report', icon: Bug, color: 'text-red-600 bg-red-50', border: 'border-red-200', badge: 'bg-red-500' },
    { id: 'discussion', label: 'discussion', fallback: 'Discussion', icon: MessageSquare, color: 'text-blue-600 bg-blue-50', border: 'border-blue-200', badge: 'bg-blue-500' },
    { id: 'tip', label: 'farmTip', fallback: 'Farm Tip', icon: Lightbulb, color: 'text-amber-600 bg-amber-50', border: 'border-amber-200', badge: 'bg-amber-500' },
    { id: 'success', label: 'successStory', fallback: 'Success Story', icon: Award, color: 'text-green-600 bg-green-50', border: 'border-green-200', badge: 'bg-green-500' },
    { id: 'help', label: 'needHelp', fallback: 'Need Help', icon: HelpCircle, color: 'text-purple-600 bg-purple-50', border: 'border-purple-200', badge: 'bg-purple-500' },
];

const CROP_TAGS = ['Paddy', 'Wheat', 'Tomato', 'Cotton', 'Maize', 'Chilli', 'Onion', 'Potato', 'Sugarcane', 'Turmeric', 'Groundnut', 'Soyabean', 'Banana', 'Mango', 'Other'];
const QUICK_CROPS = ['All', 'Tomato', 'Paddy', 'Cotton', 'Chilli', 'Wheat', 'Maize', 'Potato', 'Onion'];

const SPEECH_LOCALE = {
    en: 'en-IN',
    hi: 'hi-IN',
    te: 'te-IN',
    kn: 'kn-IN',
    ta: 'ta-IN',
    ml: 'ml-IN'
};

const getPostTypeConfig = (type) => POST_TYPES.find(item => item.id === type) || POST_TYPES[1];

const compressImageToBlob = (file, maxDim = 800, quality = 0.72) => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Could not read image'));
        reader.onload = () => {
            const img = new window.Image();
            img.onerror = () => reject(new Error('Invalid image file'));
            img.onload = () => {
                let { width, height } = img;
                if (width > maxDim || height > maxDim) {
                    const ratio = Math.min(maxDim / width, maxDim / height);
                    width = Math.round(width * ratio);
                    height = Math.round(height * ratio);
                }
                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, width, height);
                const dataUrl = canvas.toDataURL('image/jpeg', quality);
                canvas.toBlob(
                    (blob) => resolve({ blob, dataUrl }),
                    'image/jpeg',
                    quality
                );
            };
            img.src = reader.result;
        };
        reader.readAsDataURL(file);
    });
};

const Community = () => {
    const { t, lang } = useLanguage();
    const { user } = useAuth();
    const location = useLocation();
    const navigate = useNavigate();

    const savedStorageKey = user ? `community_saved_${user.uid}` : 'community_saved_guest';

    const [posts, setPosts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [activeTab, setActiveTab] = useState('all');
    const [sortBy, setSortBy] = useState('newest'); // 'newest' | 'liked' | 'unanswered'
    const [selectedCropFilter, setSelectedCropFilter] = useState('All');
    const [searchQuery, setSearchQuery] = useState('');

    // Create / Edit form state
    const [editingPostId, setEditingPostId] = useState(null);
    const [postType, setPostType] = useState('discussion');
    const [newPostContent, setNewPostContent] = useState('');
    const [postLocation, setPostLocation] = useState('');
    const [selectedCrops, setSelectedCrops] = useState([]);
    const [photoFile, setPhotoFile] = useState(null);
    const [photoPreview, setPhotoPreview] = useState(null);
    const [isPosting, setIsPosting] = useState(false);

    // Comments & UI state
    const [expandedPostId, setExpandedPostId] = useState(null);
    const [commentText, setCommentText] = useState('');
    const [editingComment, setEditingComment] = useState(null); // { postId, index, text }
    const [lightboxImage, setLightboxImage] = useState(null);
    const [reportedIds, setReportedIds] = useState(() => new Set());
    const [listeningTarget, setListeningTarget] = useState(null); // 'post' | 'comment' | null
    const recognitionRef = useRef(null);
    const fileInputRef = useRef(null);

    const [savedPosts, setSavedPosts] = useState(() => {
        try {
            const raw = localStorage.getItem(savedStorageKey);
            const arr = raw ? JSON.parse(raw) : [];
            return new Set(Array.isArray(arr) ? arr : []);
        } catch {
            return new Set();
        }
    });

    useEffect(() => {
        try {
            localStorage.setItem(savedStorageKey, JSON.stringify(Array.from(savedPosts)));
        } catch {
            // Ignore storage quota errors
        }
    }, [savedPosts, savedStorageKey]);

    const fetchPosts = useCallback(async () => {
        try {
            const data = await getPosts();
            setPosts(Array.isArray(data) ? data : []);
        } catch (err) {
            console.error('Community Fetch Error:', err);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchPosts();
    }, [fetchPosts]);

    // Auto-open pre-filled post modal when navigating from Detection -> "Ask Experts"
    useEffect(() => {
        const prefill = location.state?.prefillPost;
        if (!prefill) return;
        const timer = setTimeout(() => {
            setEditingPostId(null);
            setPostType(prefill.type || 'disease');
            setNewPostContent(prefill.content || '');
            setSelectedCrops(Array.isArray(prefill.crops) ? prefill.crops : []);
            setPhotoFile(null);
            setPhotoPreview(prefill.imageUrl || null);
            setIsModalOpen(true);
            navigate(location.pathname, { replace: true, state: {} });
        }, 0);
        return () => clearTimeout(timer);
    }, [location.state, location.pathname, navigate]);

    // Cleanup voice recognition on unmount
    useEffect(() => {
        return () => {
            if (recognitionRef.current) {
                try { recognitionRef.current.stop(); } catch { /* ignore */ }
            }
        };
    }, []);

    const toggleVoiceInput = (target) => {
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SpeechRecognition) {
            alert('Voice typing is not supported in this browser. Please try Chrome or Edge.');
            return;
        }

        if (listeningTarget === target && recognitionRef.current) {
            recognitionRef.current.stop();
            setListeningTarget(null);
            return;
        }

        if (recognitionRef.current) {
            try { recognitionRef.current.stop(); } catch { /* ignore */ }
        }

        const recognition = new SpeechRecognition();
        recognition.lang = SPEECH_LOCALE[lang] || 'en-IN';
        recognition.interimResults = false;
        recognition.maxAlternatives = 1;

        recognition.onstart = () => setListeningTarget(target);
        recognition.onresult = (event) => {
            const transcript = event.results?.[0]?.[0]?.transcript || '';
            if (!transcript) return;
            if (target === 'post') {
                setNewPostContent(prev => (prev ? `${prev} ${transcript}` : transcript));
            } else {
                setCommentText(prev => (prev ? `${prev} ${transcript}` : transcript));
            }
        };
        recognition.onerror = () => setListeningTarget(null);
        recognition.onend = () => setListeningTarget(null);

        recognitionRef.current = recognition;
        recognition.start();
    };

    const handlePhotoSelected = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (!file.type.startsWith('image/')) {
            alert('Please select a valid image file.');
            return;
        }
        try {
            const { dataUrl } = await compressImageToBlob(file);
            setPhotoFile(file);
            setPhotoPreview(dataUrl);
        } catch (err) {
            console.error('Photo preview failed:', err);
        }
    };

    const openNewPostModal = (type = 'discussion', triggerPhoto = false) => {
        setEditingPostId(null);
        setPostType(type);
        setNewPostContent('');
        setPostLocation('');
        setSelectedCrops([]);
        setPhotoFile(null);
        setPhotoPreview(null);
        setIsModalOpen(true);
        if (triggerPhoto) {
            setTimeout(() => fileInputRef.current?.click(), 180);
        }
    };

    const openEditModal = (post) => {
        setEditingPostId(post.id);
        setPostType(post.type || 'discussion');
        setNewPostContent(post.content || '');
        setPostLocation(post.location || '');
        setSelectedCrops(Array.isArray(post.crops) ? post.crops : []);
        setPhotoFile(null);
        setPhotoPreview(post.imageUrl || null);
        setIsModalOpen(true);
    };

    const handleDelete = async (e, id) => {
        e.stopPropagation();
        if (!window.confirm(t('confirmDeleteExt') || 'Delete this post?')) return;
        try {
            await deletePost(id);
            setPosts(prev => prev.filter(p => p.id !== id));
        } catch (err) {
            console.error('Delete failed', err);
        }
    };

    const handleLike = async (post) => {
        const uid = user?.uid || 'guest';
        const prevPosts = posts;
        const alreadyLiked = Array.isArray(post.likedBy) && post.likedBy.includes(uid);

        // Optimistic toggle
        setPosts(curr => curr.map(p => {
            if (p.id !== post.id) return p;
            const likedBy = Array.isArray(p.likedBy) ? p.likedBy : [];
            const nextLikedBy = alreadyLiked ? likedBy.filter(x => x !== uid) : [...likedBy, uid];
            const nextLikes = Math.max(0, (p.likes || 0) + (alreadyLiked ? -1 : 1));
            return { ...p, likes: nextLikes, likedBy: nextLikedBy };
        }));

        try {
            const res = await likePost(post.id, user?.uid || null);
            if (res && typeof res.likes === 'number') {
                setPosts(curr => curr.map(p => p.id === post.id ? { ...p, likes: res.likes, likedBy: res.likedBy || p.likedBy } : p));
            }
        } catch (err) {
            console.error('Like failed:', err);
            setPosts(prevPosts);
        }
    };

    const handleSave = (id) => {
        setSavedPosts(prev => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    const handleReport = async (id) => {
        if (reportedIds.has(id)) return;
        if (!window.confirm('Report this post for review?')) return;
        try {
            await reportPost(id);
            setReportedIds(prev => new Set(prev).add(id));
        } catch (err) {
            console.error('Report failed:', err);
        }
    };

    const handleMarkSolved = async (postId, commentIndex) => {
        try {
            const res = await toggleSolvedPost(postId, commentIndex, user?.uid || null);
            if (res?.success) {
                setPosts(prev => prev.map(p => p.id === postId ? {
                    ...p,
                    solved: res.solved,
                    acceptedCommentIndex: res.acceptedCommentIndex
                } : p));
            }
        } catch (err) {
            console.error('Mark solved failed:', err);
        }
    };

    const handleCommentSubmit = async (postId) => {
        if (!commentText.trim()) return;
        try {
            const result = await commentPost(
                postId,
                commentText,
                user?.displayName || user?.email?.split('@')[0] || 'Farmer',
                user?.uid || null
            );
            setPosts(prev => prev.map(p => {
                if (p.id !== postId) return p;
                return { ...p, comments: [...(p.comments || []), result.comment], replies: (p.replies || 0) + 1 };
            }));
            setCommentText('');
        } catch (err) {
            console.error('Comment failed:', err);
        }
    };

    const handleSaveEditedComment = async () => {
        if (!editingComment || !editingComment.text.trim()) return;
        const { postId, index, text } = editingComment;
        try {
            const res = await updateComment(postId, index, text.trim(), user?.uid || null);
            setPosts(prev => prev.map(p => {
                if (p.id !== postId) return p;
                const nextComments = [...(p.comments || [])];
                if (nextComments[index]) {
                    nextComments[index] = res?.comment || { ...nextComments[index], text: text.trim(), edited: true };
                }
                return { ...p, comments: nextComments };
            }));
            setEditingComment(null);
        } catch (err) {
            console.error('Edit comment failed:', err);
        }
    };

    const handleDeleteComment = async (postId, index) => {
        if (!window.confirm('Delete this reply?')) return;
        try {
            const res = await deleteComment(postId, index, user?.uid || null);
            setPosts(prev => prev.map(p => {
                if (p.id !== postId) return p;
                const nextComments = Array.isArray(res?.comments) ? res.comments : (p.comments || []).filter((_, i) => i !== index);
                return {
                    ...p,
                    comments: nextComments,
                    replies: typeof res?.replies === 'number' ? res.replies : nextComments.length,
                    solved: typeof res?.solved === 'boolean' ? res.solved : p.solved,
                    acceptedCommentIndex: res?.acceptedCommentIndex !== undefined ? res.acceptedCommentIndex : p.acceptedCommentIndex
                };
            }));
        } catch (err) {
            console.error('Delete comment failed:', err);
        }
    };

    const isVerifiedExpert = (entity) =>
        Boolean(entity?.verified) || /^(dr\.?|agronomist|expert)/i.test((entity?.author || '').trim());

    const handleSubmitPost = async (e) => {
        e.preventDefault();
        if (!newPostContent.trim()) return;
        setIsPosting(true);

        try {
            if (editingPostId) {
                await updatePost(editingPostId, newPostContent.trim(), user?.uid || null);
                setPosts(prev => prev.map(p => p.id === editingPostId ? { ...p, content: newPostContent.trim(), edited: true } : p));
                setEditingPostId(null);
                setIsModalOpen(false);
                return;
            }

            // Upload compressed photo to Firebase Storage when possible; fallback to compressed data URL
            let uploadedImageUrl = photoPreview || null;
            if (photoFile && photoPreview) {
                try {
                    const { blob } = await compressImageToBlob(photoFile);
                    const fileRef = storageRef(storage, `community/${user?.uid || 'anon'}_${Date.now()}.jpg`);
                    await uploadBytes(fileRef, blob, { contentType: 'image/jpeg' });
                    uploadedImageUrl = await getDownloadURL(fileRef);
                } catch {
                    uploadedImageUrl = photoPreview;
                }
            }

            const newPost = await createPost(
                newPostContent.trim(),
                user?.displayName || user?.email?.split('@')[0] || 'Farmer',
                user?.photoURL || null,
                {
                    type: postType,
                    crops: selectedCrops,
                    userId: user?.uid || null,
                    location: postLocation.trim() || 'India',
                    imageUrl: uploadedImageUrl
                }
            );

            setPosts(prev => [{
                ...newPost,
                type: newPost.type || postType,
                location: newPost.location || postLocation.trim() || 'India',
                comments: newPost.comments || [],
                crops: newPost.crops || selectedCrops,
                imageUrl: newPost.imageUrl || uploadedImageUrl,
                likedBy: newPost.likedBy || []
            }, ...prev]);

            setNewPostContent('');
            setPostLocation('');
            setSelectedCrops([]);
            setPhotoFile(null);
            setPhotoPreview(null);
            setIsModalOpen(false);
        } catch (err) {
            console.error('Failed to save post:', err);
            alert('Could not save post. Please check your connection and try again.');
        } finally {
            setIsPosting(false);
        }
    };

    const getInitials = (name) => (name || 'F').charAt(0).toUpperCase();
    const AVATAR_COLORS = ['#10b981', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4'];
    const getAvatarColor = (name) => AVATAR_COLORS[(name || '').length % AVATAR_COLORS.length];

    const formatDate = (ts) => {
        if (!ts) return t('justNow') || 'Just now';
        try {
            const d = ts.seconds ? new Date(ts.seconds * 1000) : ts._seconds ? new Date(ts._seconds * 1000) : new Date(ts);
            const diff = Date.now() - d;
            if (diff < 60000) return t('justNow') || 'Just now';
            if (diff < 3600000) return `${Math.floor(diff / 60000)}${t('mins') || 'm'} ${t('ago') || 'ago'}`;
            if (diff < 86400000) return `${Math.floor(diff / 3600000)}${t('hrs') || 'h'} ${t('ago') || 'ago'}`;
            return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
        } catch {
            return t('justNow') || 'Just now';
        }
    };

    const TABS = [
        { id: 'all', label: t('allPosts') || 'All Posts', icon: Users },
        { id: 'disease', label: t('diseaseReport') || 'Disease Report', icon: Bug },
        { id: 'tip', label: t('tips') || 'Tips', icon: Lightbulb },
        { id: 'solved', label: 'Solved', icon: CheckCircle },
        { id: 'mine', label: 'My Posts', icon: Pencil },
        { id: 'saved', label: 'Saved', icon: Bookmark },
    ];

    const currentUid = user?.uid || null;
    const getSafeTimeMs = (ts) => {
        if (!ts) return 0;
        if (ts.seconds) return ts.seconds * 1000;
        if (ts._seconds) return ts._seconds * 1000;
        const d = new Date(ts);
        return isNaN(d.getTime()) ? 0 : d.getTime();
    };

    const filteredPosts = posts.filter(post => {
        const effectiveType = post.type || 'discussion';
        const matchTab =
            activeTab === 'all' ? true :
            activeTab === 'solved' ? Boolean(post.solved) :
            activeTab === 'mine' ? Boolean(currentUid && post.userId === currentUid) :
            activeTab === 'saved' ? savedPosts.has(post.id) :
            effectiveType === activeTab;

        const matchCrop =
            selectedCropFilter === 'All' ||
            (Array.isArray(post.crops) && post.crops.some(c => c.toLowerCase() === selectedCropFilter.toLowerCase())) ||
            (post.content || '').toLowerCase().includes(selectedCropFilter.toLowerCase());

        const q = searchQuery.trim().toLowerCase();
        const matchSearch =
            !q ||
            (post.content || '').toLowerCase().includes(q) ||
            (post.author || '').toLowerCase().includes(q) ||
            (post.location || '').toLowerCase().includes(q) ||
            (Array.isArray(post.crops) && post.crops.some(c => c.toLowerCase().includes(q)));

        return matchTab && matchCrop && matchSearch;
    }).sort((a, b) => {
        if (sortBy === 'liked') return (b.likes || 0) - (a.likes || 0);
        if (sortBy === 'unanswered') {
            const aRep = (a.comments?.length || a.replies || 0);
            const bRep = (b.comments?.length || b.replies || 0);
            if ((aRep === 0) !== (bRep === 0)) return aRep === 0 ? -1 : 1;
            return getSafeTimeMs(b.timestamp) - getSafeTimeMs(a.timestamp);
        }
        return getSafeTimeMs(b.timestamp) - getSafeTimeMs(a.timestamp);
    });

    // Real computed community stats
    const totalReplies = posts.reduce((sum, p) => sum + (p.replies || (p.comments?.length || 0)), 0);
    const totalDiseaseReports = posts.filter(p => p.type === 'disease').length;
    const totalSolved = posts.filter(p => p.solved).length;

    return (
        <div className="min-h-screen bg-slate-50 pb-24 px-2 sm:px-4">
            <div className="max-w-5xl mx-auto">
                {/* HEADER */}
                <div className="mb-6">
                    <div className="flex items-center justify-between flex-wrap gap-4">
                        <div>
                            <h1 className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tighter flex items-center gap-3">
                                <div className="w-10 h-10 bg-green-600 rounded-2xl flex items-center justify-center shrink-0">
                                    <Leaf className="text-white" size={22} />
                                </div>
                                {t('communityTitle2') || 'Crop Community'}
                            </h1>
                            <p className="text-slate-500 font-semibold text-sm mt-1">
                                {t('communitySubtitleTagline') || 'Connect · Learn · Share with Indian Farmers'}
                            </p>
                        </div>
                        <button
                            onClick={() => openNewPostModal('discussion')}
                            className="flex items-center gap-2 bg-green-600 text-white px-5 py-3 rounded-2xl font-black text-xs sm:text-sm uppercase tracking-wide shadow-lg shadow-green-200 hover:bg-green-700 transition-all active:scale-95"
                        >
                            <Plus size={18} /> {t('newPostContent') || 'New Post'}
                        </button>
                    </div>
                </div>

                {/* MAIN GRID */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* FEED COLUMN */}
                    <div className="lg:col-span-2 space-y-5">
                        {/* QUICK-POST COMPOSER BAR (Farmer-friendly top entry) */}
                        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-4 space-y-3">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-2xl bg-green-600 text-white font-black flex items-center justify-center shrink-0">
                                    {getInitials(user?.displayName || user?.email)}
                                </div>
                                <button
                                    type="button"
                                    onClick={() => openNewPostModal('help')}
                                    className="flex-1 text-left bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-2xl px-4 py-3 text-sm font-semibold text-slate-400 transition-all"
                                >
                                    Ask a question, share a tip, or post a leaf photo...
                                </button>
                            </div>
                            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100">
                                <button
                                    type="button"
                                    onClick={() => openNewPostModal('disease', true)}
                                    className="flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 transition-all"
                                >
                                    <Camera size={15} /> Add Photo
                                </button>
                                <button
                                    type="button"
                                    onClick={() => openNewPostModal('help')}
                                    className="flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold text-purple-700 bg-purple-50 hover:bg-purple-100 transition-all"
                                >
                                    <HelpCircle size={15} /> Ask Help
                                </button>
                                <button
                                    type="button"
                                    onClick={() => openNewPostModal('tip')}
                                    className="flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold text-amber-700 bg-amber-50 hover:bg-amber-100 transition-all"
                                >
                                    <Lightbulb size={15} /> Share Tip
                                </button>
                            </div>
                        </div>

                        {/* SEARCH */}
                        <div className="flex items-center gap-3 bg-white border border-slate-200 rounded-2xl px-4 py-2.5 shadow-sm focus-within:border-green-400 focus-within:ring-2 focus-within:ring-green-100 transition-all">
                            <Search size={18} className="text-slate-400 shrink-0" />
                            <input
                                id="community-search"
                                name="community-search"
                                type="text"
                                value={searchQuery}
                                onChange={e => setSearchQuery(e.target.value)}
                                placeholder={t('searchCommunity') || 'Search posts, crops, farmers...'}
                                className="bg-transparent outline-none w-full text-sm font-semibold text-slate-700 placeholder:text-slate-300"
                            />
                            {searchQuery && (
                                <button onClick={() => setSearchQuery('')}>
                                    <X size={16} className="text-slate-400 hover:text-slate-600" />
                                </button>
                            )}
                        </div>

                        {/* ONE-TAP CROP CHIPS */}
                        <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-hide">
                            {QUICK_CROPS.map(crop => (
                                <button
                                    key={crop}
                                    type="button"
                                    onClick={() => setSelectedCropFilter(crop)}
                                    className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap border transition-all shrink-0 ${
                                        selectedCropFilter === crop
                                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                                            : 'bg-white text-slate-600 border-slate-200 hover:border-emerald-300'
                                    }`}
                                >
                                    {crop === 'All' ? 'All Crops' : (t(crop) || crop)}
                                </button>
                            ))}
                        </div>

                        {/* TABS + SORT TOGGLE (all tabs visible without clipping) */}
                        <div className="space-y-2.5">
                            <div className="flex flex-wrap items-center gap-2">
                                {TABS.map(tab => {
                                    const Icon = tab.icon;
                                    const active = activeTab === tab.id;
                                    return (
                                        <button
                                            key={tab.id}
                                            type="button"
                                            onClick={() => setActiveTab(tab.id)}
                                            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-2xl font-black text-[11px] uppercase tracking-wide whitespace-nowrap transition-all ${
                                                active ? 'bg-slate-900 text-white shadow-md' : 'bg-white text-slate-500 border border-slate-200 hover:border-slate-400'
                                            }`}
                                        >
                                            <Icon size={13} /> {tab.label}
                                        </button>
                                    );
                                })}

                                <div className="ml-auto flex items-center gap-1.5 bg-white border border-slate-200 rounded-2xl px-3 py-1.5 shrink-0">
                                    <ArrowUpDown size={13} className="text-slate-400" />
                                    <select
                                        id="community-sort"
                                        name="community-sort"
                                        value={sortBy}
                                        onChange={e => setSortBy(e.target.value)}
                                        className="bg-transparent text-[11px] font-black text-slate-700 outline-none cursor-pointer"
                                    >
                                        <option value="newest">Newest</option>
                                        <option value="liked">Most Liked</option>
                                        <option value="unanswered">Unanswered</option>
                                    </select>
                                </div>
                            </div>
                        </div>

                        {/* POSTS LIST */}
                        {loading ? (
                            <div className="flex flex-col items-center justify-center py-20 gap-4 bg-white rounded-3xl border border-slate-100">
                                <Loader2 className="w-10 h-10 text-green-500 animate-spin" />
                                <p className="text-slate-400 font-black uppercase tracking-widest text-xs">
                                    {t('loadingCommunity') || 'Loading Community...'}
                                </p>
                            </div>
                        ) : filteredPosts.length > 0 ? (
                            filteredPosts.map((post, idx) => {
                                const cfg = getPostTypeConfig(post.type);
                                const Icon = cfg.icon;
                                const isExpanded = expandedPostId === post.id;
                                const isSaved = savedPosts.has(post.id);
                                const isLiked = Array.isArray(post.likedBy) && post.likedBy.includes(user?.uid || 'guest');
                                const isOwner = Boolean(user && (post.userId === user.uid || (!post.userId && post.author === user.displayName)));
                                const comments = Array.isArray(post.comments) ? post.comments : [];
                                const acceptedIdx = Number.isInteger(post.acceptedCommentIndex) ? post.acceptedCommentIndex : null;

                                return (
                                    <motion.div
                                        key={post.id}
                                        initial={{ opacity: 0, y: 16 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        transition={{ delay: Math.min(idx * 0.03, 0.25) }}
                                        className="bg-white rounded-3xl border border-slate-100 shadow-md hover:shadow-xl hover-lift transition-all overflow-hidden"
                                    >
                                        <div className={`h-1 ${post.solved ? 'bg-emerald-500' : cfg.badge} w-full`} />

                                        <div className="p-5 sm:p-6">
                                            {/* Author Row */}
                                            <div className="flex items-start justify-between gap-2 mb-3">
                                                <div className="flex items-center gap-3 min-w-0">
                                                    <div
                                                        className="w-11 h-11 rounded-2xl flex items-center justify-center text-white text-base font-black shadow-sm shrink-0"
                                                        style={{ backgroundColor: getAvatarColor(post.author) }}
                                                    >
                                                        {getInitials(post.author)}
                                                    </div>
                                                    <div className="min-w-0">
                                                        <div className="flex items-center gap-1.5 flex-wrap">
                                                            <span className="text-sm font-black text-slate-900 truncate">{post.author || 'Farmer'}</span>
                                                            {isVerifiedExpert(post) && (
                                                                <span className="inline-flex items-center gap-0.5 text-[10px] font-black bg-blue-50 text-blue-600 border border-blue-200 px-1.5 py-0.5 rounded-full">
                                                                    <BadgeCheck size={11} className="fill-blue-600 text-white" /> Expert
                                                                </span>
                                                            )}
                                                            <span className={`flex items-center gap-1 text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${cfg.color}`}>
                                                                <Icon size={10} /> {t(cfg.label) || cfg.fallback}
                                                            </span>
                                                            {post.solved && (
                                                                <span className="flex items-center gap-1 text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700">
                                                                    <CheckCircle size={10} /> Solved
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div className="flex items-center gap-2 text-[11px] text-slate-400 font-semibold mt-0.5 flex-wrap">
                                                            <span className="flex items-center gap-1">
                                                                <Clock size={11} className="text-green-500" /> {formatDate(post.timestamp)}
                                                            </span>
                                                            {post.edited && <span className="text-[10px] italic text-slate-300">(edited)</span>}
                                                            {post.location && (
                                                                <span className="flex items-center gap-0.5">
                                                                    <MapPin size={11} /> {post.location}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>

                                                <div className="flex items-center gap-1 shrink-0">
                                                    {isOwner ? (
                                                        <>
                                                            <button
                                                                onClick={() => openEditModal(post)}
                                                                className="p-2 text-slate-300 hover:text-blue-600 hover:bg-blue-50 rounded-xl transition-all"
                                                                title="Edit post"
                                                            >
                                                                <Pencil size={15} />
                                                            </button>
                                                            <button
                                                                onClick={(e) => handleDelete(e, post.id)}
                                                                className="p-2 text-slate-300 hover:text-red-500 hover:bg-red-50 rounded-xl transition-all"
                                                                title="Delete post"
                                                            >
                                                                <Trash2 size={15} />
                                                            </button>
                                                        </>
                                                    ) : (
                                                        <button
                                                            onClick={() => handleReport(post.id)}
                                                            disabled={reportedIds.has(post.id)}
                                                            className={`p-2 rounded-xl transition-all ${reportedIds.has(post.id) ? 'text-amber-500' : 'text-slate-300 hover:text-amber-500 hover:bg-amber-50'}`}
                                                            title={reportedIds.has(post.id) ? 'Reported' : 'Report post'}
                                                        >
                                                            <Flag size={14} />
                                                        </button>
                                                    )}
                                                </div>
                                            </div>

                                            {/* Content */}
                                            <p className="text-slate-700 font-semibold leading-relaxed text-[15px] mb-3 whitespace-pre-wrap">
                                                {post.content}
                                            </p>

                                            {/* Post Photo */}
                                            {post.imageUrl && (
                                                <div
                                                    onClick={() => setLightboxImage(post.imageUrl)}
                                                    className="mb-3 rounded-2xl overflow-hidden border border-slate-100 cursor-zoom-in max-h-80 bg-slate-900"
                                                >
                                                    <img src={post.imageUrl} alt="Farmer crop post" className="w-full h-full max-h-80 object-cover hover:scale-[1.02] transition-transform" />
                                                </div>
                                            )}

                                            {/* Crop Tags */}
                                            {post.crops?.length > 0 && (
                                                <div className="flex flex-wrap gap-1.5 mb-3">
                                                    {post.crops.map(crop => (
                                                        <span key={crop} className="flex items-center gap-1 bg-green-50 text-green-700 text-[11px] font-black px-2.5 py-1 rounded-full border border-green-200">
                                                            <Sprout size={11} /> {t(crop) || crop}
                                                        </span>
                                                    ))}
                                                </div>
                                            )}

                                            {/* Pinned Accepted Solution Preview when collapsed */}
                                            {!isExpanded && post.solved && acceptedIdx !== null && comments[acceptedIdx] && (
                                                <button
                                                    type="button"
                                                    onClick={() => setExpandedPostId(post.id)}
                                                    className="w-full text-left mb-3 bg-emerald-50 border border-emerald-200 rounded-2xl p-3 flex items-start gap-2.5 hover:bg-emerald-100/70 transition-all"
                                                >
                                                    <CheckCircle size={16} className="text-emerald-600 shrink-0 mt-0.5" />
                                                    <div className="min-w-0">
                                                        <p className="text-[10px] font-black uppercase tracking-wider text-emerald-700">Best Answer · {comments[acceptedIdx].author}</p>
                                                        <p className="text-xs font-semibold text-emerald-900 truncate">{comments[acceptedIdx].text}</p>
                                                    </div>
                                                </button>
                                            )}

                                            {/* Action Buttons */}
                                            <div className="flex items-center gap-2 pt-3 border-t border-slate-100 flex-wrap">
                                                <button
                                                    onClick={() => handleLike(post)}
                                                    className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-black text-xs transition-all ${
                                                        isLiked ? 'bg-red-50 text-red-600' : 'bg-slate-50 text-slate-500 hover:bg-red-50 hover:text-red-500'
                                                    }`}
                                                >
                                                    <Heart size={15} className={isLiked ? 'fill-red-500' : ''} />
                                                    {post.likes || 0}
                                                </button>

                                                <button
                                                    onClick={() => setExpandedPostId(isExpanded ? null : post.id)}
                                                    className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-black text-xs transition-all ${
                                                        isExpanded ? 'bg-green-100 text-green-700' : 'bg-slate-50 text-slate-500 hover:bg-green-50 hover:text-green-700'
                                                    }`}
                                                >
                                                    <MessageSquare size={15} />
                                                    {comments.length || post.replies || 0} {isExpanded ? 'Hide' : 'Reply'}
                                                </button>

                                                <button
                                                    onClick={() => handleSave(post.id)}
                                                    className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl font-black text-xs transition-all ${
                                                        isSaved ? 'bg-amber-50 text-amber-600' : 'bg-slate-50 text-slate-500 hover:bg-amber-50 hover:text-amber-600'
                                                    }`}
                                                >
                                                    <Bookmark size={15} className={isSaved ? 'fill-amber-500' : ''} />
                                                    {isSaved ? 'Saved' : (t('save') || 'Save')}
                                                </button>

                                                <div className="ml-auto flex items-center gap-1.5">
                                                    <a
                                                        href={`https://wa.me/?text=${encodeURIComponent(`Smart Crop Doctor Community:\n${post.author || 'Farmer'}: ${post.content}\n\nJoin at: ${window.location.origin}/community`)}`}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="flex items-center gap-1 px-3 py-2 bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white rounded-xl font-black text-xs transition-all"
                                                        title="Share on WhatsApp"
                                                    >
                                                        WhatsApp
                                                    </a>
                                                    <button
                                                        onClick={() => {
                                                            const text = `${post.author || 'Farmer'}: ${post.content}`;
                                                            if (navigator.share) {
                                                                navigator.share({ title: 'Smart Crop Doctor', text }).catch(() => {});
                                                            } else if (navigator.clipboard) {
                                                                navigator.clipboard.writeText(text).then(() => alert('Post copied to clipboard!')).catch(() => {});
                                                            }
                                                        }}
                                                        className="flex items-center gap-1 px-3 py-2 bg-slate-50 text-slate-500 hover:bg-blue-50 hover:text-blue-600 rounded-xl font-black text-xs transition-all"
                                                        title="Share / Copy"
                                                    >
                                                        <Share2 size={14} /> <span className="hidden sm:inline">{t('share') || 'Share'}</span>
                                                    </button>
                                                </div>
                                            </div>

                                            {/* Comments */}
                                            <AnimatePresence>
                                                {isExpanded && (
                                                    <motion.div
                                                        initial={{ opacity: 0, height: 0 }}
                                                        animate={{ opacity: 1, height: 'auto' }}
                                                        exit={{ opacity: 0, height: 0 }}
                                                        className="overflow-hidden"
                                                    >
                                                        <div className="pt-4 mt-3 border-t border-dashed border-slate-200 space-y-3">
                                                            {comments.map((c, i) => {
                                                                const isAccepted = acceptedIdx === i;
                                                                const isCommentOwner = Boolean(user && (c.userId === user.uid || (!c.userId && c.author === user.displayName)));
                                                                const isEditingThis = editingComment?.postId === post.id && editingComment?.index === i;
                                                                return (
                                                                    <div key={i} className="flex gap-2.5">
                                                                        <div
                                                                            className="w-8 h-8 rounded-xl flex items-center justify-center text-white text-xs font-black shrink-0"
                                                                            style={{ backgroundColor: getAvatarColor(c.author) }}
                                                                        >
                                                                            {getInitials(c.author)}
                                                                        </div>
                                                                        <div className={`flex-1 p-3 rounded-2xl rounded-tl-none border ${
                                                                            isAccepted ? 'bg-emerald-50 border-emerald-300' : 'bg-slate-50 border-transparent'
                                                                        }`}>
                                                                            <div className="flex justify-between items-center gap-2 mb-1 flex-wrap">
                                                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                                                    <span className="text-xs font-black text-slate-900">{c.author}</span>
                                                                                    {isVerifiedExpert(c) && (
                                                                                        <span className="inline-flex items-center gap-0.5 text-[9px] font-black bg-blue-50 text-blue-600 border border-blue-200 px-1.5 py-0.5 rounded-full">
                                                                                            <BadgeCheck size={10} className="fill-blue-600 text-white" /> Expert
                                                                                        </span>
                                                                                    )}
                                                                                    {isAccepted && (
                                                                                        <span className="text-[9px] font-black uppercase bg-emerald-600 text-white px-2 py-0.5 rounded-full flex items-center gap-0.5">
                                                                                            <Check size={9} /> Best Answer
                                                                                        </span>
                                                                                    )}
                                                                                    {c.edited && <span className="text-[9px] italic text-slate-400">(edited)</span>}
                                                                                </div>
                                                                                <div className="flex items-center gap-1.5">
                                                                                    <span className="text-[10px] text-slate-400">{formatDate(c.timestamp)}</span>
                                                                                    {isCommentOwner && !isEditingThis && (
                                                                                        <>
                                                                                            <button
                                                                                                type="button"
                                                                                                onClick={() => setEditingComment({ postId: post.id, index: i, text: c.text })}
                                                                                                className="text-slate-400 hover:text-blue-600 p-0.5"
                                                                                                title="Edit reply"
                                                                                            >
                                                                                                <Pencil size={11} />
                                                                                            </button>
                                                                                            <button
                                                                                                type="button"
                                                                                                onClick={() => handleDeleteComment(post.id, i)}
                                                                                                className="text-slate-400 hover:text-red-500 p-0.5"
                                                                                                title="Delete reply"
                                                                                            >
                                                                                                <Trash2 size={11} />
                                                                                            </button>
                                                                                        </>
                                                                                    )}
                                                                                    {isOwner && (
                                                                                        <button
                                                                                            type="button"
                                                                                            onClick={() => handleMarkSolved(post.id, i)}
                                                                                            className={`text-[10px] font-black px-2 py-0.5 rounded-lg transition-all ${
                                                                                                isAccepted
                                                                                                    ? 'bg-emerald-200 text-emerald-800 hover:bg-emerald-300'
                                                                                                    : 'bg-white border border-slate-200 text-slate-500 hover:border-emerald-400 hover:text-emerald-700'
                                                                                            }`}
                                                                                        >
                                                                                            {isAccepted ? 'Unmark' : 'Mark Solved'}
                                                                                        </button>
                                                                                    )}
                                                                                </div>
                                                                            </div>
                                                                            {isEditingThis ? (
                                                                                <div className="flex gap-2 mt-1">
                                                                                    <input
                                                                                        id={`edit-comment-${post.id}-${i}`}
                                                                                        name="edit-comment"
                                                                                        type="text"
                                                                                        value={editingComment.text}
                                                                                        onChange={e => setEditingComment(prev => ({ ...prev, text: e.target.value }))}
                                                                                        onKeyDown={e => e.key === 'Enter' && handleSaveEditedComment()}
                                                                                        className="flex-1 bg-white border border-blue-300 rounded-xl px-3 py-1.5 text-xs font-semibold outline-none"
                                                                                        autoFocus
                                                                                    />
                                                                                    <button
                                                                                        type="button"
                                                                                        onClick={handleSaveEditedComment}
                                                                                        className="px-3 py-1.5 bg-blue-600 text-white rounded-xl text-[10px] font-black"
                                                                                    >
                                                                                        Save
                                                                                    </button>
                                                                                    <button
                                                                                        type="button"
                                                                                        onClick={() => setEditingComment(null)}
                                                                                        className="px-2 py-1.5 bg-slate-200 text-slate-600 rounded-xl text-[10px] font-black"
                                                                                    >
                                                                                        Cancel
                                                                                    </button>
                                                                                </div>
                                                                            ) : (
                                                                                <p className="text-sm text-slate-700 font-medium">{c.text}</p>
                                                                            )}
                                                                        </div>
                                                                    </div>
                                                                );
                                                            })}

                                                            {/* Add Comment + Voice Mic */}
                                                            <div className="flex gap-2.5 pt-1">
                                                                <div className="w-8 h-8 rounded-xl bg-green-600 flex items-center justify-center text-white text-xs font-black shrink-0">
                                                                    {getInitials(user?.displayName || user?.email)}
                                                                </div>
                                                                <div className="flex-1 flex gap-2">
                                                                    <input
                                                                        id={`reply-input-${post.id}`}
                                                                        name="reply-text"
                                                                        type="text"
                                                                        value={commentText}
                                                                        onChange={e => setCommentText(e.target.value)}
                                                                        onKeyDown={e => e.key === 'Enter' && handleCommentSubmit(post.id)}
                                                                        placeholder={t('writeComment') || 'Write a helpful reply...'}
                                                                        className="flex-1 bg-slate-50 border border-slate-200 rounded-2xl px-4 py-2 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-green-400"
                                                                    />
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => toggleVoiceInput('comment')}
                                                                        className={`px-3 rounded-2xl border transition-all ${
                                                                            listeningTarget === 'comment'
                                                                                ? 'bg-red-500 text-white border-red-500 animate-pulse'
                                                                                : 'bg-slate-50 text-slate-500 border-slate-200 hover:text-green-600'
                                                                        }`}
                                                                        title="Voice typing"
                                                                    >
                                                                        {listeningTarget === 'comment' ? <MicOff size={15} /> : <Mic size={15} />}
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleCommentSubmit(post.id)}
                                                                        className="bg-green-600 hover:bg-green-700 text-white px-4 rounded-2xl font-bold flex items-center justify-center transition-all"
                                                                    >
                                                                        <Send size={15} />
                                                                    </button>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </motion.div>
                                                )}
                                            </AnimatePresence>
                                        </div>
                                    </motion.div>
                                );
                            })
                        ) : (
                            <div className="bg-white rounded-3xl p-16 text-center border-2 border-dashed border-slate-200">
                                <Leaf className="w-12 h-12 text-slate-200 mx-auto mb-3" />
                                <p className="text-slate-500 font-black uppercase tracking-widest text-xs">
                                    {activeTab === 'saved' ? 'No saved posts yet' : activeTab === 'mine' ? 'You have not posted yet' : (t('noDiscussions') || 'No matching posts found')}
                                </p>
                                <button
                                    onClick={() => openNewPostModal('help')}
                                    className="mt-5 bg-green-600 text-white px-6 py-3 rounded-2xl font-black text-xs uppercase tracking-wide shadow-lg hover:bg-green-700"
                                >
                                    {t('newDiscussion') || 'Ask the first question!'}
                                </button>
                            </div>
                        )}
                    </div>

                    {/* SIDEBAR */}
                    <div className="space-y-5">
                        {/* Real Computed Community Stats */}
                        <div className="bg-gradient-to-br from-green-600 to-emerald-700 rounded-3xl p-6 text-white shadow-xl shadow-green-200">
                            <h3 className="font-black text-xs uppercase tracking-widest mb-4 opacity-90 text-white">
                                Community Snapshot
                            </h3>
                            <div className="grid grid-cols-2 gap-3">
                                {[
                                    { label: 'Total Posts', value: posts.length },
                                    { label: 'Disease Q&A', value: totalDiseaseReports },
                                    { label: 'Solved', value: totalSolved },
                                    { label: 'Replies', value: totalReplies }
                                ].map(stat => (
                                    <div key={stat.label} className="bg-white/15 rounded-2xl p-3 text-center backdrop-blur-sm">
                                        <p className="text-2xl font-black">{stat.value}</p>
                                        <p className="text-[10px] uppercase tracking-wider opacity-80 font-bold">{stat.label}</p>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Post Type Filter Cards */}
                        <div className="bg-white rounded-3xl p-5 border border-slate-100 shadow-md">
                            <h3 className="font-black text-xs uppercase tracking-widest text-slate-400 mb-3">Browse by Topic</h3>
                            <div className="space-y-1.5">
                                {POST_TYPES.map(pt => {
                                    const Icon = pt.icon;
                                    const count = posts.filter(p => (p.type || 'discussion') === pt.id).length;
                                    return (
                                        <button
                                            key={pt.id}
                                            onClick={() => setActiveTab(pt.id === activeTab ? 'all' : pt.id)}
                                            className={`w-full flex items-center justify-between p-3 rounded-2xl transition-all text-left ${
                                                activeTab === pt.id ? `${pt.color} font-black` : 'hover:bg-slate-50 text-slate-600 font-semibold'
                                            }`}
                                        >
                                            <span className="flex items-center gap-2.5 text-xs">
                                                <Icon size={15} /> {t(pt.label) || pt.fallback}
                                            </span>
                                            <span className="text-[11px] bg-slate-100 px-2 py-0.5 rounded-full font-bold">{count}</span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* CREATE / EDIT POST MODAL */}
            <AnimatePresence>
                {isModalOpen && (
                    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center px-3 pb-3 sm:pb-0">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
                            onClick={() => setIsModalOpen(false)}
                        />
                        <motion.form
                            onSubmit={handleSubmitPost}
                            initial={{ scale: 0.94, opacity: 0, y: 30 }}
                            animate={{ scale: 1, opacity: 1, y: 0 }}
                            exit={{ scale: 0.94, opacity: 0, y: 30 }}
                            className="bg-white rounded-3xl w-full max-w-lg relative z-10 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
                        >
                            {/* Modal Header */}
                            <div className="flex items-center justify-between p-5 border-b border-slate-100 shrink-0">
                                <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 rounded-2xl bg-green-600 flex items-center justify-center text-white font-black">
                                        {getInitials(user?.displayName || user?.email)}
                                    </div>
                                    <div>
                                        <p className="font-black text-slate-900 text-sm">
                                            {editingPostId ? 'Edit Your Post' : (user?.displayName || user?.email?.split('@')[0] || 'Farmer')}
                                        </p>
                                        <p className="text-xs text-slate-400 font-semibold">
                                            {editingPostId ? 'Update your question or tip' : (t('postToCommunity') || 'Post to All India Community')}
                                        </p>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setIsModalOpen(false)}
                                    className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-slate-100 transition-colors"
                                >
                                    <X size={20} className="text-slate-500" />
                                </button>
                            </div>

                            <div className="p-5 space-y-4 overflow-y-auto">
                                {/* Post Type Selector */}
                                {!editingPostId && (
                                    <div>
                                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">Post Type</p>
                                        <div className="grid grid-cols-5 gap-1.5">
                                            {POST_TYPES.map(pt => {
                                                const Icon = pt.icon;
                                                return (
                                                    <button
                                                        key={pt.id}
                                                        type="button"
                                                        onClick={() => setPostType(pt.id)}
                                                        className={`flex flex-col items-center gap-1 p-2 rounded-2xl border-2 transition-all ${
                                                            postType === pt.id ? `${pt.color} ${pt.border} font-black` : 'border-slate-100 hover:border-slate-200 text-slate-400 font-semibold'
                                                        }`}
                                                    >
                                                        <Icon size={16} />
                                                        <span className="text-[9px] uppercase leading-tight text-center truncate w-full">{t(pt.label) || pt.fallback}</span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}

                                {/* Content + Voice Typing */}
                                <div className="relative">
                                    <textarea
                                        id="community-post-content"
                                        name="post-content"
                                        className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-4 pr-12 min-h-[120px] font-semibold text-slate-700 focus:ring-2 focus:ring-green-400 outline-none resize-none text-sm placeholder:text-slate-300"
                                        placeholder={t('shareExperience') || 'Describe symptoms, ask a question, or share a tip...'}
                                        value={newPostContent}
                                        onChange={e => setNewPostContent(e.target.value)}
                                        maxLength={1500}
                                        autoFocus
                                    />
                                    <button
                                        type="button"
                                        onClick={() => toggleVoiceInput('post')}
                                        className={`absolute right-3 bottom-3 p-2.5 rounded-xl border transition-all ${
                                            listeningTarget === 'post'
                                                ? 'bg-red-500 text-white border-red-500 animate-pulse'
                                                : 'bg-white text-slate-500 border-slate-200 hover:text-green-600'
                                        }`}
                                        title={`Voice typing (${SPEECH_LOCALE[lang] || 'en-IN'})`}
                                    >
                                        {listeningTarget === 'post' ? <MicOff size={16} /> : <Mic size={16} />}
                                    </button>
                                </div>

                                {!editingPostId && (
                                    <>
                                        {/* Photo Attachment */}
                                        <div>
                                            <input
                                                ref={fileInputRef}
                                                type="file"
                                                accept="image/*"
                                                className="hidden"
                                                onChange={handlePhotoSelected}
                                            />
                                            {photoPreview ? (
                                                <div className="relative rounded-2xl overflow-hidden border border-slate-200 max-h-48">
                                                    <img src={photoPreview} alt="Upload preview" className="w-full h-44 object-cover" />
                                                    <button
                                                        type="button"
                                                        onClick={() => { setPhotoFile(null); setPhotoPreview(null); }}
                                                        className="absolute top-2 right-2 bg-slate-900/80 text-white p-1.5 rounded-full hover:bg-red-600"
                                                    >
                                                        <X size={14} />
                                                    </button>
                                                </div>
                                            ) : (
                                                <button
                                                    type="button"
                                                    onClick={() => fileInputRef.current?.click()}
                                                    className="w-full flex items-center justify-center gap-2 py-3 rounded-2xl border-2 border-dashed border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/40 text-slate-500 hover:text-emerald-700 text-xs font-bold transition-all"
                                                >
                                                    <ImageIcon size={16} /> Attach Leaf / Crop Photo (optional)
                                                </button>
                                            )}
                                        </div>

                                        {/* Location */}
                                        <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-2xl px-3.5 py-2.5">
                                            <MapPin size={15} className="text-slate-400 shrink-0" />
                                            <input
                                                id="community-post-location"
                                                name="post-location"
                                                type="text"
                                                value={postLocation}
                                                onChange={e => setPostLocation(e.target.value)}
                                                placeholder="Village / District / State (optional)"
                                                className="bg-transparent outline-none w-full text-xs font-semibold text-slate-700 placeholder:text-slate-300"
                                            />
                                        </div>

                                        {/* Crop Tags */}
                                        <div>
                                            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">Tag Crops (optional)</p>
                                            <div className="flex flex-wrap gap-1.5">
                                                {CROP_TAGS.map(crop => (
                                                    <button
                                                        key={crop}
                                                        type="button"
                                                        onClick={() => setSelectedCrops(prev => prev.includes(crop) ? prev.filter(c => c !== crop) : [...prev, crop])}
                                                        className={`px-3 py-1 rounded-full text-xs font-bold transition-all border ${
                                                            selectedCrops.includes(crop)
                                                                ? 'bg-green-600 text-white border-green-600'
                                                                : 'border-slate-200 text-slate-500 hover:border-green-400 hover:text-green-600'
                                                        }`}
                                                    >
                                                        {t(crop) || crop}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    </>
                                )}
                            </div>

                            {/* Submit Row */}
                            <div className="flex gap-3 p-5 border-t border-slate-100 shrink-0">
                                <button
                                    type="button"
                                    onClick={() => setIsModalOpen(false)}
                                    className="flex-1 py-3.5 font-bold text-slate-500 hover:bg-slate-50 rounded-2xl transition-colors text-sm border border-slate-200"
                                >
                                    {t('cancel') || 'Cancel'}
                                </button>
                                <button
                                    type="submit"
                                    disabled={!newPostContent.trim() || isPosting}
                                    className="flex-1 bg-green-600 text-white py-3.5 rounded-2xl font-black text-sm uppercase tracking-wide shadow-lg shadow-green-200 hover:bg-green-700 transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    {isPosting ? <Loader2 className="animate-spin" size={18} /> : <Send size={16} />}
                                    {isPosting ? 'Saving...' : editingPostId ? 'Save Changes' : 'Post'}
                                </button>
                            </div>
                        </motion.form>
                    </div>
                )}
            </AnimatePresence>

            {/* LIGHTBOX IMAGE MODAL */}
            <AnimatePresence>
                {lightboxImage && (
                    <div
                        onClick={() => setLightboxImage(null)}
                        className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4"
                    >
                        <button
                            onClick={() => setLightboxImage(null)}
                            className="absolute top-6 right-6 text-white/70 hover:text-white"
                        >
                            <X size={28} />
                        </button>
                        <img
                            src={lightboxImage}
                            alt="Full crop photo"
                            onClick={e => e.stopPropagation()}
                            className="max-w-full max-h-[85vh] rounded-2xl shadow-2xl object-contain"
                        />
                    </div>
                )}
            </AnimatePresence>
        </div>
    );
};

export default Community;
