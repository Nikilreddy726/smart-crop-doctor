import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MessageCircle, X, Send, Sparkles, Trash2, Bot, User, Mic, MicOff, Volume2, VolumeX } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../services/AuthContext';
import { useLanguage } from '../services/LanguageContext';
import { askCropBot } from '../services/api';

const UI_BY_LANG = {
    en: {
        askAi: 'Ask AI',
        close: 'Close',
        title: 'Crop Doctor AI',
        subtitle: 'Ask anything',
        placeholder: 'Ask any farming question...',
        thinking: 'Thinking',
        clearTitle: 'Clear chat',
        closeTitle: 'Close assistant',
        welcome: 'Hi! I am **Crop Doctor AI**. Ask me anything about crop diseases, fertilizers, weather spraying, mandi prices, government schemes, or how to use this app.',
        error: 'Unable to reach AI Assistant right now. Please check your connection and try again.',
        prompts: [
            'Yellow leaves on tomato — what to do?',
            'Best time to spray pesticide?',
            'PM-KISAN eligibility & apply steps',
            'NPK fertilizer guide for paddy',
        ],
    },
    hi: {
        askAi: 'AI से पूछें',
        close: 'बंद करें',
        title: 'क्रॉप डॉक्टर AI',
        subtitle: 'कुछ भी पूछें',
        placeholder: 'खेती से जुड़ा कोई भी सवाल पूछें...',
        thinking: 'सोच रहा हूँ',
        clearTitle: 'चैट साफ करें',
        closeTitle: 'सहायक बंद करें',
        welcome: 'नमस्ते! मैं **क्रॉप डॉक्टर AI** हूँ। फसल रोग, खाद, मौसम, मंडी भाव, सरकारी योजनाएं या इस ऐप के बारे में कुछ भी पूछें।',
        error: 'अभी AI सहायक से संपर्क नहीं हो पा रहा है। कृपया अपना इंटरनेट जांचें और फिर प्रयास करें।',
        prompts: [
            'टमाटर के पत्ते पीले पड़ रहे हैं — क्या करें?',
            'कीटनाशक छिड़कने का सबसे सही समय?',
            'PM-KISAN पात्रता और आवेदन कैसे करें',
            'धान के लिए NPK खाद की जानकारी',
        ],
    },
    te: {
        askAi: 'AI ని అడగండి',
        close: 'మూసివేయి',
        title: 'క్రాప్ డాక్టర్ AI',
        subtitle: 'ఏదైనా అడగండి',
        placeholder: 'వ్యవసాయానికి సంబంధించిన ఏదైనా ప్రశ్న అడగండి...',
        thinking: 'ఆలోచిస్తున్నాను',
        clearTitle: 'చాట్ క్లియర్ చేయండి',
        closeTitle: 'అసిస్టెంట్ మూసివేయండి',
        welcome: 'నమస్కారం! నేను **క్రాప్ డాక్టర్ AI**ని. పంట వ్యాధులు, ఎరువులు, వాతావరణం, మార్కెట్ ధరలు, ప్రభుత్వ పథకాలు లేదా ఈ యాప్ గురించి ఏదైనా అడగండి.',
        error: 'ప్రస్తుతం AI అసిస్టెంట్ అందుబాటులో లేదు. దయచేసి మీ ఇంటర్నెట్ తనిఖీ చేసి మళ్లీ ప్రయత్నించండి.',
        prompts: [
            'టమోటా ఆకులు పసుపుగా మారుతున్నాయి — ఏం చేయాలి?',
            'పురుగుమందు చల్లడానికి సరైన సమయం?',
            'PM-KISAN అర్హత & దరఖాస్తు విధానం',
            'వరికి NPK ఎరువుల మార్గదర్శిని',
        ],
    },
    kn: {
        askAi: 'AI ಕೇಳಿ',
        close: 'ಮುಚ್ಚಿ',
        title: 'ಕ್ರಾಪ್ ಡಾಕ್ಟರ್ AI',
        subtitle: 'ಏನಾದರೂ ಕೇಳಿ',
        placeholder: 'ಕೃಷಿಗೆ ಸಂಬಂಧಿಸಿದ ಯಾವುದೇ ಪ್ರಶ್ನೆ ಕೇಳಿ...',
        thinking: 'ಆಲೋಚಿಸುತ್ತಿದ್ದೇನೆ',
        clearTitle: 'ಚಾಟ್ ಅಳಿಸಿ',
        closeTitle: 'ಸಹಾಯಕವನ್ನು ಮುಚ್ಚಿ',
        welcome: 'ನಮಸ್ಕಾರ! ನಾನು **ಕ್ರಾಪ್ ಡಾಕ್ಟರ್ AI**. ಬೆಳೆ ರೋಗಗಳು, ಗೊಬ್ಬರಗಳು, ಹವಾಮಾನ, ಮಾರುಕಟ್ಟೆ ಬೆಲೆಗಳು ಅಥವಾ ಸರ್ಕಾರಿ ಯೋಜನೆಗಳ ಬಗ್ಗೆ ಏನಾದರೂ ಕೇಳಿ.',
        error: 'ಪ್ರಸ್ತುತ AI ಸಹಾಯಕವನ್ನು ಸಂಪರ್ಕಿಸಲು ಸಾಧ್ಯವಾಗುತ್ತಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
        prompts: [
            'ಟೊಮೆಟೊ ಎಲೆಗಳು ಹಳದಿಯಾಗಿವೆ — ಏನು ಮಾಡಬೇಕು?',
            'ಕೀಟನಾಶಕ ಸಿಂಪಡಿಸಲು ಉತ್ತಮ ಸಮಯ?',
            'PM-KISAN ಅರ್ಹತೆ ಮತ್ತು ಅರ್ಜಿ ವಿಧಾನ',
            'ಭತ್ತಕ್ಕೆ NPK ಗೊಬ್ಬರ ಮಾರ್ಗದರ್ಶಿ',
        ],
    },
    ta: {
        askAi: 'AI கேள்',
        close: 'மூடு',
        title: 'கிராப் டாக்டர் AI',
        subtitle: 'எதுவும் கேளுங்கள்',
        placeholder: 'விவசாயம் தொடர்பான எந்தக் கேள்வியும் கேளுங்கள்...',
        thinking: 'சிந்திக்கிறேன்',
        clearTitle: 'உரையாடலை அழி',
        closeTitle: 'உதவியாளரை மூடு',
        welcome: 'வணக்கம்! நான் **கிராப் டாக்டர் AI**. பயிர் நோய்கள், உரங்கள், வானிலை, மண்டி விலைகள், அரசு திட்டங்கள் பற்றி எதுவும் கேளுங்கள்.',
        error: 'தற்போது AI உதவியாளரை தொடர்பு கொள்ள முடியவில்லை. மீண்டும் முயற்சிக்கவும்.',
        prompts: [
            'தக்காளி இலைகள் மஞ்சளாகின்றன — என்ன செய்வது?',
            'பூச்சிக்கொல்லி தெளிக்க சிறந்த நேரம்?',
            'PM-KISAN தகுதி & விண்ணப்ப முறை',
            'நெற்பயிருக்கான NPK உர வழிகாட்டி',
        ],
    },
    ml: {
        askAi: 'AI ചോദിക്കൂ',
        close: 'അടയ്ക്കുക',
        title: 'ക്രോപ്പ് ഡോക്ടർ AI',
        subtitle: 'എന്തും ചോദിക്കാം',
        placeholder: 'കൃഷിയുമായി ബന്ധപ്പെട്ട ഏത് ചോദ്യവും ചോദിക്കാം...',
        thinking: 'ചിന്തിക്കുന്നു',
        clearTitle: 'ചാറ്റ് മായ്ക്കുക',
        closeTitle: 'അസിസ്റ്റന്റ് അടയ്ക്കുക',
        welcome: 'നമസ്കാരം! ഞാൻ **ക്രോപ്പ് ഡോക്ടർ AI** ആണ്. വിള രോഗങ്ങൾ, വളങ്ങൾ, കാലാവസ്ഥ, വിപണി വിലകൾ, സർക്കാർ പദ്ധതികൾ എന്നിവയെക്കുറിച്ച് എന്തും ചോദിക്കാം.',
        error: 'ഇപ്പോൾ AI അസിസ്റ്റന്റുമായി ബന്ധപ്പെടാൻ കഴിയുന്നില്ല. ദയവായി വീണ്ടും ശ്രമിക്കുക.',
        prompts: [
            'തക്കാളി ഇലകൾ മഞ്ഞയാകുന്നു — എന്ത് ചെയ്യണം?',
            'കീടനാശിനി തളിക്കാൻ മികച്ച സമയം?',
            'PM-KISAN യോഗ്യതയും അപേക്ഷിക്കുന്ന വിധവും',
            'നെല്ലിനുള്ള NPK വള മാർഗനിർദേശം',
        ],
    },
};

