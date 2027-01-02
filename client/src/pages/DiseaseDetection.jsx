import React, { useState, useEffect, useRef } from 'react';
import {
    CheckCircle, AlertTriangle, Sparkles, X, ShieldCheck, Camera, Leaf,
    Activity, AlertCircle, Droplets, ArrowRight, ScanLine, Microscope,
    FlaskConical, Zap, FileCheck, ChevronRight, RotateCcw, Save,
    MessageSquare, Layers, CheckSquare, Square, ShieldAlert, ThumbsUp, ThumbsDown,
    Plus, Upload, Share2, Printer
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { verifyPlantImage } from '../services/imageVerification';
import { savePrediction, detectDisease, normalizeConfidencePct, submitDetectionFeedback } from '../services/api';
import { motion, AnimatePresence } from 'framer-motion';
import { useLanguage } from '../services/LanguageContext';
import { useAuth } from '../services/AuthContext';

const CROP_OPTIONS = [
    'Auto-Detect', 'Tomato', 'Potato', 'Rice', 'Wheat', 'Maize',
    'Cotton', 'Chilli', 'Onion', 'Grapes', 'Banana', 'Groundnut',
    'Beans', 'Sugarcane', 'Mango'
];

const PLANT_PARTS = ['Leaf', 'Stem', 'Fruit', 'Root'];
const QUICK_SYMPTOMS = [
    'Yellow Halo',
    'White Powder',
    'Leaf Curl',
    'Insects Seen',
    'Wet/Dark Spots',
    'Wilting'
];

const STEPS = [
    { icon: Camera, label: 'Image Capture', desc: 'Photo loaded & validated' },
    { icon: ScanLine, label: 'Pixel Analysis', desc: 'Texture & pattern scan' },
    { icon: Microscope, label: 'Disease Match', desc: 'Comparing disease database' },
    { icon: FlaskConical, label: 'Risk Assessment', desc: 'Severity classification' },
    { icon: FileCheck, label: 'Report Ready', desc: 'Treatment plan generated' },
];

// Overlay cell codes: 0=bg, 1=healthy, 2=chlorosis/yellow, 3=necrosis/dark, 4=rust/orange, 5=powdery/white
const OVERLAY_COLORS = {
    1: 'rgba(16, 185, 129, 0.22)',
    2: 'rgba(250, 204, 21, 0.52)',
    3: 'rgba(239, 68, 68, 0.62)',
    4: 'rgba(249, 115, 22, 0.60)',
    5: 'rgba(56, 189, 248, 0.55)',
};

const HeatmapOverlay = ({ grid, visible }) => {
    const canvasRef = useRef(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas || !Array.isArray(grid) || grid.length === 0) return;
        const rows = grid.length;
        const cols = grid[0]?.length || 32;
        canvas.width = cols * 10;
        canvas.height = rows * 10;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                const code = grid[r][c];
                const color = OVERLAY_COLORS[code];
                if (color) {
                    ctx.fillStyle = color;
                    ctx.fillRect(c * 10, r * 10, 10, 10);
                    if (code >= 3) {
                        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
                        ctx.lineWidth = 0.7;
                        ctx.strokeRect(c * 10 + 0.5, r * 10 + 0.5, 9, 9);
                    }
                }
            }
        }
    }, [grid]);

    if (!visible || !Array.isArray(grid) || grid.length === 0) return null;

    return (
        <motion.canvas
            ref={canvasRef}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35 }}
            className="absolute inset-0 w-full h-full pointer-events-none"
        />
    );
};

const LAST_SCAN_KEY = 'scd_last_detect_scan';

const readSavedScan = (uid = null) => {
    try {
        const raw = sessionStorage.getItem(LAST_SCAN_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || !parsed.result || parsed.result.__error) return null;
        if (parsed.ownerUid && uid && parsed.ownerUid !== uid) return null;
        if (!parsed.ownerUid && uid) return null;
        return parsed;
    } catch {
        return null;
    }
};

const toPersistableDataUrl = (url) =>
    new Promise((resolve) => {
        if (!url) return resolve(null);
        if (url.startsWith('data:')) return resolve(url);
        const img = new window.Image();
        img.onload = () => {
            try {
                const maxDim = 640;
                let { width, height } = img;
                if (width > maxDim || height > maxDim) {
                    const ratio = Math.min(maxDim / width, maxDim / height);
                    width = Math.round(width * ratio);
                    height = Math.round(height * ratio);
                }
                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;
                canvas.getContext('2d')?.drawImage(img, 0, 0, width, height);
                resolve(canvas.toDataURL('image/jpeg', 0.72));
            } catch {
                resolve(null);
            }
        };
        img.onerror = () => resolve(null);
        img.src = url;
    });

