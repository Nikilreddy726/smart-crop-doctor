import React, { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Leaf, Menu, X, Globe, ShieldCheck } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useLanguage } from '../services/LanguageContext';
import { useAuth } from '../services/AuthContext';

const Navbar = () => {
    const navigate = useNavigate();
    const [isOpen, setIsOpen] = useState(false);
    const [isScrolled, setIsScrolled] = useState(false);
    const [showLanguage, setShowLanguage] = useState(false);
    const langMenuRef = useRef(null);
    const location = useLocation();
    const { setLang, t, lang } = useLanguage();
    const { user, logout } = useAuth();

    const smoothScrollToTop = (duration = 900) => {
        const startY = window.scrollY || document.documentElement.scrollTop || 0;
        if (startY <= 0) return;
        const startTime = performance.now();
        const easeInOutCubic = (t) =>
            t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

        const step = (now) => {
            const elapsed = now - startTime;
            const progress = Math.min(elapsed / duration, 1);
            const nextY = startY * (1 - easeInOutCubic(progress));
            window.scrollTo(0, nextY);
            if (progress < 1) {
                requestAnimationFrame(step);
            }
        };
        requestAnimationFrame(step);
    };

    const handleLogout = async () => {
        try {
            navigate('/');
            setTimeout(async () => {
                await logout();
                setIsOpen(false);
            }, 100);
        } catch (error) {
            console.error("Logout failed", error);
        }
    };

    useEffect(() => {
        const handleScroll = () => setIsScrolled(window.scrollY > 20);
        window.addEventListener('scroll', handleScroll);
        return () => window.removeEventListener('scroll', handleScroll);
    }, []);

    useEffect(() => {
        if (!showLanguage) return;
        const handleOutside = (e) => {
            if (langMenuRef.current && !langMenuRef.current.contains(e.target)) {
                setShowLanguage(false);
            }
        };
        const handleKey = (e) => {
            if (e.key === 'Escape') setShowLanguage(false);
        };
        document.addEventListener('mousedown', handleOutside);
        document.addEventListener('touchstart', handleOutside);
        document.addEventListener('keydown', handleKey);
        return () => {
            document.removeEventListener('mousedown', handleOutside);
            document.removeEventListener('touchstart', handleOutside);
            document.removeEventListener('keydown', handleKey);
        };
    }, [showLanguage]);

    // Navbar is natively translated via LanguageContext t(), so no Google Translate re-dispatch is needed here

    // Logical farmer workflow order: Core → Daily Checks → Money → Inputs → Support → Records
    const navLinks = [
        { name: t('detect'), path: '/detect', icon: '📸' },
        { name: t('dashboard'), path: '/dashboard', icon: '📊' },
        { name: t('weather'), path: '/weather', icon: '🌤️' },
        { name: t('mandi'), path: '/mandi', icon: '💰' },
        { name: t('financialTracker'), path: '/profit', icon: '📈' },
        { name: t('fertilizerCalc'), path: '/fertilizer', icon: '⚖️' },
        { name: t('agriShops'), path: '/shops', icon: '🏢' },
        { name: t('schemes'), path: '/schemes', icon: '🏛️' },
        { name: t('community'), path: '/community', icon: '👩‍🌾' },
        { name: t('history'), path: '/history', icon: '📜' },
    ];

    const languages = [
        { code: 'en', name: 'English' },
        { code: 'hi', name: 'हिंदी' },
        { code: 'te', name: 'తెలుగు' },
        { code: 'kn', name: 'ಕನ್ನಡ' },
        { code: 'ta', name: 'தமிழ்' },
        { code: 'ml', name: 'മലയാളം' }
    ];

    const isLoginPage = location.pathname === '/login';
    const isHomePage = location.pathname === '/';
    const showNavLinks = Boolean(user) && !isLoginPage && !isHomePage;
    const isAdmin = Boolean(user?.email && user.email.toLowerCase() === 'admin317@gmail.com');

    return (
        <nav translate="no" className={`notranslate fixed top-0 left-0 right-0 z-[1100] transition-all duration-300 ${isScrolled || isOpen ? 'bg-white/95 backdrop-blur-md shadow-lg py-2' : 'bg-transparent py-4'
            }`}>
            <div className="max-w-[1440px] mx-auto px-3 sm:px-5">
                <div className="flex justify-between items-center gap-2 min-h-16">
                    {/* Logo with Animation — goes to Detect page when logged in, Home when logged out */}
                    <Link
                        to={user ? '/detect' : '/'}
                        onClick={(e) => {
                            const target = user ? '/detect' : '/';
                            if (location.pathname === target) {
                                e.preventDefault();
                                smoothScrollToTop(1000);
                            } else {
                                window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
                            }
                        }}
                        className="flex items-center gap-2.5 group shrink-0"
                    >
                        <motion.div
                            className="w-10 h-10 bg-green-500 rounded-xl flex items-center justify-center shadow-lg shadow-green-200 shrink-0"
                            initial={{ scale: 0.8, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            whileHover={{ rotate: 360, scale: 1.1 }}
                            transition={{ type: "spring", stiffness: 260, damping: 20 }}
                        >
                            <Leaf className="text-white w-6 h-6" />
                        </motion.div>
                        <motion.span
                            className="text-base sm:text-lg font-black leading-[1.05] tracking-tight bg-gradient-to-r from-green-600 to-green-500 bg-clip-text text-transparent whitespace-nowrap"
                            initial={{ x: -20, opacity: 0 }}
                            animate={{ x: 0, opacity: 1 }}
                        >
                            SMART CROP
                            <br />
                            DOCTOR
                        </motion.span>
                    </Link>

                    {/* Desktop Nav Links */}
                    <div className={`${!showNavLinks ? 'flex' : 'hidden lg:flex'} items-center min-w-0 ${showNavLinks ? 'flex-1 justify-between gap-2 xl:gap-4' : 'space-x-1'}`}>
                        {showNavLinks && (
                            <div className="flex-1 flex items-center justify-evenly min-w-0 px-1 xl:px-3 gap-0.5 xl:gap-1">
                                {navLinks.map((link, idx) => {
                                    const active = location.pathname === link.path;
                                    return (
                                        <Link
                                            key={link.path}
                                            to={link.path}
                                            onClick={() => window.scrollTo({ top: 0, left: 0, behavior: active ? 'smooth' : 'instant' })}
                                            className="shrink"
                                        >
                                            <motion.div
                                                initial={{ opacity: 0, y: -8 }}
                                                animate={{ opacity: 1, y: 0 }}
                                                transition={{ duration: 0.28, delay: idx * 0.03, ease: [0.22, 1, 0.36, 1] }}
                                                className={`relative flex flex-col items-center px-2 xl:px-3 py-2 rounded-xl transition-colors duration-200 group ${active
                                                    ? 'text-green-600'
                                                    : 'text-slate-600 hover:text-green-600'
                                                    }`}
                                                whileHover={{ y: -4, scale: 1.04 }}
                                                whileTap={{ scale: 0.93 }}
                                            >
                                                {active && (
                                                    <motion.div
                                                        layoutId="nav-active-pill"
                                                        transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                                                        className="absolute inset-0 bg-green-50 border border-green-100 rounded-xl -z-10 shadow-sm"
                                                    />
                                                )}
                                                <motion.span
                                                    translate="no"
                                                    whileHover={{ rotate: [0, -12, 12, 0], scale: 1.25 }}
                                                    transition={{ duration: 0.35 }}
                                                    className="notranslate text-lg xl:text-xl leading-none mb-1 shrink-0 select-none"
                                                >
                                                    {link.icon}
                                                </motion.span>
                                                <span className="text-[8.5px] xl:text-[9px] font-black uppercase tracking-wide text-center leading-tight max-w-[88px]">
                                                    {link.name}
                                                </span>
                                                {active && (
                                                    <motion.div
                                                        layoutId="nav-underline"
                                                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                                                        className="absolute bottom-0 left-2 right-2 h-0.5 bg-green-500 rounded-full"
                                                    />
                                                )}
                                            </motion.div>
                                        </Link>
                                    );
                                })}
                            </div>
                        )}

                        <div className="flex items-center shrink-0">
                        {/* Language Selector */}
                        <div ref={langMenuRef} className={`relative notranslate shrink-0 ${showNavLinks ? 'ml-2 pl-2 border-l border-slate-200' : ''}`} translate="no">
                            <motion.button
                                whileHover={{ scale: 1.06 }}
                                whileTap={{ scale: 0.92 }}
                                onClick={() => setShowLanguage(!showLanguage)}
                                className="flex items-center gap-1.5 p-2 rounded-xl hover:bg-slate-100 transition-colors text-slate-500 hover:text-green-600 focus:outline-none cursor-pointer"
                            >
                                <motion.span
                                    animate={{ rotate: showLanguage ? 180 : 0 }}
                                    transition={{ type: 'spring', stiffness: 260, damping: 20 }}
                                    className="inline-flex"
                                >
                                    <Globe size={18} />
                                </motion.span>
                                <span className="text-[10px] font-black uppercase bg-transparent">{lang}</span>
                            </motion.button>

                            <AnimatePresence>
                                {showLanguage && (
                                    <motion.div
                                        initial={{ opacity: 0, y: 10, scale: 0.95 }}
                                        animate={{ opacity: 1, y: 0, scale: 1 }}
                                        exit={{ opacity: 0, y: 10, scale: 0.95 }}
                                        className="absolute top-full right-0 mt-2 z-50 bg-white rounded-2xl shadow-2xl border border-slate-100 p-2 grid grid-cols-2 gap-1 w-[220px] notranslate"
                                        translate="no"
                                    >
                                        {languages.map(l => (
                                            <button
                                                key={l.code}
                                                onClick={() => { setLang(l.code); setShowLanguage(false); }}
                                                className={`px-3 py-2 rounded-xl text-left text-[11px] font-bold transition-all ${lang === l.code
                                                    ? 'bg-green-50 text-green-600'
                                                    : 'hover:bg-slate-50 text-slate-500'
                                                    }`}
                                            >
                                                {l.name}
                                            </button>
                                        ))}
                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </div>

                        {!isLoginPage && (user ? (
                            <div className="flex items-center gap-2.5 ml-2 pl-2.5 border-l border-slate-200 shrink-0">
                                {isAdmin && (
                                    <Link
                                        to="/admin"
                                        onClick={() => window.scrollTo({ top: 0, left: 0, behavior: location.pathname === '/admin' ? 'smooth' : 'instant' })}
                                        title="Admin Control Panel"
                                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[9px] font-black uppercase tracking-wider transition-all shrink-0 border ${
                                            location.pathname === '/admin'
                                                ? 'bg-indigo-600 text-white border-indigo-600 shadow-md'
                                                : 'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-600 hover:text-white'
                                        }`}
                                    >
                                        <ShieldCheck size={12} /> Admin
                                    </Link>
                                )}
                                <Link
                                    to="/profile"
                                    title="Open Farmer Profile & Farm Report PDF"
                                    className="flex flex-col items-center max-w-[100px] xl:max-w-[125px] px-2 py-1 rounded-xl hover:bg-slate-100 transition-colors"
                                >
                                    <span className={`text-[9px] font-black uppercase whitespace-nowrap ${isAdmin ? 'text-indigo-600' : 'text-slate-400'}`}>
                                        {isAdmin ? 'Admin' : t('farmer')}
                                    </span>
                                    <span className="text-[11px] font-bold text-slate-900 truncate w-full text-center">{isAdmin ? (user.displayName || 'Nikil Reddy') : (user.displayName || user.email?.split('@')[0] || user.phoneNumber || t('farmer'))}</span>
                                </Link>
                                <motion.button
                                    whileHover={{ scale: 1.05, y: -1 }}
                                    whileTap={{ scale: 0.93 }}
                                    onClick={handleLogout}
                                    className="bg-slate-900 text-white px-3.5 xl:px-4 py-2 rounded-xl hover:bg-red-600 transition-colors font-bold text-[10px] uppercase tracking-wider shadow-lg shadow-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                    {t('logout')}
                                </motion.button>
                            </div>
                        ) : (
                            <Link
                                to="/login"
                                className="ml-2 bg-slate-900 text-white px-4 py-2.5 rounded-xl hover:bg-green-600 transition-all font-bold text-[10px] uppercase tracking-widest shadow-lg shadow-slate-200 whitespace-nowrap shrink-0"
                            >
                                {t('login')}
                            </Link>
                        ))}
                        </div>
                    </div>

                    {/* Mobile Toggle */}
                    {showNavLinks && (
                        <button
                            className="lg:hidden p-2 text-slate-900 hover:bg-slate-100 rounded-xl"
                            onClick={() => setIsOpen(!isOpen)}
                        >
                            {isOpen ? <X size={24} /> : <Menu size={24} />}
                        </button>
                    )}
                </div>
            </div>

            {/* Mobile Menu */}
            <AnimatePresence>
                {showNavLinks && isOpen && (
                    <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="lg:hidden bg-white shadow-2xl border-t border-slate-100 overflow-y-auto max-h-[calc(100vh-80px)]"
                    >
                        <div className="p-4 flex flex-col gap-1">
                            {navLinks.map((link) => (
                                <Link
                                    key={link.path}
                                    to={link.path}
                                    onClick={() => {
                                        setIsOpen(false);
                                        window.scrollTo({ top: 0, left: 0, behavior: location.pathname === link.path ? 'smooth' : 'instant' });
                                    }}
                                    className={`flex items-center gap-4 p-4 rounded-2xl font-bold transition-all ${location.pathname === link.path
                                        ? 'bg-green-50 text-green-600'
                                        : 'hover:bg-slate-50 text-slate-500'
                                        }`}
                                >
                                    <span translate="no" className="notranslate text-2xl leading-none shrink-0 select-none">{link.icon}</span>
                                    <span className="text-xs font-black uppercase tracking-widest">{link.name}</span>
                                </Link>
                            ))}
                            <div className="grid grid-cols-2 gap-2 mt-4 pt-6 border-t border-slate-100 notranslate" translate="no">
                                {languages.map(l => (
                                    <button
                                        key={l.code}
                                        onClick={() => { setLang(l.code); setIsOpen(false); }}
                                        className={`py-3 px-4 rounded-xl text-xs font-black transition-all ${lang === l.code ? 'bg-green-600 text-white shadow-lg shadow-green-200' : 'bg-slate-50 text-slate-500 hover:bg-slate-100'
                                            }`}
                                    >
                                        {l.name}
                                    </button>
                                ))}
                            </div>
                            {user && (
                                <Link
                                    to="/profile"
                                    onClick={() => setIsOpen(false)}
                                    className={`flex items-center gap-4 p-4 rounded-2xl font-bold transition-all ${location.pathname === '/profile'
                                        ? 'bg-green-50 text-green-600'
                                        : 'hover:bg-slate-50 text-slate-500'
                                        }`}
                                >
                                    <span translate="no" className="notranslate text-2xl leading-none shrink-0 select-none">👤</span>
                                    <span className="text-xs font-black uppercase tracking-widest">Profile & Report</span>
                                </Link>
                            )}
                            {user ? (
                                <button
                                    onClick={handleLogout}
                                    className="mt-4 bg-red-500 text-white p-4 rounded-2xl font-black text-xs uppercase tracking-widest text-center"
                                >
                                    {t('logout')}
                                </button>
                            ) : (
                                <Link
                                    to="/login"
                                    onClick={() => setIsOpen(false)}
                                    className="mt-4 bg-slate-900 text-white p-4 rounded-2xl font-black text-xs uppercase tracking-widest text-center"
                                >
                                    {t('login')}
                                </Link>
                            )}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </nav>
    );
};

export default Navbar;
