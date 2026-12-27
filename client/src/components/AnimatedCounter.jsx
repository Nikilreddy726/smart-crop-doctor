import React, { useEffect, useState } from 'react';
import { animate } from 'framer-motion';

const AnimatedCounter = ({ value, prefix = '', suffix = '', decimals = 0, duration = 0.9, formatIndian = false }) => {
    const numeric = Number(value);
    const isValid = Number.isFinite(numeric);
    const [display, setDisplay] = useState(isValid ? 0 : value);

    useEffect(() => {
        if (!isValid) return;
        const controls = animate(0, numeric, {
            duration,
            ease: [0.22, 1, 0.36, 1],
            onUpdate: (latest) => setDisplay(latest),
        });
        return () => controls.stop();
    }, [numeric, duration, isValid]);

    if (!isValid) return <>{prefix}{value}{suffix}</>;

    const rounded = decimals > 0 ? Number(display.toFixed(decimals)) : Math.round(display);
    const formatted = formatIndian
        ? rounded.toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
        : decimals > 0 ? rounded.toFixed(decimals) : String(rounded);

    return <>{prefix}{formatted}{suffix}</>;
};

export default AnimatedCounter;

