import React, { createContext, useState, useEffect, useContext } from 'react';
import { auth } from './firebase';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { getUserPrefs, saveUserPrefs } from './api';

const SYNC_PREFIXES = [
    'mandi_watchlist_',
    'mandi_targets_',
    'agri_saved_shops_',
    'weather_saved_locs_',
    'fert_plans_',
    'history_notes_',
    'schemes_saved_',
    'schemes_status_',
];

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        console.log("AuthContext: Setting up onAuthStateChanged");
        const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
            console.log("AuthContext: Auth state changed", currentUser?.email || "No user");
            setUser(currentUser);
            setLoading(false);
        });

        // Fallback to stop loading if firebase takes too long
        const timer = setTimeout(() => {
            console.log("AuthContext: Loading timeout reached");
            setLoading(false);
        }, 5000);

        return () => {
            unsubscribe();
            clearTimeout(timer);
        };
    }, []);

    const logout = React.useCallback(() => {
        try {
            sessionStorage.removeItem('scd_last_detect_scan');
            localStorage.removeItem('local_crop_scans');
        } catch { /* ignore */ }
        return signOut(auth);
    }, []);

    // Automatic cross-device sync of user preferences via Firestore (user_prefs/{uid})
    useEffect(() => {
        if (!user?.uid) return;
        const uid = user.uid;
        let cancelled = false;

        // 1. Pull cloud prefs into localStorage on login
        getUserPrefs(uid)
            .then((remote) => {
                if (cancelled || !remote || typeof remote !== 'object') return;
                SYNC_PREFIXES.forEach((prefix) => {
                    const field = prefix.slice(0, -1); // e.g. mandi_watchlist
                    if (remote[field] !== undefined) {
                        const localKey = `${prefix}${uid}`;
                        try {
                            localStorage.setItem(localKey, JSON.stringify(remote[field]));
                        } catch {
                            // ignore quota errors
                        }
                    }
                });
            })
            .catch(() => {});

        // 2. Push local prefs snapshot periodically while user is active (every 60s + before tab closes)
        const pushSnapshot = () => {
            const payload = {};
            SYNC_PREFIXES.forEach((prefix) => {
                const raw = localStorage.getItem(`${prefix}${uid}`);
                if (raw !== null) {
                    try { payload[prefix.slice(0, -1)] = JSON.parse(raw); } catch { /* ignore */ }
                }
            });
            if (Object.keys(payload).length > 0) {
                saveUserPrefs(uid, payload).catch(() => {});
            }
        };

        const syncInterval = setInterval(pushSnapshot, 60000);
        window.addEventListener('beforeunload', pushSnapshot);

        return () => {
            cancelled = true;
            clearInterval(syncInterval);
            window.removeEventListener('beforeunload', pushSnapshot);
        };
    }, [user]);

    // Auto-logout on inactivity (15 minutes)
    useEffect(() => {
        if (!user) return;

        const TIMEOUT_MS = 15 * 60 * 1000; // 15 minutes
        let activityTimer;

        const resetTimer = () => {
            if (activityTimer) clearTimeout(activityTimer);
            activityTimer = setTimeout(() => {
                console.log("User inactive for 15 mins. Auto-logging out...");
                logout();
            }, TIMEOUT_MS);
        };

        // Events to detect user activity
        const events = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'];

        // Throttle the reset to avoid performance issues on mousemove
        let isThrottled = false;
        const handleActivity = () => {
            if (!isThrottled) {
                resetTimer();
                isThrottled = true;
                setTimeout(() => { isThrottled = false; }, 1000);
            }
        };

        // Start the timer initially
        resetTimer();

        // Add event listeners
        events.forEach(event => window.addEventListener(event, handleActivity));

        return () => {
            if (activityTimer) clearTimeout(activityTimer);
            events.forEach(event => window.removeEventListener(event, handleActivity));
        };
    }, [user, logout]);

    return (
        <AuthContext.Provider value={{ user, loading, logout }}>
            {children}
        </AuthContext.Provider>
    );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext);