const SPEECH_LANG_MAP = {
    en: 'en-IN',
    hi: 'hi-IN',
    te: 'te-IN',
    kn: 'kn-IN',
    ta: 'ta-IN',
    ml: 'ml-IN',
};

// Safely render simple **bold** and line breaks without dangerouslySetInnerHTML
const MessageText = ({ text }) => {
    const lines = String(text || '').split('\n');
    return (
        <div className="space-y-1">
            {lines.map((line, i) => {
                if (!line.trim()) return <div key={i} className="h-1" />;
                const parts = line.split(/(\*\*[^*]+\*\*)/g);
                return (
                    <p key={i} className="leading-relaxed break-words">
                        {parts.map((part, j) =>
                            part.startsWith('**') && part.endsWith('**') ? (
                                <strong key={j} className="font-extrabold">
                                    {part.slice(2, -2)}
                                </strong>
                            ) : (
                                <span key={j}>{part}</span>
                            )
                        )}
                    </p>
                );
            })}
        </div>
    );
};

const CropChatBot = () => {
    const { user } = useAuth();
    const { lang } = useLanguage();
    const location = useLocation();
    const uid = user?.uid || 'guest';
    const userName = (user?.displayName || user?.email?.split('@')[0] || '').trim();
    const storageKey = `scd_chat_${uid}`;
    const ui = UI_BY_LANG[lang] || UI_BY_LANG.en;

    const [open, setOpen] = useState(false);
    const [input, setInput] = useState('');
    const [sending, setSending] = useState(false);
    const [listening, setListening] = useState(false);
    const [speakingId, setSpeakingId] = useState(null);
    const [messages, setMessages] = useState([]);
    const endRef = useRef(null);
    const recognitionRef = useRef(null);
    const containerRef = useRef(null);

    // Close chat window on click/tap outside or Escape key
    useEffect(() => {
        if (!open) return;
        const handleOutside = (e) => {
            if (containerRef.current && !containerRef.current.contains(e.target)) {
                setOpen(false);
            }
        };
        const handleKey = (e) => {
            if (e.key === 'Escape') setOpen(false);
        };
        document.addEventListener('mousedown', handleOutside);
        document.addEventListener('touchstart', handleOutside);
        document.addEventListener('keydown', handleKey);
        return () => {
            document.removeEventListener('mousedown', handleOutside);
            document.removeEventListener('touchstart', handleOutside);
            document.removeEventListener('keydown', handleKey);
        };
    }, [open]);

    // Load per-user chat history
    useEffect(() => {
        try {
            const raw = localStorage.getItem(storageKey);
            const parsed = raw ? JSON.parse(raw) : [];
            setMessages(Array.isArray(parsed) ? parsed : []);
        } catch {
            setMessages([]);
        }
    }, [storageKey]);

    // Persist per-user chat history
    useEffect(() => {
        try {
            localStorage.setItem(storageKey, JSON.stringify(messages.slice(-30)));
        } catch {
            // ignore quota errors
        }
    }, [messages, storageKey]);

    // Auto-scroll to latest message
    useEffect(() => {
        if (open) {
            setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
        }
    }, [messages, open, sending]);

    const handleSend = async (rawText) => {
        const text = String(rawText ?? input).trim();
        if (!text || sending) return;

        const userMsg = { id: `u_${Date.now()}`, role: 'user', text };
        const nextHistory = [...messages, userMsg];
        setMessages(nextHistory);
        setInput('');
        setSending(true);

        try {
            let lat = null;
            let lon = null;
            let weatherSnapshot = null;
            try {
                const loc = JSON.parse(localStorage.getItem('cached_location') || 'null');
                if (loc && Number.isFinite(Number(loc.lat)) && Number.isFinite(Number(loc.lon))) {
                    lat = Number(loc.lat);
                    lon = Number(loc.lon);
                }
                const fc = JSON.parse(localStorage.getItem('cached_forecast') || 'null');
                if (fc?.current) {
                    weatherSnapshot = {
                        locationName: loc?.city ? [loc.city, loc.region].filter(Boolean).join(', ') : (fc.locationName || null),
                        provider: fc.provider || 'live',
                        current: fc.current,
                        daily: Array.isArray(fc.daily) ? fc.daily.slice(0, 3) : [],
                    };
                }
            } catch { /* ignore */ }

            const res = await askCropBot({
                message: text,
                lang,
                page: location.pathname,
                userName,
                userId: user?.uid || '',
                lat,
                lon,
                weatherSnapshot,
                history: messages.slice(-8).map(m => ({ role: m.role, text: m.text })),
            });
            const botMsg = {
                id: `a_${Date.now()}`,
                role: 'assistant',
                text: res?.reply || ui.error,
            };
            setMessages(prev => [...prev, botMsg]);
        } catch (err) {
            const fallback = err?.response?.data?.reply || ui.error;
            setMessages(prev => [
                ...prev,
                { id: `e_${Date.now()}`, role: 'assistant', text: fallback },
            ]);
        } finally {
            setSending(false);
        }
    };

    const handleClear = () => {
        setMessages([]);
        try { localStorage.removeItem(storageKey); } catch { /* ignore */ }
    };

    const toggleVoice = () => {
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SpeechRecognition) return;

        if (listening && recognitionRef.current) {
            recognitionRef.current.stop();
            setListening(false);
            return;
        }

        try {
            const rec = new SpeechRecognition();
            rec.lang = SPEECH_LANG_MAP[lang] || 'en-IN';
            rec.interimResults = false;
            rec.maxAlternatives = 1;
            rec.onresult = (e) => {
                const spoken = e.results?.[0]?.[0]?.transcript || '';
                if (spoken) setInput(prev => (prev ? `${prev} ${spoken}` : spoken));
            };
            rec.onend = () => setListening(false);
            rec.onerror = () => setListening(false);
            recognitionRef.current = rec;
            setListening(true);
            rec.start();
        } catch {
            setListening(false);
        }
    };

    const toggleSpeak = (id, rawText) => {
        if (typeof window === 'undefined' || !window.speechSynthesis) return;
        if (speakingId === id) {
            window.speechSynthesis.cancel();
            setSpeakingId(null);
            return;
        }
        try {
            window.speechSynthesis.cancel();
            const cleanText = String(rawText || '').replace(/\*\*/g, '').replace(/\n+/g, '. ');
            const utter = new SpeechSynthesisUtterance(cleanText);
            utter.lang = SPEECH_LANG_MAP[lang] || 'en-IN';
            utter.rate = 0.95;
            utter.onend = () => setSpeakingId(null);
            utter.onerror = () => setSpeakingId(null);
            setSpeakingId(id);
            window.speechSynthesis.speak(utter);
        } catch {
            setSpeakingId(null);
        }
    };

    const hasSpeech = typeof window !== 'undefined' && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
    const hasTts = typeof window !== 'undefined' && Boolean(window.speechSynthesis);

    return (
        <div ref={containerRef} translate="no" className="notranslate fixed bottom-5 right-4 sm:right-6 z-[1050] flex flex-col items-end gap-3">
            <AnimatePresence>
                {open && (
                    <motion.div
                        initial={{ opacity: 0, y: 20, scale: 0.92 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 18, scale: 0.93 }}
                        transition={{ type: 'spring', stiffness: 320, damping: 26 }}
                        className="w-[calc(100vw-2rem)] sm:w-[375px] h-[510px] max-h-[calc(100vh-120px)] bg-white rounded-3xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
                    >
                        {/* Header */}
                        <div className="bg-gradient-to-r from-emerald-600 via-green-600 to-teal-600 text-white px-4 py-3.5 flex items-center justify-between gap-2 shrink-0">
                            <div className="flex items-center gap-2.5 min-w-0">
                                <motion.div
                                    animate={{ rotate: [0, 10, -10, 0], scale: [1, 1.06, 1] }}
                                    transition={{ duration: 3.5, repeat: Infinity, ease: 'easeInOut' }}
                                    className="w-9 h-9 rounded-2xl bg-white/20 backdrop-blur-sm flex items-center justify-center shrink-0"
                                >
                                    <Sparkles size={18} className="text-white" />
                                </motion.div>
                                <div className="min-w-0">
                                    <p className="text-sm font-black leading-tight truncate">{ui.title}</p>
                                    <p className="text-[10px] font-bold text-emerald-100 truncate">
                                        {ui.subtitle} · {lang.toUpperCase()}
                                    </p>
                                </div>
                            </div>
                            <div className="flex items-center gap-1">
                                {messages.length > 0 && (
                                    <motion.button
                                        whileHover={{ scale: 1.1 }}
                                        whileTap={{ scale: 0.9 }}
                                        type="button"
                                        onClick={handleClear}
                                        title={ui.clearTitle}
                                        aria-label={ui.clearTitle}
                                        className="p-2 rounded-xl hover:bg-white/15 transition-colors cursor-pointer"
                                    >
                                        <Trash2 size={15} />
                                    </motion.button>
                                )}
                                <motion.button
                                    whileHover={{ rotate: 90, scale: 1.1 }}
                                    whileTap={{ scale: 0.9 }}
                                    type="button"
                                    onClick={() => setOpen(false)}
                                    title={ui.closeTitle}
                                    aria-label={ui.closeTitle}
                                    className="p-2 rounded-xl hover:bg-white/15 transition-colors cursor-pointer"
                                >
                                    <X size={18} />
                                </motion.button>
                            </div>
                        </div>

                        {/* Messages */}
                        <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-slate-50/70">
                            {/* Welcome Bubble */}
                            <motion.div
                                initial={{ opacity: 0, x: -10 }}
                                animate={{ opacity: 1, x: 0 }}
                                transition={{ duration: 0.25 }}
                                className="flex items-start gap-2"
                            >
                                <div className="w-7 h-7 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5">
                                    <Bot size={15} />
                                </div>
                                <div className="bg-white border border-slate-200/80 rounded-2xl rounded-tl-md px-3.5 py-2.5 text-xs text-slate-700 shadow-sm max-w-[85%]">
                                    <MessageText text={userName ? ui.welcome.replace(/^(Hi|नमस्ते|నమస్కారం|ನಮಸ್ಕಾರ|வணக்கம்|നമസ്കാരം)!/, `$1 **${userName}**!`) : ui.welcome} />
                                </div>
                            </motion.div>

                            {/* Quick Suggestions (staggered pop-in when chat is fresh) */}
                            {messages.length === 0 && (
                                <div className="flex flex-wrap gap-1.5 pl-9">
                                    {ui.prompts.map((q, idx) => (
                                        <motion.button
                                            key={`${lang}_${idx}`}
                                            initial={{ opacity: 0, y: 8, scale: 0.95 }}
                                            animate={{ opacity: 1, y: 0, scale: 1 }}
                                            transition={{ delay: 0.08 + idx * 0.05, type: 'spring', stiffness: 320, damping: 24 }}
                                            whileHover={{ scale: 1.03, y: -1 }}
                                            whileTap={{ scale: 0.96 }}
                                            type="button"
                                            onClick={() => handleSend(q)}
                                            className="text-[11px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2.5 py-1.5 rounded-full transition-colors text-left cursor-pointer"
                                        >
                                            {q}
                                        </motion.button>
                                    ))}
                                </div>
                            )}

                            {/* Conversation */}
                            {messages.map(m => {
                                const isUser = m.role === 'user';
                                return (
                                    <motion.div
                                        key={m.id}
                                        initial={{ opacity: 0, y: 10, scale: 0.96 }}
                                        animate={{ opacity: 1, y: 0, scale: 1 }}
                                        transition={{ type: 'spring', stiffness: 360, damping: 26 }}
                                        className={`flex items-start gap-2 ${isUser ? 'justify-end' : ''}`}
                                    >
                                        {!isUser && (
                                            <div className="w-7 h-7 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5">
                                                <Bot size={15} />
                                            </div>
                                        )}
                                        <div
                                            className={`px-3.5 py-2.5 rounded-2xl text-xs shadow-sm max-w-[82%] ${
                                                isUser
                                                    ? 'bg-emerald-600 text-white rounded-tr-md font-medium'
                                                    : 'bg-white border border-slate-200/80 text-slate-700 rounded-tl-md'
                                            }`}
                                        >
                                            <MessageText text={m.text} />
                                            {!isUser && hasTts && (
                                                <button
                                                    type="button"
                                                    onClick={() => toggleSpeak(m.id, m.text)}
                                                    title={speakingId === m.id ? 'Stop reading' : 'Listen aloud'}
                                                    aria-label={speakingId === m.id ? 'Stop reading' : 'Listen aloud'}
                                                    className={`mt-1.5 inline-flex items-center gap-1 text-[10px] font-bold transition-colors cursor-pointer ${
                                                        speakingId === m.id ? 'text-emerald-600' : 'text-slate-400 hover:text-emerald-600'
                                                    }`}
                                                >
                                                    {speakingId === m.id ? <VolumeX size={12} /> : <Volume2 size={12} />}
                                                    <span>{speakingId === m.id ? 'Stop' : 'Listen'}</span>
                                                </button>
                                            )}
                                        </div>
                                        {isUser && (
                                            <div className="w-7 h-7 rounded-xl bg-slate-200 text-slate-600 flex items-center justify-center shrink-0 mt-0.5">
                                                <User size={14} />
                                            </div>
                                        )}
                                    </motion.div>
                                );
                            })}

                            {/* Animated 3-dot typing indicator */}
                            {sending && (
                                <motion.div
                                    initial={{ opacity: 0, y: 6 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    className="flex items-start gap-2"
                                >
                                    <div className="w-7 h-7 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                                        <Bot size={15} />
                                    </div>
                                    <div className="bg-white border border-slate-200/80 rounded-2xl rounded-tl-md px-3.5 py-2.5 text-xs text-slate-500 flex items-center gap-2 shadow-sm">
                                        <span>{ui.thinking}</span>
                                        <span className="inline-flex items-center gap-1">
                                            {[0, 1, 2].map(dot => (
                                                <motion.span
                                                    key={dot}
                                                    animate={{ y: [0, -4, 0], opacity: [0.4, 1, 0.4] }}
                                                    transition={{ duration: 0.75, repeat: Infinity, delay: dot * 0.14 }}
                                                    className="w-1.5 h-1.5 rounded-full bg-emerald-500"
                                                />
                                            ))}
                                        </span>
                                    </div>
                                </motion.div>
                            )}
                            <div ref={endRef} />
                        </div>

                        {/* Input Bar */}
                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                handleSend();
                            }}
                            className="p-2.5 bg-white border-t border-slate-100 flex items-center gap-2 shrink-0"
                        >
                            {hasSpeech && (
                                <motion.button
                                    whileHover={{ scale: 1.08 }}
                                    whileTap={{ scale: 0.92 }}
                                    type="button"
                                    onClick={toggleVoice}
                                    title={listening ? 'Stop listening' : 'Speak your question'}
                                    aria-label={listening ? 'Stop listening' : 'Speak your question'}
                                    className={`p-2.5 rounded-xl transition-colors shrink-0 cursor-pointer ${
                                        listening
                                            ? 'bg-red-500 text-white animate-pulse'
                                            : 'bg-slate-100 text-slate-600 hover:bg-emerald-50 hover:text-emerald-700'
                                    }`}
                                >
                                    {listening ? <MicOff size={16} /> : <Mic size={16} />}
                                </motion.button>
                            )}
                            <input
                                type="text"
                                value={input}
                                onChange={(e) => setInput(e.target.value)}
                                placeholder={ui.placeholder}
                                className="flex-1 min-w-0 bg-slate-100 focus:bg-white border border-transparent focus:border-emerald-400 rounded-xl px-3 py-2.5 text-xs font-semibold text-slate-800 placeholder:text-slate-400 focus:outline-none transition-colors"
                            />
                            <motion.button
                                whileHover={{ scale: 1.08 }}
                                whileTap={{ scale: 0.9 }}
                                type="submit"
                                disabled={sending || !input.trim()}
                                aria-label="Send message"
                                className="p-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white transition-colors shrink-0 cursor-pointer"
                            >
                                <Send size={16} />
                            </motion.button>
                        </form>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Compact Floating Launcher Button with Subtle Shimmer */}
            <motion.button
                type="button"
                onClick={() => setOpen(o => !o)}
                initial={{ opacity: 0, y: 14, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ type: 'spring', stiffness: 320, damping: 24 }}
                whileHover={{ scale: 1.06, y: -2, boxShadow: '0 12px 28px -6px rgba(5, 150, 105, 0.45)' }}
                whileTap={{ scale: 0.94 }}
                aria-label="Open Crop Doctor AI Assistant"
                className="group relative overflow-hidden flex items-center gap-2 bg-gradient-to-r from-emerald-600 to-teal-600 text-white px-4 py-3 rounded-full shadow-lg shadow-emerald-600/25 border border-white/25 cursor-pointer"
            >
                {/* Smooth periodic shine sweep */}
                {!open && (
                    <motion.span
                        aria-hidden="true"
                        initial={{ x: '-120%' }}
                        animate={{ x: '220%' }}
                        transition={{ duration: 1.6, repeat: Infinity, repeatDelay: 3.5, ease: 'easeInOut' }}
                        className="pointer-events-none absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/30 to-transparent skew-x-[-20deg]"
                    />
                )}
                <motion.span
                    className="relative z-10 inline-flex"
                    whileHover={{ rotate: 12 }}
                    transition={{ type: 'spring', stiffness: 400, damping: 18 }}
                >
                    {open ? <X size={18} /> : <MessageCircle size={18} />}
                </motion.span>
                <span className="relative z-10 text-xs font-extrabold tracking-wide hidden sm:inline whitespace-nowrap">
                    {open ? ui.close : ui.askAi}
                </span>
            </motion.button>
        </div>
    );
};

export default CropChatBot;