const Detection = () => {
    const { t, lang } = useLanguage();
    const { user } = useAuth();
    const navigate = useNavigate();

    const initialScan = readSavedScan(user?.uid);
    const [selectedCrop, setSelectedCrop] = useState(initialScan?.selectedCrop || 'Auto-Detect');
    const [selectedFile, setSelectedFile] = useState(null);
    const [preview, setPreview] = useState(initialScan?.previewDataUrl || null);
    const [closeupFile, setCloseupFile] = useState(null);
    const [closeupPreview, setCloseupPreview] = useState(null);
    const [plantPart, setPlantPart] = useState(initialScan?.plantPart || 'Leaf');
    const [preSymptoms, setPreSymptoms] = useState(initialScan?.preSymptoms || []);
    const [feedbackState, setFeedbackState] = useState(initialScan?.feedbackState || null); // null | 'yes' | 'no'
    const [treatTab, setTreatTab] = useState(initialScan?.treatTab || 'organic'); // 'organic' | 'chemical' | 'prevention'
    const [loading, setLoading] = useState(false);
    const [result, setResult] = useState(initialScan?.result || null);
    const [isDragging, setIsDragging] = useState(false);
    const [saved, setSaved] = useState(Boolean(initialScan?.saved));
    const [isValidPlant, setIsValidPlant] = useState(true);
    const [verificationMessage, setVerificationMessage] = useState(null);
    const [photoQuality, setPhotoQuality] = useState(initialScan?.photoQuality || null);
    const [isVerifying, setIsVerifying] = useState(false);
    const [processingStage, setProcessingStage] = useState(0);
    const [processingMessage, setProcessingMessage] = useState('');
    const [showHeatmap, setShowHeatmap] = useState(false);
    const [checkedSymptoms, setCheckedSymptoms] = useState(initialScan?.checkedSymptoms || {});

    useEffect(() => {
        return () => {
            if (preview && preview.startsWith('blob:')) URL.revokeObjectURL(preview);
        };
    }, [preview]);

    // Persist active scan result in sessionStorage so switching back to English
    // (which reloads to clear Google Translate DOM) keeps the scan & preview intact.
    useEffect(() => {
        if (!result || result.__error) return;
        let cancelled = false;
        const persist = async () => {
            const previewDataUrl = await toPersistableDataUrl(preview);
            if (cancelled) return;
            try {
                sessionStorage.setItem(LAST_SCAN_KEY, JSON.stringify({
                    ownerUid: user?.uid || null,
                    result,
                    previewDataUrl,
                    selectedCrop,
                    plantPart,
                    preSymptoms,
                    feedbackState,
                    treatTab,
                    saved,
                    photoQuality,
                    checkedSymptoms
                }));
            } catch {
                // Storage quota exceeded — try saving without embedded image
                try {
                    sessionStorage.setItem(LAST_SCAN_KEY, JSON.stringify({
                        ownerUid: user?.uid || null,
                        result,
                        previewDataUrl: null,
                        selectedCrop,
                        plantPart,
                        preSymptoms,
                        feedbackState,
                        treatTab,
                        saved,
                        photoQuality,
                        checkedSymptoms
                    }));
                } catch {
                    // ignore
                }
            }
        };
        persist();
        return () => { cancelled = true; };
    }, [result, preview, selectedCrop, plantPart, preSymptoms, feedbackState, treatTab, saved, photoQuality, checkedSymptoms, user?.uid]);

    useEffect(() => {
        return () => {
            if (closeupPreview) URL.revokeObjectURL(closeupPreview);
        };
    }, [closeupPreview]);

    const handleCloseupChange = (e) => {
        const file = e.target.files?.[0];
        if (!file || !file.type.startsWith('image/')) return;
        if (closeupPreview) URL.revokeObjectURL(closeupPreview);
        setCloseupFile(file);
        setCloseupPreview(URL.createObjectURL(file));
    };

    const togglePreSymptom = (sym) => {
        setPreSymptoms(prev => prev.includes(sym) ? prev.filter(s => s !== sym) : [...prev, sym]);
    };

    const handleFeedback = async (wasCorrect) => {
        if (!result || feedbackState) return;
        setFeedbackState(wasCorrect ? 'yes' : 'no');
        try {
            await submitDetectionFeedback({
                predictionId: result.id || null,
                disease: result.disease,
                crop: result.crop,
                engine: result.engine,
                wasCorrect,
                userId: user?.uid || null
            });
        } catch (err) {
            console.warn('Feedback submit skipped:', err.message);
        }
    };

    const handleFileChange = (e) => {
        const file = e.target.files?.[0];
        if (file) processFile(file);
    };

    const processFile = async (file) => {
        if (!file) return;

        if (!file.type.startsWith('image/')) {
            setResult({
                __error: true,
                message: 'That file is not an image. Please choose a JPG, PNG, or WEBP leaf photo.'
            });
            return;
        }

        if (file.size > 10 * 1024 * 1024) {
            setResult({
                __error: true,
                message: 'The image is larger than 10 MB. Please choose a smaller image.'
            });
            return;
        }

        setResult(null);
        setSaved(false);
        setCheckedSymptoms({});
        setShowHeatmap(false);
        setIsValidPlant(true);
        setVerificationMessage(null);
        setPhotoQuality(null);
        setSelectedFile(file);

        if (preview) URL.revokeObjectURL(preview);
        const tempUrl = URL.createObjectURL(file);
        setPreview(tempUrl);
        setIsVerifying(true);

        try {
            const { isPlant, message, quality } = await verifyPlantImage(tempUrl);
            setIsValidPlant(Boolean(isPlant));
            setPhotoQuality(quality || null);
            setVerificationMessage(isPlant ? null : (message || 'This does not appear to be a plant image.'));
        } catch (err) {
            console.error('Plant image verification failed:', err);
            setIsValidPlant(false);
            setVerificationMessage('We could not verify this image. Please choose a clear plant leaf photo.');
        } finally {
            setIsVerifying(false);
        }
    };

    const handleDragOver = (e) => { e.preventDefault(); e.stopPropagation(); setIsDragging(true); };
    const handleDragLeave = (e) => { e.preventDefault(); e.stopPropagation(); setIsDragging(false); };
    const handleDrop = (e) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragging(false);
        const files = e.dataTransfer.files;
        if (files && files.length > 0) processFile(files[0]);
    };

    const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

    const handleWhatsAppShare = () => {
        if (!result || result.disease === 'Not a Crop') return;
        const orgList = (result.recommendations?.organic_solutions || []).slice(0, 3).map(s => `• ${s}`).join('\n');
        const chemList = (result.recommendations?.pesticides || []).slice(0, 3).map(s => `• ${s}`).join('\n');
        const text = [
            `🌿 *Smart Crop Doctor Report*`,
            `Crop: ${result.crop || 'Unknown'}`,
            `Diagnosis: *${result.disease}*${Number.isFinite(result.confidence) ? ` (${result.confidence}%)` : ''}`,
            `Risk Level: ${result.severity || 'Unknown'}`,
            orgList ? `\n🟢 *Organic:*\n${orgList}` : '',
            chemList ? `\n🧪 *Chemical:*\n${chemList}` : '',
            `\nDiagnosed via https://smart-doctor-crop.web.app/detect`
        ].filter(Boolean).join('\n');
        window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
    };

    const handlePrintReport = () => {
        if (!result || result.disease === 'Not a Crop') return;
        const win = window.open('', '_blank', 'width=800,height=900');
        if (!win) return;
        const org = (result.recommendations?.organic_solutions || []).map(x => `<li>${x}</li>`).join('') || '<li>Regular monitoring</li>';
        const chem = (result.recommendations?.pesticides || []).map(x => `<li>${x}</li>`).join('') || '<li>No chemical treatment required</li>';
        const prev = (result.recommendations?.preventive_steps || []).map(x => `<li>${x}</li>`).join('') || '<li>Maintain proper spacing & irrigation</li>';
        win.document.write(`<!doctype html><html><head><title>Smart Crop Doctor Report</title>
<style>body{font-family:Arial,sans-serif;padding:32px;color:#0f172a;max-width:720px;margin:auto}h1{color:#047857;margin:0 0 4px}h2{margin:18px 0 6px;font-size:15px;color:#1e293b;border-bottom:1px solid #e2e8f0;padding-bottom:4px}.meta{background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:14px;margin:16px 0}ul{margin:6px 0;padding-left:20px}li{margin:4px 0;font-size:13px}.foot{margin-top:28px;font-size:11px;color:#64748b}</style>
</head><body>
<h1>Smart Crop Doctor — Diagnosis Report</h1>
<div class="meta">
  <strong>Crop:</strong> ${result.crop || 'Unknown'} &nbsp;|&nbsp;
  <strong>Disease:</strong> ${result.disease} &nbsp;|&nbsp;
  <strong>Confidence:</strong> ${Number.isFinite(result.confidence) ? result.confidence + '%' : 'N/A'} &nbsp;|&nbsp;
  <strong>Risk:</strong> ${result.severity || 'Unknown'}
</div>
${result.reasoning ? `<p style="font-size:13px"><strong>Diagnostic Note:</strong> ${result.reasoning}</p>` : ''}
<h2>Biological / Organic Control</h2><ul>${org}</ul>
<h2>Chemical Treatment</h2><ul>${chem}</ul>
<h2>Preventive Steps</h2><ul>${prev}</ul>
<p class="foot">Generated on ${new Date().toLocaleString()} · Always follow label dosage & safety instructions. Consult your local KVK for severe outbreaks.</p>
<script>window.onload=()=>window.print()</script></body></html>`);
        win.document.close();
    };

    const handleUpload = async () => {
        if (!selectedFile) {
            setResult({ __error: true, message: 'Please select a leaf image before starting detection.' });
            return;
        }
        if (isVerifying) {
            setResult({ __error: true, message: 'Please wait while the image is being verified.' });
            return;
        }

        setLoading(true);
        setResult(null);
        setSaved(false);
        setCheckedSymptoms({});
        setProcessingStage(1);
        setProcessingMessage('Photo loaded & validated');

        try {
            const apiPromise = detectDisease(selectedFile, null, selectedCrop, {
                closeupFile,
                plantPart: plantPart.toLowerCase(),
                symptoms: preSymptoms,
                userId: user?.uid || null
            });

            await sleep(280);
            setProcessingStage(2);
            setProcessingMessage('Texture & pattern scan');

            await sleep(320);
            setProcessingStage(3);
            setProcessingMessage('Comparing disease database');

            const response = await apiPromise;

            setProcessingStage(4);
            setProcessingMessage('Severity classification');
            await sleep(240);

            const wrappedData = response?.prediction ?? response?.result ?? response?.data ?? response;
            const data = typeof wrappedData === 'string' ? { disease: wrappedData } : wrappedData;

            if (!data || typeof data !== 'object') {
                throw new Error('The server returned an empty or invalid response.');
            }

            const disease =
                data.disease ??
                data.predicted_disease ??
                data.predictedDisease ??
                data.prediction ??
                data.label ??
                data.class_name ??
                data.className;

            if (!disease || typeof disease !== 'string') {
                throw new Error('The server response does not include a disease name.');
            }

            const confidence = normalizeConfidencePct(data.confidence ?? data.confidence_score ?? data.probability);
            const rawRecommendations = data.recommendations ?? {};
            const organicSolutions = rawRecommendations.organic_solutions ?? rawRecommendations.organicSolutions ?? data.organic_solutions ?? [];
            const pesticides = rawRecommendations.pesticides ?? rawRecommendations.chemical_treatments ?? data.pesticides ?? [];
            const preventiveSteps = rawRecommendations.preventive_steps ?? rawRecommendations.preventiveSteps ?? [];

            const alternatives = Array.isArray(data.alternatives)
                ? data.alternatives.map(alt => ({
                    ...alt,
                    probabilityPct: normalizeConfidencePct(alt.probability) ?? 0
                }))
                : [];

            setProcessingStage(5);
            setProcessingMessage('Treatment plan generated');
            await sleep(180);

            setResult({
                ...data,
                disease,
                scientific_name: data.scientific_name ?? data.scientificName ?? '',
                pathogen: data.pathogen ?? data.pathogen_type ?? 'Biological',
                crop: data.crop ?? data.crop_name ?? (selectedCrop !== 'Auto-Detect' ? selectedCrop : 'Detected Plant'),
                severity: data.severity ?? data.risk_level ?? 'Unknown',
                urgency: data.urgency || '',
                symptoms: Array.isArray(data.symptoms) ? data.symptoms : [],
                spread_risk: data.spread_risk || '',
                alternatives,
                engine: data.engine || 'local-cv',
                confidence,
                quality: data.quality || photoQuality,
                overlay_grid: Array.isArray(data.overlay_grid) ? data.overlay_grid : null,
                analysis: data.analysis || null,
                recommendations: {
                    organic_solutions: Array.isArray(organicSolutions) ? organicSolutions : organicSolutions ? [String(organicSolutions)] : [],
                    pesticides: Array.isArray(pesticides) ? pesticides : pesticides ? [String(pesticides)] : [],
                    preventive_steps: Array.isArray(preventiveSteps) ? preventiveSteps : preventiveSteps ? [String(preventiveSteps)] : [],
                },
                imageUrl: preview
            });
            setShowHeatmap(false);
        } catch (error) {
            console.error('Disease detection failed:', error);
            setResult({
                __error: true,
                message:
                    error.response?.data?.message ||
                    error.response?.data?.error ||
                    error.message ||
                    'Could not analyze the image. Please check your connection and try again.'
            });
        } finally {
            setLoading(false);
            setProcessingStage(0);
            setProcessingMessage('');
        }
    };

    const handleSave = async () => {
        if (!result || result.disease === 'Not a Crop') return;
        try {
            setSaved(true);
            const recordId = result.id || 'local-' + Date.now();
            const newRecord = {
                id: recordId,
                disease: result.disease,
                crop: result.crop,
                severity: result.severity,
                confidence: Number.isFinite(result.confidence) ? result.confidence / 100 : null,
                recommendations: result.recommendations,
                imageUrl: 'image-not-stored',
                timestamp: new Date().toISOString()
            };

            if (user) {
                try {
                    const response = await savePrediction({ userId: user.uid, ...newRecord });
                    if (response && response.id) newRecord.id = response.id;
                } catch (cloudErr) {
                    console.error('Cloud save failed:', cloudErr);
                }
            }

            if (user?.uid) {
                const storageKey = `local_crop_scans_${user.uid}`;
                const raw = localStorage.getItem(storageKey);
                let history = [];
                try { if (raw) history = JSON.parse(raw); } catch { history = []; }
                if (!Array.isArray(history)) history = [];
                history.unshift(newRecord);
                localStorage.setItem(storageKey, JSON.stringify(history.slice(0, 50)));
            }
        } catch (err) {
            console.error('Save error:', err);
        }
    };

    const resetAll = () => {
        try { sessionStorage.removeItem(LAST_SCAN_KEY); } catch { /* ignore */ }
        if (preview && preview.startsWith('blob:')) URL.revokeObjectURL(preview);
        if (closeupPreview && closeupPreview.startsWith('blob:')) URL.revokeObjectURL(closeupPreview);
        setSelectedFile(null);
        setPreview(null);
        setCloseupFile(null);
        setCloseupPreview(null);
        setPlantPart('Leaf');
        setPreSymptoms([]);
        setFeedbackState(null);
        setTreatTab('organic');
        setResult(null);
        setSaved(false);
        setCheckedSymptoms({});
        setIsValidPlant(true);
        setVerificationMessage(null);
        setPhotoQuality(null);
    };

    useEffect(() => {
        if (result && lang !== 'en') {
            const timer = setTimeout(() => {
                const selectEl = document.querySelector('.goog-te-combo');
                if (selectEl) {
                    selectEl.value = lang;
                    selectEl.dispatchEvent(new Event('change', { bubbles: true }));
                }
            }, 300);
            return () => clearTimeout(timer);
        }
    }, [result, lang]);

    const severityColor = (s) => {
        if (s === 'High' || s === 'Critical') return { bg: 'from-rose-500 to-red-600', light: 'bg-rose-50 text-rose-700 border-rose-200', dot: 'bg-rose-500' };
        if (s === 'Medium' || s === 'Moderate') return { bg: 'from-amber-400 to-orange-500', light: 'bg-amber-50 text-amber-700 border-amber-200', dot: 'bg-amber-500' };
        return { bg: 'from-emerald-400 to-green-500', light: 'bg-emerald-50 text-emerald-700 border-emerald-200', dot: 'bg-emerald-500' };
    };

    const isHealthy = result && (result.severity === 'None' || result.disease === 'Healthy') && result.disease !== 'Not a Crop';
    const sev = result ? severityColor(result.severity) : null;
    const analysis = result?.analysis || null;
    const toggleSymptom = (idx) => setCheckedSymptoms(prev => ({ ...prev, [idx]: !prev[idx] }));

    return (
        <div className="max-w-7xl mx-auto pb-24 px-2 sm:px-4">
            {/* ── PAGE HEADER (Matches original font & text layout) ── */}
            <div className="text-center mb-10 space-y-3">
                <motion.div
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="inline-flex items-center gap-2 bg-emerald-50 text-emerald-700 px-4 py-1.5 rounded-full text-[10px] font-black tracking-widest uppercase border border-emerald-100"
                >
                    <Zap size={11} className="fill-emerald-600" /> Neural-Net Diagnostics · BIO-SCAN v8.0
                </motion.div>
                <motion.h1
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.1 }}
                    className="text-3xl md:text-5xl font-black text-slate-900 tracking-tight"
                >
                    AI Crop Disease <span className="bg-gradient-to-r from-emerald-600 to-green-500 bg-clip-text text-transparent">Scanner</span>
                </motion.h1>
                <motion.p
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.2 }}
                    className="text-slate-500 text-sm font-medium max-w-md mx-auto"
                >
                    Upload a leaf photo — our AI diagnoses crop diseases and recommends treatments in seconds.
                </motion.p>
            </div>

            {/* ── MAIN GRID ─────────────────────────────────── */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">

                {/* ── LEFT: UPLOAD PANEL ─────────────────── */}
                <div className="lg:col-span-5 space-y-5">
                    <motion.div layout className="rounded-3xl overflow-hidden border border-slate-200 shadow-xl bg-white">
                        {/* Upload Zone Header */}
                        <div className="bg-gradient-to-r from-slate-900 to-slate-800 px-6 py-4 flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <div className={`w-2 h-2 rounded-full ${loading ? 'bg-amber-400 animate-ping' : 'bg-red-500 animate-pulse'}`} />
                                <span className="text-white text-[10px] font-black tracking-[0.2em] uppercase">Live Scanner</span>
                            </div>
                            <span className="text-slate-400 text-[10px] font-black tracking-widest">BIO-SCAN V8.0</span>
                        </div>

                        {/* Drop Zone / Preview */}
                        <div className="p-5 space-y-4">
                            {!preview ? (
                                <div
                                    className={`relative flex flex-col items-center justify-center min-h-[340px] rounded-2xl border-2 border-dashed transition-all duration-300 p-5 space-y-5 ${
                                        isDragging
                                            ? 'border-emerald-500 bg-emerald-50 scale-[1.01]'
                                            : 'border-slate-200 hover:border-emerald-300 bg-slate-50/50'
                                    }`}
                                    onDragOver={handleDragOver}
                                    onDragLeave={handleDragLeave}
                                    onDrop={handleDrop}
                                >
                                    <div className="flex flex-col items-center gap-3 text-center">
                                        <motion.div
                                            animate={{ y: isDragging ? -8 : 0 }}
                                            className={`w-16 h-16 rounded-2xl flex items-center justify-center transition-colors ${isDragging ? 'bg-emerald-500' : 'bg-emerald-100'}`}
                                        >
                                            <Camera size={32} className={isDragging ? 'text-white' : 'text-emerald-700'} />
                                        </motion.div>
                                        <div>
                                            <p className="text-lg font-black text-slate-800">
                                                {isDragging ? 'Drop Photo to Scan!' : 'Capture or Upload Leaf'}
                                            </p>
                                            <p className="text-[11px] text-slate-400 mt-0.5 font-semibold">JPG, PNG, WEBP — up to 10MB</p>
                                        </div>
                                    </div>

                                    {/* Direct Camera + Gallery Buttons */}
                                    <div className="w-full grid grid-cols-2 gap-2.5">
                                        <label className="flex items-center justify-center gap-2 py-3 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase tracking-wider cursor-pointer shadow-md shadow-emerald-100 transition-all active:scale-95">
                                            <Camera size={15} /> Open Camera
                                            <input type="file" className="hidden" onChange={handleFileChange} accept="image/*" capture="environment" />
                                        </label>
                                        <label className="flex items-center justify-center gap-2 py-3 px-3 rounded-xl bg-white hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 border border-slate-200 hover:border-emerald-300 text-xs font-black uppercase tracking-wider cursor-pointer transition-all active:scale-95">
                                            <Upload size={15} /> Gallery
                                            <input type="file" className="hidden" onChange={handleFileChange} accept="image/*" />
                                        </label>
                                    </div>

                                    {/* Good vs Bad Photo Framing Guide */}
                                    <div className="w-full grid grid-cols-2 gap-2 pt-1">
                                        <div className="bg-emerald-50/80 border border-emerald-200 rounded-xl p-2.5 text-center space-y-0.5">
                                            <p className="text-[10px] font-black text-emerald-700">✅ Good Photo</p>
                                            <p className="text-[9.5px] font-semibold text-emerald-800/80 leading-tight">Single leaf, 15–20 cm, bright daylight</p>
                                        </div>
                                        <div className="bg-rose-50/80 border border-rose-200 rounded-xl p-2.5 text-center space-y-0.5">
                                            <p className="text-[10px] font-black text-rose-700">❌ Avoid</p>
                                            <p className="text-[9.5px] font-semibold text-rose-800/80 leading-tight">Blurry, dark flash, or far-away field</p>
                                        </div>
                                    </div>
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    {/* Image Preview + Plantix Scan Effects + Heatmap */}
                                    <div className="relative rounded-2xl overflow-hidden aspect-square bg-slate-900 shadow-lg border border-slate-800">
                                        <img src={preview} alt="Preview" className="w-full h-full object-cover" />

                                        <AnimatePresence>
                                            {!loading && result && result.disease !== 'Not a Crop' && (
                                                <HeatmapOverlay grid={result.overlay_grid} visible={showHeatmap} />
                                            )}
                                        </AnimatePresence>

                                        {isVerifying && (
                                            <div className="absolute inset-0 bg-slate-900/60 flex flex-col items-center justify-center gap-3 z-20">
                                                <div className="w-10 h-10 border-4 border-white border-t-emerald-400 rounded-full animate-spin" />
                                                <p className="text-white text-xs font-black uppercase tracking-wider">Verifying...</p>
                                            </div>
                                        )}

                                        {loading && (
                                            <>
                                                <motion.div
                                                    animate={{ top: ['0%', '98%', '0%'] }}
                                                    transition={{ repeat: Infinity, duration: 1.8, ease: 'easeInOut' }}
                                                    className="absolute left-0 right-0 h-1 bg-gradient-to-r from-transparent via-emerald-400 to-transparent shadow-[0_0_16px_#34d399] z-10 pointer-events-none"
                                                />
                                                <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
                                                    <motion.div
                                                        animate={{ rotate: 360, scale: [1, 1.08, 1] }}
                                                        transition={{ rotate: { repeat: Infinity, duration: 4, ease: 'linear' }, scale: { repeat: Infinity, duration: 1.4 } }}
                                                        className="w-24 h-24 rounded-full border-2 border-dashed border-emerald-300/80"
                                                    />
                                                </div>
                                            </>
                                        )}

                                        {/* Corner brackets */}
                                        <div className="absolute inset-6 pointer-events-none z-10">
                                            <div className="absolute top-0 left-0 w-6 h-6 border-t-2 border-l-2 border-emerald-400 rounded-tl" />
                                            <div className="absolute top-0 right-0 w-6 h-6 border-t-2 border-r-2 border-emerald-400 rounded-tr" />
                                            <div className="absolute bottom-0 left-0 w-6 h-6 border-b-2 border-l-2 border-emerald-400 rounded-bl" />
                                            <div className="absolute bottom-0 right-0 w-6 h-6 border-b-2 border-r-2 border-emerald-400 rounded-br" />
                                        </div>

                                        {!isValidPlant && verificationMessage && !isVerifying && !result && (
                                            <div className="absolute bottom-0 left-0 right-0 bg-red-600/90 backdrop-blur-sm text-white p-3 text-[11px] font-bold flex items-center gap-2 z-20">
                                                <AlertCircle size={14} className="shrink-0" />
                                                <span>{verificationMessage}</span>
                                            </div>
                                        )}

                                        {result && result.overlay_grid && result.disease !== 'Not a Crop' && (
                                            <button
                                                type="button"
                                                onClick={() => setShowHeatmap(v => !v)}
                                                className={`absolute top-3 left-3 px-2.5 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 shadow-lg backdrop-blur-sm transition-all z-20 ${
                                                    showHeatmap ? 'bg-emerald-600 text-white' : 'bg-white/90 text-slate-700 hover:bg-white'
                                                }`}
                                            >
                                                <Layers size={12} /> {showHeatmap ? 'Hide Approx. Zones' : 'Approx. Zones (CV)'}
                                            </button>
                                        )}

                                        <button
                                            onClick={resetAll}
                                            className="absolute top-3 right-3 bg-white/90 backdrop-blur-sm p-2 rounded-xl text-slate-700 hover:bg-red-500 hover:text-white transition-all shadow-lg z-20"
                                            title="Remove image"
                                        >
                                            <X size={16} />
                                        </button>
                                    </div>

                                    {result && result.overlay_grid && result.disease !== 'Not a Crop' && showHeatmap && (
                                        <div className="bg-slate-50 rounded-xl p-2 border border-slate-100 text-[10px] font-bold text-slate-500 space-y-1">
                                            <div className="flex flex-wrap items-center justify-center gap-2">
                                                <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-emerald-500/70" /> Healthy</span>
                                                <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-yellow-400" /> Yellowing</span>
                                                <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-red-500" /> Necrosis</span>
                                                <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-orange-500" /> Rust</span>
                                                <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-sky-400" /> Powdery</span>
                                            </div>
                                            <p className="text-center text-[9px] text-slate-400 font-semibold">Color-based heuristic preview — not pixel-level segmentation.</p>
                                        </div>
                                    )}

                                    {!result && photoQuality && !isVerifying && (
                                        <div className={`rounded-2xl p-3 border text-xs space-y-1.5 ${
                                            photoQuality.score >= 80
                                                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                                : photoQuality.score >= 55
                                                    ? 'bg-amber-50 border-amber-200 text-amber-800'
                                                    : 'bg-rose-50 border-rose-200 text-rose-800'
                                        }`}>
                                            <div className="flex items-center justify-between font-black uppercase tracking-wider text-[10px]">
                                                <span>Photo Quality Check</span>
                                                <span>{photoQuality.score}/100</span>
                                            </div>
                                            <div className="w-full h-1.5 bg-white/80 rounded-full overflow-hidden">
                                                <div
                                                    className={`h-full rounded-full ${photoQuality.score >= 80 ? 'bg-emerald-500' : photoQuality.score >= 55 ? 'bg-amber-500' : 'bg-rose-500'}`}
                                                    style={{ width: `${photoQuality.score}%` }}
                                                />
                                            </div>
                                            {photoQuality.warnings?.length > 0 ? (
                                                <ul className="space-y-0.5 text-[10px] font-semibold leading-snug">
                                                    {photoQuality.warnings.map((w, i) => <li key={i}>• {w}</li>)}
                                                </ul>
                                            ) : (
                                                <p className="text-[10px] font-semibold">Clear lighting & framing — ready for accurate diagnosis.</p>
                                            )}
                                        </div>
                                    )}

                                    {!result && (
                                        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-3">
                                            <div className="flex items-center justify-between gap-2">
                                                <p className="text-[10px] font-black text-slate-600 uppercase tracking-widest">Boost Accuracy (Optional)</p>
                                                <select
                                                    value={selectedCrop}
                                                    onChange={(e) => setSelectedCrop(e.target.value)}
                                                    aria-label="Select crop"
                                                    className="bg-white border border-emerald-200 rounded-lg px-2 py-1 text-[10px] font-black text-emerald-700 outline-none focus:border-emerald-500 cursor-pointer"
                                                >
                                                    {CROP_OPTIONS.map(c => (
                                                        <option key={c} value={c}>{c}</option>
                                                    ))}
                                                </select>
                                            </div>

                                            {/* Optional 2nd close-up photo */}
                                            <div className="flex items-center gap-2.5">
                                                {closeupPreview ? (
                                                    <div className="relative w-12 h-12 rounded-xl overflow-hidden border border-emerald-300 shrink-0">
                                                        <img src={closeupPreview} alt="Close-up" className="w-full h-full object-cover" />
                                                        <button
                                                            type="button"
                                                            onClick={() => { URL.revokeObjectURL(closeupPreview); setCloseupFile(null); setCloseupPreview(null); }}
                                                            className="absolute top-0 right-0 bg-red-600 text-white p-0.5 rounded-bl-md"
                                                            title="Remove close-up"
                                                        >
                                                            <X size={10} />
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <label className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-dashed border-emerald-300 bg-white hover:bg-emerald-50 text-emerald-700 text-[10px] font-black uppercase tracking-wider cursor-pointer transition-colors">
                                                        <Plus size={12} /> Add Close-Up Photo
                                                        <input type="file" className="hidden" accept="image/*" onChange={handleCloseupChange} />
                                                    </label>
                                                )}
                                                <span className="text-[10px] font-semibold text-slate-500 leading-tight">
                                                    {closeupPreview ? 'Close-up attached for cross-check.' : 'Close-up of spots improves accuracy.'}
                                                </span>
                                            </div>

                                            {/* Plant Part */}
                                            <div className="flex flex-wrap gap-1.5">
                                                {PLANT_PARTS.map((p) => (
                                                    <button
                                                        key={p}
                                                        type="button"
                                                        onClick={() => setPlantPart(p)}
                                                        className={`px-2.5 py-1 rounded-lg text-[10px] font-black border transition-all ${
                                                            plantPart === p ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                                                        }`}
                                                    >
                                                        {p}
                                                    </button>
                                                ))}
                                            </div>

                                            {/* Quick Symptoms */}
                                            <div className="flex flex-wrap gap-1.5">
                                                {QUICK_SYMPTOMS.map((sym) => {
                                                    const active = preSymptoms.includes(sym);
                                                    return (
                                                        <button
                                                            key={sym}
                                                            type="button"
                                                            onClick={() => togglePreSymptom(sym)}
                                                            className={`px-2 py-1 rounded-lg text-[9.5px] font-bold border transition-all ${
                                                                active ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-slate-500 border-slate-200 hover:border-emerald-300'
                                                            }`}
                                                        >
                                                            {active ? '✓ ' : ''}{sym}
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    )}

                                    {!result && (
                                        <div className="sticky bottom-3 z-30 lg:static">
                                        <motion.button
                                            initial={{ opacity: 0, y: 8 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            onClick={handleUpload}
                                            disabled={loading || isVerifying}
                                            className={`w-full py-4 rounded-2xl font-black text-base tracking-wide shadow-xl flex items-center justify-center gap-3 transition-all text-white ${
                                                loading || isVerifying
                                                    ? 'bg-slate-400 cursor-not-allowed'
                                                    : !isValidPlant
                                                        ? 'bg-amber-500 hover:bg-amber-600 active:scale-95'
                                                        : 'bg-gradient-to-r from-emerald-600 to-green-500 hover:from-emerald-700 hover:to-green-600 active:scale-95 shadow-emerald-200'
                                            }`}
                                        >
                                            {loading || isVerifying ? (
                                                <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                            ) : (
                                                <Sparkles size={20} />
                                            )}
                                            {loading ? 'Analyzing...' : isVerifying ? 'Verifying Image...' : !isValidPlant ? '⚠️ Analyze Anyway' : '🔬 Analyze Disease'}
                                        </motion.button>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    </motion.div>

                    {/* Processing Progress Bar */}
                    <AnimatePresence>
                        {loading && (
                            <motion.div
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: 10 }}
                                className="bg-white rounded-2xl border border-slate-200 shadow-lg p-5 space-y-4"
                            >
                                <div className="flex items-center justify-between">
                                    <p className="text-sm font-black text-slate-800">Processing...</p>
                                    <p className="text-[10px] font-black text-emerald-600 bg-emerald-50 px-2 py-1 rounded-full">Stage {processingStage}/5</p>
                                </div>
                                <div className="space-y-2.5">
                                    {STEPS.map((step, i) => {
                                        const done = i < processingStage;
                                        const active = i === processingStage - 1;
                                        const Icon = step.icon;
                                        return (
                                            <div key={i} className={`flex items-center gap-3 p-2.5 rounded-xl transition-all ${active ? 'bg-emerald-50 border border-emerald-200' : done ? 'opacity-60' : 'opacity-30'}`}>
                                                <div className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${done ? 'bg-emerald-500 text-white' : active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-400'}`}>
                                                    {done ? <CheckCircle size={14} /> : <Icon size={13} />}
                                                </div>
                                                <div>
                                                    <p className={`text-[11px] font-black ${active ? 'text-emerald-700' : 'text-slate-600'}`}>{step.label}</p>
                                                    {active && <p className="text-[9px] text-emerald-500 font-semibold animate-pulse">{processingMessage || step.desc}</p>}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                                <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                                    <motion.div
                                        className="h-2 rounded-full bg-gradient-to-r from-emerald-500 to-green-400"
                                        initial={{ width: 0 }}
                                        animate={{ width: `${(processingStage / 5) * 100}%` }}
                                        transition={{ duration: 0.4 }}
                                    />
                                </div>
                            </motion.div>
                        )}
                    </AnimatePresence>

                    {/* Quick Tips (show when no image) */}
                    {!preview && (
                        <div className="bg-gradient-to-br from-slate-900 to-slate-800 rounded-2xl p-5 space-y-3">
                            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">📋 Photo Tips</p>
                            {[
                                ['🌿', 'Focus on the affected leaf or stem'],
                                ['☀️', 'Use natural daylight, avoid flash'],
                                ['📐', 'Keep 15–20 cm distance from the leaf'],
                                ['🖼️', 'Avoid cluttered backgrounds'],
                            ].map(([emoji, tip], i) => (
                                <div key={i} className="flex items-center gap-3">
                                    <span className="text-base">{emoji}</span>
                                    <p className="text-slate-300 text-xs font-semibold">{tip}</p>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* ── RIGHT: RESULTS PANEL ─────────────────── */}
                <div className="lg:col-span-7">
                    <AnimatePresence mode="wait">
                        {/* STATE: NO IMAGE YET */}
                        {!preview && !result && (
                            <motion.div
                                key="intro"
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                className="space-y-5"
                            >
                                {/* 3-step workflow */}
                                <div className="bg-white rounded-3xl border border-slate-200 shadow-xl overflow-hidden">
                                    <div className="bg-gradient-to-r from-emerald-700 to-green-600 p-5">
                                        <p className="text-white font-black text-sm">How It Works</p>
                                        <p className="text-emerald-100/80 text-xs mt-0.5">Professional-grade diagnosis in 3 steps</p>
                                    </div>
                                    <div className="p-5 space-y-5">
                                        {[
                                            { step: '01', icon: Camera, color: 'bg-blue-50 text-blue-600', title: 'Capture Photo', desc: 'Take a clear, close-up photo of the affected plant part — leaf, stem, or fruit.' },
                                            { step: '02', icon: Sparkles, color: 'bg-purple-50 text-purple-600', title: 'AI Analysis', desc: 'Our model scans visual patterns, lesions, and color indices to identify the disease.' },
                                            { step: '03', icon: FileCheck, color: 'bg-emerald-50 text-emerald-600', title: 'Get Treatment Plan', desc: 'Receive organic and chemical treatment recommendations instantly.' },
                                        ].map((item, i) => {
                                            const Icon = item.icon;
                                            return (
                                                <div key={i} className="flex items-start gap-4">
                                                    <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${item.color}`}>
                                                        <Icon size={20} />
                                                    </div>
                                                    <div>
                                                        <span className="text-[9px] font-black text-slate-300 tracking-widest">STEP {item.step}</span>
                                                        <p className="text-sm font-black text-slate-900">{item.title}</p>
                                                        <p className="text-xs text-slate-500 font-medium leading-relaxed mt-0.5">{item.desc}</p>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>

                                {/* Supported Crops (also clickable to pre-select crop) */}
                                <div className="bg-white rounded-2xl border border-slate-200 shadow p-5">
                                    <div className="flex items-center justify-between mb-3">
                                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">🌾 Supported Crops (Click to Select)</p>
                                        <span className="text-[10px] font-black text-emerald-600">{selectedCrop}</span>
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        {CROP_OPTIONS.map((c) => {
                                            const active = selectedCrop === c;
                                            return (
                                                <button
                                                    key={c}
                                                    type="button"
                                                    onClick={() => setSelectedCrop(c)}
                                                    className={`text-[10px] font-black px-3 py-1.5 rounded-full border transition-all ${
                                                        active
                                                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                                                            : 'bg-emerald-50 text-emerald-700 border-emerald-100 hover:border-emerald-300'
                                                    }`}
                                                >
                                                    {c}
                                                </button>
                                            );
                                        })}
                                    </div>
                                    <p className="text-[10px] text-slate-400 font-semibold mt-3">✅ Detects lesions, rust, mildew, blight & nutrient deficiency · Free to use</p>
                                </div>
                            </motion.div>
                        )}

                        {/* STATE: ERROR */}
                        {result && result.__error && (
                            <motion.div
                                key="error"
                                initial={{ opacity: 0, scale: 0.96 }}
                                animate={{ opacity: 1, scale: 1 }}
                                className="bg-orange-50 border-2 border-orange-200 p-10 rounded-3xl shadow-xl flex flex-col items-center gap-5 text-center"
                            >
                                <div className="w-20 h-20 bg-orange-100 rounded-3xl flex items-center justify-center">
                                    <Sparkles size={36} className="text-orange-500" />
                                </div>
                                <div>
                                    <h3 className="text-xl font-black text-orange-800 mb-2">Detection Failed</h3>
                                    <p className="text-orange-700 font-semibold text-sm leading-relaxed max-w-sm">{result.message}</p>
                                </div>
                                <button
                                    onClick={() => { setResult(null); handleUpload(); }}
                                    className="bg-orange-500 text-white px-8 py-3.5 rounded-2xl font-black text-sm shadow-lg shadow-orange-200 hover:bg-orange-600 active:scale-95 transition-all flex items-center gap-2"
                                >
                                    <RotateCcw size={16} /> Try Again
                                </button>
                            </motion.div>
                        )}

                        {/* STATE: RESULTS */}
                        {result && !result.__error && (
                            <motion.div
                                key="result"
                                initial={{ opacity: 0, y: 20 }}
                                animate={{ opacity: 1, y: 0 }}
                                className="space-y-5"
                            >
                                {/* DISEASE HEADER CARD */}
                                <div className={`rounded-3xl overflow-hidden shadow-xl border ${isHealthy ? 'border-emerald-200' : 'border-slate-200'}`}>
                                    <div className={`bg-gradient-to-r ${isHealthy ? 'from-emerald-500 to-green-500' : result.disease === 'Not a Crop' ? 'from-red-500 to-rose-600' : sev?.bg} p-6 text-white relative overflow-hidden`}>
                                        <div className="absolute top-0 right-0 opacity-10 -mt-4 -mr-4">
                                            {isHealthy ? <CheckCircle size={120} /> : <AlertTriangle size={120} />}
                                        </div>
                                        <div className="relative z-10">
                                            <div className="flex flex-wrap items-center gap-2 mb-1">
                                                <span className="text-[10px] font-black tracking-[0.2em] uppercase bg-white/20 px-2.5 py-0.5 rounded-full">
                                                    {result.engine_label || (result.engine === 'gemini-vision' ? 'Gemini Vision AI' : 'BIO-SCAN 8.0')} · DIAGNOSIS
                                                </span>
                                                {result.urgency && (
                                                    <span className="text-[10px] font-bold bg-black/20 px-2.5 py-0.5 rounded-full">
                                                        {result.urgency}
                                                    </span>
                                                )}
                                            </div>
                                            <h2 className="text-3xl font-black tracking-tight mt-2 text-white">
                                                {t(result.disease) || result.disease}
                                            </h2>
                                            {result.scientific_name && (
                                                <p className="text-white/80 italic text-sm font-semibold mt-1">{result.scientific_name}</p>
                                            )}
                                        </div>
                                    </div>

                                    {result.disease !== 'Not a Crop' && (
                                        <div className="bg-white p-5 grid grid-cols-3 divide-x divide-slate-100">
                                            {[
                                                { label: 'Detected Crop', value: t(result.crop) || result.crop, sub: result.crop_status || '', icon: <Leaf size={14} className="text-emerald-600" /> },
                                                { label: 'Pathogen Type', value: result.pathogen || 'Unknown', sub: result.kb_verified ? 'KB Verified' : 'Unverified', icon: <Activity size={14} className="text-indigo-500" /> },
                                                { label: 'Severity / Risk', value: result.severity_assessment || t(result.severity) || result.severity, sub: result.diagnosis_status || '', icon: <AlertCircle size={14} className={result.severity === 'High' || result.severity === 'Critical' ? 'text-rose-500' : result.severity === 'Medium' ? 'text-amber-500' : 'text-emerald-500'} />, colored: true },
                                            ].map((m, i) => (
                                                <div key={i} className="px-4 first:pl-0 last:pr-0 space-y-0.5">
                                                    <div className="flex items-center gap-1.5 text-[9px] font-black text-slate-400 uppercase tracking-widest">
                                                        {m.icon} {m.label}
                                                    </div>
                                                    <p className={`text-sm font-black leading-tight ${m.colored ? (result.severity === 'High' || result.severity === 'Critical' ? 'text-rose-600' : result.severity === 'Medium' ? 'text-amber-600' : 'text-emerald-600') : 'text-slate-800'}`}>
                                                        {m.value}
                                                    </p>
                                                    {m.sub && (
                                                        <p className="text-[9.5px] font-semibold text-slate-400">{m.sub}</p>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                {/* CONFIDENCE BAR + TISSUE METRICS */}
                                {Number.isFinite(result.confidence) && result.disease !== 'Not a Crop' && (
                                    <div className="bg-white rounded-2xl border border-slate-200 shadow p-5 space-y-4">
                                        <div>
                                            <div className="flex items-center justify-between mb-1 gap-2 flex-wrap">
                                                <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Diagnosis Status</p>
                                                <div className="flex items-center gap-1.5">
                                                    <span className={`px-2.5 py-0.5 rounded-full text-[9.5px] font-black uppercase ${
                                                        result.diagnosis_status === 'Strong Match'
                                                            ? 'bg-emerald-100 text-emerald-700'
                                                            : result.diagnosis_status === 'Possible Match'
                                                                ? 'bg-amber-100 text-amber-700'
                                                                : 'bg-rose-100 text-rose-700'
                                                    }`}>
                                                        {result.diagnosis_status || 'Possible Match'}
                                                    </span>
                                                    {result.confidence_calibrated && (
                                                        <p className="text-sm font-black text-emerald-700">{result.confidence}%</p>
                                                    )}
                                                </div>
                                            </div>
                                            <p className="text-[10px] text-slate-400 font-semibold mb-2">
                                                {result.confidence_calibrated
                                                    ? 'Calibrated classification score — still not laboratory confirmation.'
                                                    : 'Uncalibrated visual assessment — not a validated probability or lab test.'}
                                            </p>
                                            <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
                                                <motion.div
                                                    className="h-2.5 rounded-full bg-gradient-to-r from-emerald-500 to-green-400"
                                                    initial={{ width: 0 }}
                                                    animate={{ width: `${result.confidence}%` }}
                                                    transition={{ duration: 0.9, delay: 0.2 }}
                                                />
                                            </div>
                                        </div>

                                        {result.reasoning && (
                                            <div className="bg-slate-50 border border-slate-100 rounded-xl p-3 text-xs font-semibold text-slate-700 leading-relaxed">
                                                <span className="text-[9px] font-black uppercase tracking-widest text-slate-400 block mb-1">Why This Match</span>
                                                {result.reasoning}
                                            </div>
                                        )}

                                        {result.confidence < 70 && (
                                            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-start gap-2.5 text-amber-800">
                                                <AlertTriangle size={15} className="shrink-0 mt-0.5 text-amber-600" />
                                                <p className="text-[11px] font-semibold leading-snug">
                                                    <strong>Moderate/Low Confidence ({result.confidence}%):</strong> Please compare the <strong>Other Possible Matches</strong> below or tap <strong>Ask Experts</strong> before applying chemical sprays.
                                                </p>
                                            </div>
                                        )}

                                        {result.confidence < 80 && result.alternatives?.length > 0 && (
                                            <div className="bg-indigo-50/60 border border-indigo-200 rounded-xl p-3 space-y-2">
                                                <p className="text-[10px] font-black uppercase tracking-widest text-indigo-700">Primary vs #2 Comparison</p>
                                                <div className="space-y-1.5 text-[11px] font-bold">
                                                    <div>
                                                        <div className="flex justify-between text-emerald-800">
                                                            <span>1. {result.disease}</span>
                                                            <span>{result.confidence}%</span>
                                                        </div>
                                                        <div className="h-1.5 bg-white rounded-full overflow-hidden mt-0.5">
                                                            <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${Math.min(100, result.confidence)}%` }} />
                                                        </div>
                                                    </div>
                                                    <div>
                                                        <div className="flex justify-between text-slate-700">
                                                            <span>2. {result.alternatives[0].disease}</span>
                                                            <span>{Math.round(result.alternatives[0].probabilityPct)}%</span>
                                                        </div>
                                                        <div className="h-1.5 bg-white rounded-full overflow-hidden mt-0.5">
                                                            <div className="h-full bg-slate-500 rounded-full" style={{ width: `${Math.min(100, result.alternatives[0].probabilityPct)}%` }} />
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                        )}

                                        {!result.segmentation_model_loaded ? (
                                            <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3 bg-slate-50 rounded-xl p-3">
                                                <div>
                                                    <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">Measured Affected Area</p>
                                                    <p className="text-[10px] text-slate-400 font-semibold mt-0.5">Pixel-level segmentation model (U-Net / YOLO-Seg) not yet loaded.</p>
                                                </div>
                                                <span className="shrink-0 px-2.5 py-1 rounded-lg bg-slate-200 text-slate-700 text-[10px] font-black uppercase">
                                                    {result.affected_area_status || 'Measurement unavailable'}
                                                </span>
                                            </div>
                                        ) : analysis && (() => {
                                            const rawH = Math.max(0, Number(analysis.health_index) || 0);
                                            const rawC = Math.max(0, Number(analysis.chlorosis_index) || 0);
                                            const rawN = Math.max(0, Number(analysis.necrosis_index) || 0);
                                            const sum = rawH + rawC + rawN;
                                            const normH = sum > 0 ? Math.round((rawH / sum) * 100) : 100;
                                            const normC = sum > 0 ? Math.round((rawC / sum) * 100) : 0;
                                            const normN = sum > 0 ? Math.max(0, 100 - normH - normC) : 0;
                                            const totalAffected = Math.min(100, normC + normN);
                                            return (
                                                <div className="pt-3 border-t border-slate-100 space-y-2.5">
                                                    <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-slate-500">
                                                        <span>Estimated Leaf Breakdown (Sums to 100%)</span>
                                                        <span className="text-rose-600">Affected: {totalAffected}%</span>
                                                    </div>
                                                    <div className="w-full h-2 rounded-full overflow-hidden bg-slate-100 flex">
                                                        <div className="bg-emerald-500 h-full" style={{ width: `${normH}%` }} />
                                                        <div className="bg-amber-400 h-full" style={{ width: `${normC}%` }} />
                                                        <div className="bg-rose-500 h-full" style={{ width: `${normN}%` }} />
                                                    </div>
                                                    <div className="grid grid-cols-3 gap-2">
                                                        {[
                                                            { label: 'Healthy', val: normH, color: 'text-emerald-600' },
                                                            { label: 'Yellowing', val: normC, color: 'text-amber-500' },
                                                            { label: 'Necrosis / Spots', val: normN, color: 'text-rose-600' },
                                                        ].map((stat, i) => (
                                                            <div key={i} className="bg-slate-50 rounded-xl p-2 text-center">
                                                                <p className="text-[9px] font-black text-slate-400 uppercase tracking-wider">{stat.label}</p>
                                                                <p className={`text-sm font-black ${stat.color}`}>{stat.val}%</p>
                                                            </div>
                                                        ))}
                                                    </div>
                                                    <p className="text-[9.5px] text-slate-400 font-semibold text-center">
                                                        Total Affected = Yellowing + Necrosis ({normC}% + {normN}% = {totalAffected}%). Approximate leaf estimate; background excluded where possible.
                                                    </p>
                                                </div>
                                            );
                                        })()}
                                    </div>
                                )}

                                {/* NOT A CROP */}
                                {result.disease === 'Not a Crop' && (
                                    <div className="bg-red-50 rounded-2xl border-2 border-dashed border-red-200 p-8 text-center space-y-3">
                                        <div className="w-16 h-16 bg-red-100 rounded-2xl flex items-center justify-center mx-auto">
                                            <ShieldCheck size={28} className="text-red-500" />
                                        </div>
                                        <h3 className="text-lg font-black text-red-800">Not a Plant Image</h3>
                                        <p className="text-red-600/80 text-xs font-semibold max-w-xs mx-auto leading-relaxed">
                                            {result.reason || "The image doesn't contain identifiable plant tissue. Please photograph a leaf 15–20 cm away in good lighting."}
                                        </p>
                                        <button onClick={resetAll} className="mt-2 bg-red-500 text-white px-6 py-3 rounded-xl font-black text-xs uppercase tracking-wide hover:bg-red-600 active:scale-95 transition-all flex items-center gap-2 mx-auto">
                                            <Camera size={14} /> Retry Capture
                                        </button>
                                    </div>
                                )}

                                {/* SYMPTOMS + ALTERNATIVE MATCHES */}
                                {result.disease !== 'Not a Crop' && (result.symptoms?.length > 0 || result.alternatives?.length > 0) && (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                        {result.symptoms?.length > 0 && (
                                            <div className="bg-white rounded-2xl border border-slate-200 shadow p-4 space-y-2.5">
                                                <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Confirm Visible Symptoms</p>
                                                {result.symptoms.map((sym, i) => {
                                                    const checked = !!checkedSymptoms[i];
                                                    return (
                                                        <button
                                                            key={i}
                                                            type="button"
                                                            onClick={() => toggleSymptom(i)}
                                                            className={`w-full text-left flex items-start gap-2.5 p-2.5 rounded-xl border transition-all text-xs font-semibold ${
                                                                checked ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-slate-50 border-slate-100 text-slate-600'
                                                            }`}
                                                        >
                                                            {checked ? <CheckSquare size={14} className="text-emerald-600 shrink-0 mt-0.5" /> : <Square size={14} className="text-slate-400 shrink-0 mt-0.5" />}
                                                            <span>{sym}</span>
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        )}

                                        {result.alternatives?.length > 0 && (
                                            <div className="bg-white rounded-2xl border border-slate-200 shadow p-4 space-y-2.5">
                                                <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest flex items-center gap-1.5">
                                                    <ShieldAlert size={13} className="text-amber-500" /> Other Possible Matches
                                                </p>
                                                {result.alternatives.map((alt, i) => (
                                                    <div key={i} className="bg-slate-50 border border-slate-100 rounded-xl p-3 space-y-1.5">
                                                        <div className="flex items-center justify-between gap-2">
                                                            <p className="text-xs font-black text-slate-800">{t(alt.disease) || alt.disease}</p>
                                                            <span className="text-[10px] font-black text-slate-600">{alt.probabilityPct.toFixed(0)}%</span>
                                                        </div>
                                                        <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                                                            <div className="h-full bg-slate-500 rounded-full" style={{ width: `${Math.min(100, alt.probabilityPct)}%` }} />
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                )}

                                {/* TREATMENT PLANS (3 Clean Tabs: Organic | Chemical | Prevention) */}
                                {result.disease !== 'Not a Crop' && !isHealthy && (() => {
                                    const organicItems = result.recommendations?.organic_solutions?.length > 0 ? result.recommendations.organic_solutions : ['Regular monitoring'];
                                    const chemicalItems = result.recommendations?.pesticides || [];
                                    const preventionItems = result.recommendations?.preventive_steps?.length > 0 ? result.recommendations.preventive_steps : ['Ensure proper plant spacing, morning watering, and remove infected leaves.'];
                                    const tabs = [
                                        { id: 'organic', label: 'Organic', count: organicItems.length, active: 'bg-emerald-600 text-white border-emerald-600' },
                                        { id: 'chemical', label: 'Chemical', count: chemicalItems.length, active: 'bg-indigo-600 text-white border-indigo-600' },
                                        { id: 'prevention', label: 'Prevention', count: preventionItems.length, active: 'bg-amber-500 text-white border-amber-500' },
                                    ];
                                    return (
                                        <div className="bg-white rounded-2xl border border-slate-200 shadow overflow-hidden">
                                            <div className="p-2 bg-slate-50 border-b border-slate-100 grid grid-cols-3 gap-1.5">
                                                {tabs.map(tb => (
                                                    <button
                                                        key={tb.id}
                                                        type="button"
                                                        onClick={() => setTreatTab(tb.id)}
                                                        className={`py-2 px-2 rounded-xl text-[10px] font-black uppercase tracking-wider border transition-all flex items-center justify-center gap-1.5 ${
                                                            treatTab === tb.id ? tb.active : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                                                        }`}
                                                    >
                                                        <span>{tb.label}</span>
                                                        <span className={`px-1.5 py-0.5 rounded-full text-[9px] ${treatTab === tb.id ? 'bg-white/25 text-white' : 'bg-slate-100 text-slate-500'}`}>
                                                            {tb.count}
                                                        </span>
                                                    </button>
                                                ))}
                                            </div>

                                            <div className="p-4 space-y-2.5">
                                                {treatTab === 'organic' && organicItems.map((p, i) => (
                                                    <div key={i} className="flex items-start gap-3 p-3 rounded-xl bg-emerald-50/50 hover:bg-emerald-50 border border-transparent hover:border-emerald-100 transition-all">
                                                        <div className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center font-black text-[10px] shrink-0 mt-0.5">{i + 1}</div>
                                                        <p className="text-slate-700 font-semibold text-xs leading-relaxed">{t(p) || p}</p>
                                                    </div>
                                                ))}

                                                {treatTab === 'chemical' && (
                                                    <div className="space-y-2.5">
                                                        <div className="bg-amber-50 border border-amber-200 rounded-xl p-2.5 flex items-start gap-2 text-amber-800">
                                                            <AlertTriangle size={13} className="shrink-0 mt-0.5 text-amber-600" />
                                                            <p className="text-[10px] font-semibold leading-snug">
                                                                <strong>Safety &amp; Label Notice:</strong> AI does not prescribe verified pesticide dosages. Always confirm approved active ingredients, dosage, and pre-harvest interval on the official product label or with your local <strong>KVK / Agriculture Officer</strong>.
                                                            </p>
                                                        </div>
                                                        {chemicalItems.length > 0 ? chemicalItems.map((p, i) => (
                                                            <div key={i} className="flex items-center justify-between gap-3 p-3 rounded-xl bg-indigo-50/50 hover:bg-indigo-50 border border-transparent hover:border-indigo-100 transition-all group">
                                                                <div className="flex items-center gap-2.5">
                                                                    <Droplets size={14} className="text-indigo-500 shrink-0" />
                                                                    <p className="text-slate-700 font-semibold text-xs leading-relaxed">{t(p) || p}</p>
                                                                </div>
                                                                <Link
                                                                    to="/shops"
                                                                    state={{ searchQuery: String(p).split('(')[0].trim().slice(0, 40) }}
                                                                    className="shrink-0 bg-indigo-100 text-indigo-700 px-2.5 py-1 rounded-lg text-[9px] font-black uppercase tracking-wide group-hover:bg-indigo-600 group-hover:text-white transition-all flex items-center gap-1"
                                                                >
                                                                    Shop <ArrowRight size={10} />
                                                                </Link>
                                                            </div>
                                                        )) : (
                                                            <p className="text-slate-600 text-xs font-semibold p-3 text-center bg-slate-50 rounded-xl border border-slate-100">
                                                                {result.chemical_withheld_reason || 'No chemical treatment recommended without confirmed diagnosis.'}
                                                            </p>
                                                        )}
                                                    </div>
                                                )}

                                                {treatTab === 'prevention' && preventionItems.map((p, i) => (
                                                    <div key={i} className="flex items-start gap-3 p-3 rounded-xl bg-amber-50/50 hover:bg-amber-50 border border-transparent hover:border-amber-100 transition-all">
                                                        <div className="w-5 h-5 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center font-black text-[10px] shrink-0 mt-0.5">{i + 1}</div>
                                                        <p className="text-slate-700 font-semibold text-xs leading-relaxed">{t(p) || p}</p>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    );
                                })()}

                                {/* HEALTHY MESSAGE */}
                                {isHealthy && (
                                    <div className="bg-emerald-50 rounded-2xl border border-emerald-200 p-6 flex items-start gap-4">
                                        <div className="w-12 h-12 bg-emerald-100 rounded-2xl flex items-center justify-center shrink-0">
                                            <CheckCircle size={24} className="text-emerald-600" />
                                        </div>
                                        <div>
                                            <h3 className="font-black text-emerald-800 text-base">Great News! Your plant looks healthy. 🌿</h3>
                                            <p className="text-emerald-700/80 text-xs font-semibold mt-1 leading-relaxed">
                                                No signs of disease detected. Continue regular monitoring and care for best results. Consider preventive spraying during humid seasons.
                                            </p>
                                        </div>
                                    </div>
                                )}

                                {/* VERIFIED SCIENTIFIC REFERENCES & LIMITATIONS */}
                                {result.disease !== 'Not a Crop' && (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        {Array.isArray(result.references) && result.references.length > 0 && (
                                            <div className="bg-white rounded-2xl border border-slate-200 shadow p-4 space-y-2">
                                                <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Scientific References</p>
                                                <ul className="space-y-1.5">
                                                    {result.references.map((ref, i) => (
                                                        <li key={i}>
                                                            <a
                                                                href={ref.url}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="text-xs font-bold text-emerald-700 hover:text-emerald-900 hover:underline flex items-center gap-1.5"
                                                            >
                                                                <ArrowRight size={11} className="shrink-0" />
                                                                <span>{ref.title}</span>
                                                            </a>
                                                        </li>
                                                    ))}
                                                </ul>
                                            </div>
                                        )}

                                        {Array.isArray(result.limitations) && result.limitations.length > 0 && (
                                            <div className="bg-slate-50 rounded-2xl border border-slate-200 p-4 space-y-2">
                                                <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Limitations &amp; Uncertainty</p>
                                                <ul className="space-y-1">
                                                    {result.limitations.map((lim, i) => (
                                                        <li key={i} className="text-[11px] font-semibold text-slate-600 leading-snug">• {lim}</li>
                                                    ))}
                                                </ul>
                                            </div>
                                        )}
                                    </div>
                                )}

                                {/* ACTION BUTTONS */}
                                {result.disease !== 'Not a Crop' && (
                                    <div className="space-y-3">
                                        {!saved ? (
                                            <div className="grid grid-cols-2 gap-3">
                                                <button
                                                    onClick={handleSave}
                                                    className="flex items-center justify-center gap-2 py-3.5 rounded-2xl font-black text-xs uppercase tracking-wider bg-slate-900 text-white hover:bg-emerald-700 transition-all shadow-lg shadow-slate-200 active:scale-95"
                                                >
                                                    <Save size={15} /> Save to History
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={async () => {
                                                        let handoffImage = null;
                                                        if (preview) {
                                                            try {
                                                                handoffImage = await new Promise((resolve) => {
                                                                    const img = new window.Image();
                                                                    img.onload = () => {
                                                                        const maxDim = 800;
                                                                        let { width, height } = img;
                                                                        if (width > maxDim || height > maxDim) {
                                                                            const ratio = Math.min(maxDim / width, maxDim / height);
                                                                            width = Math.round(width * ratio);
                                                                            height = Math.round(height * ratio);
                                                                        }
                                                                        const canvas = document.createElement('canvas');
                                                                        canvas.width = width;
                                                                        canvas.height = height;
                                                                        canvas.getContext('2d')?.drawImage(img, 0, 0, width, height);
                                                                        resolve(canvas.toDataURL('image/jpeg', 0.72));
                                                                    };
                                                                    img.onerror = () => resolve(null);
                                                                    img.src = preview;
                                                                });
                                                            } catch {
                                                                handoffImage = null;
                                                            }
                                                        }
                                                        navigate('/community', {
                                                            state: {
                                                                prefillPost: {
                                                                    type: 'disease',
                                                                    crops: result.crop && result.crop !== 'Detected Plant' && result.crop !== 'Unknown Object'
                                                                        ? [result.crop.split('/')[0].trim()]
                                                                        : [],
                                                                    content: `Hi farmers & experts! My ${result.crop || 'crop'} leaf scan shows "${result.disease}" (${Number.isFinite(result.confidence) ? result.confidence + '% confidence' : 'detected'}). Has anyone treated this successfully? Please share advice.`,
                                                                    imageUrl: handoffImage
                                                                }
                                                            }
                                                        });
                                                    }}
                                                    className="flex items-center justify-center gap-2 py-3.5 rounded-2xl font-black text-xs uppercase tracking-wider border-2 border-slate-200 text-slate-600 hover:bg-blue-50 hover:text-blue-600 hover:border-blue-200 transition-all"
                                                >
                                                    <MessageSquare size={15} /> Ask Experts
                                                </button>
                                            </div>
                                        ) : (
                                            <div className="space-y-3">
                                                <div className="w-full py-3.5 rounded-2xl font-black text-sm flex items-center justify-center gap-2 bg-emerald-500 text-white shadow-lg shadow-emerald-100">
                                                    <CheckCircle size={18} /> Report Saved Successfully!
                                                </div>
                                                <div className="grid grid-cols-2 gap-3">
                                                    <button onClick={resetAll} className="py-3 rounded-2xl font-black text-[10px] uppercase tracking-widest border-2 border-slate-200 text-slate-500 hover:bg-slate-50 flex items-center justify-center gap-1.5">
                                                        <Camera size={13} /> New Scan
                                                    </button>
                                                    <Link to="/dashboard" className="py-3 rounded-2xl font-black text-[10px] uppercase tracking-widest bg-emerald-600 text-white text-center flex items-center justify-center gap-1.5 hover:bg-emerald-700">
                                                        <ChevronRight size={13} /> Dashboard
                                                    </Link>
                                                </div>
                                            </div>
                                        )}

                                        <div className="bg-white rounded-2xl border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-2">
                                            <span className="text-[11px] font-black text-slate-600">
                                                {feedbackState ? 'Thanks! Your feedback helps improve accuracy.' : 'Did this diagnosis look accurate?'}
                                            </span>
                                            <div className="flex items-center gap-2">
                                                <button
                                                    type="button"
                                                    disabled={Boolean(feedbackState)}
                                                    onClick={() => handleFeedback(true)}
                                                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider border transition-all ${
                                                        feedbackState === 'yes' ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100 disabled:opacity-40'
                                                    }`}
                                                >
                                                    <ThumbsUp size={12} /> Yes
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={Boolean(feedbackState)}
                                                    onClick={() => handleFeedback(false)}
                                                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider border transition-all ${
                                                        feedbackState === 'no' ? 'bg-rose-600 text-white border-rose-600' : 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100 disabled:opacity-40'
                                                    }`}
                                                >
                                                    <ThumbsDown size={12} /> No
                                                </button>
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-2 gap-2.5">
                                            <button
                                                type="button"
                                                onClick={handleWhatsAppShare}
                                                className="flex items-center justify-center gap-2 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-wider bg-green-50 text-green-700 border border-green-200 hover:bg-green-600 hover:text-white transition-all"
                                            >
                                                <Share2 size={13} /> WhatsApp Report
                                            </button>
                                            <button
                                                type="button"
                                                onClick={handlePrintReport}
                                                className="flex items-center justify-center gap-2 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-wider bg-slate-50 text-slate-700 border border-slate-200 hover:bg-slate-900 hover:text-white transition-all"
                                            >
                                                <Printer size={13} /> Print / PDF
                                            </button>
                                        </div>

                                        <button onClick={resetAll} className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest text-slate-400 hover:text-slate-600 transition-colors">
                                            <RotateCcw size={11} /> Scan Another Leaf
                                        </button>
                                    </div>
                                )}
                            </motion.div>
                        )}
                    </AnimatePresence>
                </div>
            </div>
        </div>
    );
};

export default Detection;
