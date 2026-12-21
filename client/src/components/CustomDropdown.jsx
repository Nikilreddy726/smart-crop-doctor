import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, Check, Search, X } from 'lucide-react';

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
    searchable = false,
    searchPlaceholder = 'Search...',
}) => {
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const wrapRef = useRef(null);
    const searchInputRef = useRef(null);

    const normalized = options.map(opt =>
        typeof opt === 'string'
            ? { value: opt, label: opt }
            : { value: opt.id ?? opt.value, label: opt.label, dot: opt.dot }
    );
    const selected = normalized.find(o => o.value === value) || normalized[0];

    const q = query.trim().toLowerCase();
    const visibleOptions = searchable && q
        ? normalized.filter(opt =>
            String(opt.label || '').toLowerCase().includes(q) ||
            String(opt.value || '').toLowerCase().includes(q)
        )
        : normalized;

    useEffect(() => {
        if (!open) return;
        const focusTimer = searchable
            ? setTimeout(() => searchInputRef.current?.focus(), 20)
            : null;
        const onClickOutside = (e) => {
            if (wrapRef.current && !wrapRef.current.contains(e.target)) {
                setOpen(false);
                setQuery('');
            }
        };
        const onKey = (e) => {
            if (e.key === 'Escape') {
                setOpen(false);
                setQuery('');
            }
        };
        document.addEventListener('mousedown', onClickOutside);
        document.addEventListener('keydown', onKey);
        return () => {
            if (focusTimer) clearTimeout(focusTimer);
            document.removeEventListener('mousedown', onClickOutside);
            document.removeEventListener('keydown', onKey);
        };
    }, [open, searchable]);

    const handleToggle = () => {
        setOpen(prev => {
            if (prev) setQuery('');
            return !prev;
        });
    };

    const handleSelect = (val) => {
        onChange(val);
        setOpen(false);
        setQuery('');
    };

    return (
        <div ref={wrapRef} className="relative">
            <button
                id={id}
                type="button"
                aria-haspopup="listbox"
                aria-expanded={open}
                onClick={handleToggle}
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
                    <motion.div
                        initial={{ opacity: 0, y: 6, scale: 0.97 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 4, scale: 0.97 }}
                        transition={{ duration: 0.14 }}
                        className={`absolute z-40 mt-2 min-w-full bg-white rounded-2xl border border-slate-200 shadow-2xl shadow-slate-900/15 overflow-hidden ${
                            align === 'right' ? 'right-0' : 'left-0'
                        } ${menuClassName}`}
                    >
                        {searchable && (
                            <div className="p-2 border-b border-slate-100 bg-slate-50/70">
                                <div className="relative flex items-center">
                                    <Search size={13} className="absolute left-2.5 text-slate-400 pointer-events-none" />
                                    <input
                                        ref={searchInputRef}
                                        id={id ? `${id}-search` : undefined}
                                        name={id ? `${id}-search` : undefined}
                                        type="text"
                                        value={query}
                                        onChange={(e) => setQuery(e.target.value)}
                                        placeholder={searchPlaceholder}
                                        onClick={(e) => e.stopPropagation()}
                                        className="w-full bg-white border border-slate-200 rounded-xl pl-8 pr-7 py-1.5 text-xs font-bold text-slate-700 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/10"
                                    />
                                    {query && (
                                        <button
                                            type="button"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setQuery('');
                                                searchInputRef.current?.focus();
                                            }}
                                            aria-label="Clear search"
                                            className="absolute right-2 text-slate-400 hover:text-slate-600 cursor-pointer"
                                        >
                                            <X size={13} />
                                        </button>
                                    )}
                                </div>
                            </div>
                        )}

                        <ul role="listbox" className="p-1.5 max-h-60 overflow-y-auto scrollbar-hide">
                            {visibleOptions.length > 0 ? (
                                visibleOptions.map(opt => {
                                    const active = opt.value === value;
                                    return (
                                        <li key={opt.value}>
                                            <button
                                                type="button"
                                                role="option"
                                                aria-selected={active}
                                                onClick={() => handleSelect(opt.value)}
                                                className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-left text-xs font-bold transition-all cursor-pointer ${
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
                                })
                            ) : (
                                <li className="px-3 py-4 text-center text-xs font-bold text-slate-400">
                                    No matches found
                                </li>
                            )}
                        </ul>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
};

export default CustomDropdown;
