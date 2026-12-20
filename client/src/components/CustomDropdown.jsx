import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, Check } from 'lucide-react';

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
    const wrapRef = useRef(null);

    const normalized = options.map(opt =>
        typeof opt === 'string'
            ? { value: opt, label: opt }
            : { value: opt.id ?? opt.value, label: opt.label, dot: opt.dot }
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

export default CustomDropdown;
