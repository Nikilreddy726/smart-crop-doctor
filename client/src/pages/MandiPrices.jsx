import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import {
    Search, Filter, MapPin, RefreshCw, Loader2, Star, Bell, BellRing,
    BarChart3, Share2, Calculator, ArrowUpDown, RotateCcw, Radio,
    Database, CheckCircle2, Layers, ChevronDown
} from 'lucide-react';
import {
    Chart as ChartJS,
    CategoryScale,
    LinearScale,
    BarElement,
    Tooltip,
    Legend,
} from 'chart.js';
import { Bar } from 'react-chartjs-2';
import { useLanguage } from '../services/LanguageContext';
import { useAuth } from '../services/AuthContext';
import { getMandiPrices } from '../services/api';
import CustomDropdown from '../components/CustomDropdown';

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend);

const FRONTEND_MANDI_FALLBACK = [
    { commodity: 'Paddy', market: 'Kurnool', state: 'Andhra Pradesh', modal_price: 2183, min_price: 2050, max_price: 2250, source: 'reference' },
    { commodity: 'Chilli (Dry)', market: 'Guntur', state: 'Andhra Pradesh', modal_price: 12500, min_price: 11000, max_price: 14000, source: 'reference' },
    { commodity: 'Tobacco', market: 'Chirala', state: 'Andhra Pradesh', modal_price: 22000, min_price: 20000, max_price: 25000, source: 'reference' },
    { commodity: 'Groundnut', market: 'Nandyal', state: 'Andhra Pradesh', modal_price: 5800, min_price: 5500, max_price: 6200, source: 'reference' },
    { commodity: 'Cotton', market: 'Adoni', state: 'Andhra Pradesh', modal_price: 6500, min_price: 6200, max_price: 7000, source: 'reference' },
    { commodity: 'Tomato', market: 'Madanapalle', state: 'Andhra Pradesh', modal_price: 2800, min_price: 1500, max_price: 4500, source: 'reference' },
    { commodity: 'Banana', market: 'Rajam', state: 'Andhra Pradesh', modal_price: 1800, min_price: 1400, max_price: 2200, source: 'reference' },
    { commodity: 'Turmeric', market: 'Duggirala', state: 'Andhra Pradesh', modal_price: 9200, min_price: 8500, max_price: 10200, source: 'reference' },
    { commodity: 'Rice', market: 'Itanagar', state: 'Arunachal Pradesh', modal_price: 3200, min_price: 2800, max_price: 3500, source: 'reference' },
    { commodity: 'Orange', market: 'Pasighat', state: 'Arunachal Pradesh', modal_price: 4500, min_price: 4000, max_price: 5000, source: 'reference' },
    { commodity: 'Ginger', market: 'Bomdila', state: 'Arunachal Pradesh', modal_price: 7500, min_price: 6500, max_price: 8500, source: 'reference' },
    { commodity: 'Maize', market: 'Ziro', state: 'Arunachal Pradesh', modal_price: 2100, min_price: 1900, max_price: 2400, source: 'reference' },
    { commodity: 'Tea', market: 'Jorhat', state: 'Assam', modal_price: 45000, min_price: 38000, max_price: 55000, source: 'reference' },
    { commodity: 'Rice', market: 'Guwahati', state: 'Assam', modal_price: 2400, min_price: 2200, max_price: 2600, source: 'reference' },
    { commodity: 'Jute', market: 'Dhubri', state: 'Assam', modal_price: 5200, min_price: 4800, max_price: 5800, source: 'reference' },
    { commodity: 'Mustard', market: 'Nagaon', state: 'Assam', modal_price: 5500, min_price: 5100, max_price: 6000, source: 'reference' },
    { commodity: 'Banana', market: 'Kamrup', state: 'Assam', modal_price: 1600, min_price: 1200, max_price: 2000, source: 'reference' },
    { commodity: 'Wheat', market: 'Patna', state: 'Bihar', modal_price: 2175, min_price: 2100, max_price: 2250, source: 'reference' },
    { commodity: 'Maize', market: 'Muzaffarpur', state: 'Bihar', modal_price: 2050, min_price: 1900, max_price: 2200, source: 'reference' },
    { commodity: 'Makhana', market: 'Darbhanga', state: 'Bihar', modal_price: 60000, min_price: 50000, max_price: 72000, source: 'reference' },
    { commodity: 'Lichi', market: 'Muzaffarpur', state: 'Bihar', modal_price: 8000, min_price: 6000, max_price: 10000, source: 'reference' },
    { commodity: 'Potato', market: 'Arrah', state: 'Bihar', modal_price: 1150, min_price: 950, max_price: 1350, source: 'reference' },
    { commodity: 'Onion', market: 'Hajipur', state: 'Bihar', modal_price: 1800, min_price: 1500, max_price: 2200, source: 'reference' },
    { commodity: 'Paddy', market: 'Raipur', state: 'Chhattisgarh', modal_price: 2183, min_price: 2050, max_price: 2250, source: 'reference' },
    { commodity: 'Wheat', market: 'Bilaspur', state: 'Chhattisgarh', modal_price: 2150, min_price: 2050, max_price: 2250, source: 'reference' },
    { commodity: 'Soyabean', market: 'Rajnandgaon', state: 'Chhattisgarh', modal_price: 4400, min_price: 4100, max_price: 4750, source: 'reference' },
    { commodity: 'Maize', market: 'Bastar', state: 'Chhattisgarh', modal_price: 2050, min_price: 1900, max_price: 2200, source: 'reference' },
    { commodity: 'Minor Millets', market: 'Jagdalpur', state: 'Chhattisgarh', modal_price: 3500, min_price: 3200, max_price: 3800, source: 'reference' },
    { commodity: 'Cashew', market: 'Panaji', state: 'Goa', modal_price: 75000, min_price: 70000, max_price: 82000, source: 'reference' },
    { commodity: 'Coconut', market: 'Mapusa', state: 'Goa', modal_price: 3200, min_price: 2800, max_price: 3600, source: 'reference' },
    { commodity: 'Rice', market: 'Margao', state: 'Goa', modal_price: 3000, min_price: 2700, max_price: 3300, source: 'reference' },
    { commodity: 'Turmeric', market: 'Ponda', state: 'Goa', modal_price: 9500, min_price: 8800, max_price: 10500, source: 'reference' },
    { commodity: 'Groundnut', market: 'Rajkot', state: 'Gujarat', modal_price: 6100, min_price: 5800, max_price: 6500, source: 'reference' },
    { commodity: 'Cotton', market: 'Surendranagar', state: 'Gujarat', modal_price: 7000, min_price: 6600, max_price: 7400, source: 'reference' },
    { commodity: 'Cumin', market: 'Unjha', state: 'Gujarat', modal_price: 26000, min_price: 23000, max_price: 30000, source: 'reference' },
    { commodity: 'Castor', market: 'Mehsana', state: 'Gujarat', modal_price: 6200, min_price: 5900, max_price: 6600, source: 'reference' },
    { commodity: 'Wheat', market: 'Ahmedabad', state: 'Gujarat', modal_price: 2200, min_price: 2100, max_price: 2350, source: 'reference' },
    { commodity: 'Banana', market: 'Anand', state: 'Gujarat', modal_price: 1800, min_price: 1400, max_price: 2200, source: 'reference' },
    { commodity: 'Potato', market: 'Deesa', state: 'Gujarat', modal_price: 1300, min_price: 1100, max_price: 1600, source: 'reference' },
    { commodity: 'Onion', market: 'Mahuva', state: 'Gujarat', modal_price: 1700, min_price: 1400, max_price: 2100, source: 'reference' },
    { commodity: 'Wheat', market: 'Karnal', state: 'Haryana', modal_price: 2275, min_price: 2200, max_price: 2400, source: 'reference' },
    { commodity: 'Paddy', market: 'Kurukshetra', state: 'Haryana', modal_price: 2183, min_price: 2100, max_price: 2250, source: 'reference' },
    { commodity: 'Mustard', market: 'Hisar', state: 'Haryana', modal_price: 5650, min_price: 5300, max_price: 6000, source: 'reference' },
    { commodity: 'Bajra', market: 'Bhiwani', state: 'Haryana', modal_price: 2350, min_price: 2200, max_price: 2500, source: 'reference' },
    { commodity: 'Sugarcane', market: 'Panipat', state: 'Haryana', modal_price: 380, min_price: 360, max_price: 400, source: 'reference' },
    { commodity: 'Cotton', market: 'Sirsa', state: 'Haryana', modal_price: 6800, min_price: 6500, max_price: 7200, source: 'reference' },
    { commodity: 'Apple', market: 'Shimla', state: 'Himachal Pradesh', modal_price: 9000, min_price: 7500, max_price: 12000, source: 'reference' },
    { commodity: 'Potato', market: 'Kullu', state: 'Himachal Pradesh', modal_price: 1500, min_price: 1200, max_price: 1900, source: 'reference' },
    { commodity: 'Tomato', market: 'Solan', state: 'Himachal Pradesh', modal_price: 3500, min_price: 2500, max_price: 4800, source: 'reference' },
    { commodity: 'Ginger', market: 'Mandi', state: 'Himachal Pradesh', modal_price: 7500, min_price: 6500, max_price: 8500, source: 'reference' },
    { commodity: 'Wheat', market: 'Kangra', state: 'Himachal Pradesh', modal_price: 2200, min_price: 2100, max_price: 2350, source: 'reference' },
    { commodity: 'Rice', market: 'Ranchi', state: 'Jharkhand', modal_price: 2400, min_price: 2200, max_price: 2600, source: 'reference' },
    { commodity: 'Maize', market: 'Dhanbad', state: 'Jharkhand', modal_price: 2100, min_price: 1900, max_price: 2300, source: 'reference' },
    { commodity: 'Tomato', market: 'Hazaribagh', state: 'Jharkhand', modal_price: 3200, min_price: 2500, max_price: 4000, source: 'reference' },
    { commodity: 'Potato', market: 'Bokaro', state: 'Jharkhand', modal_price: 1300, min_price: 1100, max_price: 1600, source: 'reference' },
    { commodity: 'Cauliflower', market: 'Deoghar', state: 'Jharkhand', modal_price: 2200, min_price: 1800, max_price: 2600, source: 'reference' },
    { commodity: 'Arecanut', market: 'Shivamogga', state: 'Karnataka', modal_price: 48000, min_price: 42000, max_price: 55000, source: 'reference' },
    { commodity: 'Coffee (Arabica)', market: 'Chikkamagaluru', state: 'Karnataka', modal_price: 28000, min_price: 25000, max_price: 32000, source: 'reference' },
    { commodity: 'Tomato', market: 'Kolar', state: 'Karnataka', modal_price: 3200, min_price: 1800, max_price: 5000, source: 'reference' },
    { commodity: 'Ragi', market: 'Tumkur', state: 'Karnataka', modal_price: 3800, min_price: 3500, max_price: 4100, source: 'reference' },
    { commodity: 'Paddy', market: 'Mandya', state: 'Karnataka', modal_price: 2183, min_price: 2050, max_price: 2300, source: 'reference' },
    { commodity: 'Sunflower', market: 'Bellary', state: 'Karnataka', modal_price: 6400, min_price: 6100, max_price: 6800, source: 'reference' },
    { commodity: 'Onion', market: 'Hubli', state: 'Karnataka', modal_price: 1600, min_price: 1200, max_price: 2100, source: 'reference' },
    { commodity: 'Maize', market: 'Davangere', state: 'Karnataka', modal_price: 2100, min_price: 1900, max_price: 2300, source: 'reference' },
    { commodity: 'Rubber', market: 'Kottayam', state: 'Kerala', modal_price: 17000, min_price: 15500, max_price: 18500, source: 'reference' },
    { commodity: 'Coconut', market: 'Thrissur', state: 'Kerala', modal_price: 3500, min_price: 3000, max_price: 4000, source: 'reference' },
    { commodity: 'Black Pepper', market: 'Wayanad', state: 'Kerala', modal_price: 55000, min_price: 50000, max_price: 62000, source: 'reference' },
    { commodity: 'Cardamom', market: 'Idukki', state: 'Kerala', modal_price: 160000, min_price: 145000, max_price: 180000, source: 'reference' },
    { commodity: 'Banana', market: 'Ernakulam', state: 'Kerala', modal_price: 2200, min_price: 1800, max_price: 2600, source: 'reference' },
    { commodity: 'Ginger', market: 'Kozhikode', state: 'Kerala', modal_price: 8500, min_price: 7500, max_price: 9500, source: 'reference' },
    { commodity: 'Cashew', market: 'Kollam', state: 'Kerala', modal_price: 72000, min_price: 68000, max_price: 78000, source: 'reference' },
    { commodity: 'Tapioca', market: 'Palakkad', state: 'Kerala', modal_price: 1100, min_price: 900, max_price: 1350, source: 'reference' },
    { commodity: 'Soyabean', market: 'Indore', state: 'Madhya Pradesh', modal_price: 4500, min_price: 4300, max_price: 4800, source: 'reference' },
    { commodity: 'Wheat', market: 'Bhopal', state: 'Madhya Pradesh', modal_price: 2200, min_price: 2100, max_price: 2350, source: 'reference' },
    { commodity: 'Garlic', market: 'Mandsaur', state: 'Madhya Pradesh', modal_price: 9000, min_price: 7500, max_price: 11000, source: 'reference' },
    { commodity: 'Paddy', market: 'Jabalpur', state: 'Madhya Pradesh', modal_price: 2183, min_price: 2050, max_price: 2270, source: 'reference' },
    { commodity: 'Chickpea', market: 'Vidisha', state: 'Madhya Pradesh', modal_price: 5600, min_price: 5300, max_price: 5950, source: 'reference' },
    { commodity: 'Mustard', market: 'Morena', state: 'Madhya Pradesh', modal_price: 5600, min_price: 5300, max_price: 6000, source: 'reference' },
    { commodity: 'Cotton', market: 'Burhanpur', state: 'Madhya Pradesh', modal_price: 6700, min_price: 6400, max_price: 7100, source: 'reference' },
    { commodity: 'Onion', market: 'Ujjain', state: 'Madhya Pradesh', modal_price: 1700, min_price: 1400, max_price: 2100, source: 'reference' },
    { commodity: 'Onion', market: 'Lasalgaon', state: 'Maharashtra', modal_price: 1800, min_price: 1400, max_price: 2400, source: 'reference' },
    { commodity: 'Grapes', market: 'Nasik', state: 'Maharashtra', modal_price: 5000, min_price: 4000, max_price: 6500, source: 'reference' },
    { commodity: 'Orange', market: 'Nagpur', state: 'Maharashtra', modal_price: 3500, min_price: 2800, max_price: 4500, source: 'reference' },
    { commodity: 'Pomegranate', market: 'Solapur', state: 'Maharashtra', modal_price: 7000, min_price: 5500, max_price: 9000, source: 'reference' },
    { commodity: 'Cotton', market: 'Yavatmal', state: 'Maharashtra', modal_price: 6800, min_price: 6400, max_price: 7200, source: 'reference' },
    { commodity: 'Soyabean', market: 'Latur', state: 'Maharashtra', modal_price: 4500, min_price: 4200, max_price: 4850, source: 'reference' },
    { commodity: 'Sugarcane', market: 'Kolhapur', state: 'Maharashtra', modal_price: 360, min_price: 340, max_price: 390, source: 'reference' },
    { commodity: 'Banana', market: 'Jalgaon', state: 'Maharashtra', modal_price: 2000, min_price: 1500, max_price: 2600, source: 'reference' },
    { commodity: 'Turmeric', market: 'Sangli', state: 'Maharashtra', modal_price: 9500, min_price: 8500, max_price: 11000, source: 'reference' },
    { commodity: 'Rice', market: 'Imphal', state: 'Manipur', modal_price: 3200, min_price: 2900, max_price: 3600, source: 'reference' },
    { commodity: 'Ginger', market: 'Churachandpur', state: 'Manipur', modal_price: 7500, min_price: 6500, max_price: 8500, source: 'reference' },
    { commodity: 'Black Pepper', market: 'Thoubal', state: 'Manipur', modal_price: 50000, min_price: 45000, max_price: 58000, source: 'reference' },
    { commodity: 'Potato', market: 'Shillong', state: 'Meghalaya', modal_price: 1800, min_price: 1500, max_price: 2200, source: 'reference' },
    { commodity: 'Ginger', market: 'Nongpoh', state: 'Meghalaya', modal_price: 7000, min_price: 6000, max_price: 8000, source: 'reference' },
    { commodity: 'Turmeric', market: 'Jowai', state: 'Meghalaya', modal_price: 9000, min_price: 8000, max_price: 10500, source: 'reference' },
    { commodity: 'Orange', market: 'Tura', state: 'Meghalaya', modal_price: 5000, min_price: 4200, max_price: 6000, source: 'reference' },
    { commodity: 'Ginger', market: 'Aizawl', state: 'Mizoram', modal_price: 7200, min_price: 6200, max_price: 8200, source: 'reference' },
    { commodity: 'Rice', market: 'Lunglei', state: 'Mizoram', modal_price: 3300, min_price: 3000, max_price: 3700, source: 'reference' },
    { commodity: 'Passion Fruit', market: 'Champhai', state: 'Mizoram', modal_price: 6000, min_price: 5000, max_price: 7000, source: 'reference' },
    { commodity: 'Rice', market: 'Kohima', state: 'Nagaland', modal_price: 3500, min_price: 3200, max_price: 3900, source: 'reference' },
    { commodity: 'Potato', market: 'Dimapur', state: 'Nagaland', modal_price: 2000, min_price: 1700, max_price: 2400, source: 'reference' },
    { commodity: 'Ginger', market: 'Mokokchung', state: 'Nagaland', modal_price: 7500, min_price: 6500, max_price: 8500, source: 'reference' },
    { commodity: 'Paddy', market: 'Cuttack', state: 'Odisha', modal_price: 2183, min_price: 2050, max_price: 2250, source: 'reference' },
    { commodity: 'Turmeric', market: 'Kandhamal', state: 'Odisha', modal_price: 8500, min_price: 7800, max_price: 9500, source: 'reference' },
    { commodity: 'Groundnut', market: 'Bolangir', state: 'Odisha', modal_price: 5800, min_price: 5500, max_price: 6200, source: 'reference' },
    { commodity: 'Tomato', market: 'Bhubaneswar', state: 'Odisha', modal_price: 3000, min_price: 2000, max_price: 4000, source: 'reference' },
    { commodity: 'Cashew', market: 'Rayagada', state: 'Odisha', modal_price: 68000, min_price: 62000, max_price: 75000, source: 'reference' },
    { commodity: 'Wheat', market: 'Khanna', state: 'Punjab', modal_price: 2275, min_price: 2200, max_price: 2400, source: 'reference' },
    { commodity: 'Paddy', market: 'Amritsar', state: 'Punjab', modal_price: 2183, min_price: 2100, max_price: 2280, source: 'reference' },
    { commodity: 'Maize', market: 'Hoshiarpur', state: 'Punjab', modal_price: 2150, min_price: 2000, max_price: 2300, source: 'reference' },
    { commodity: 'Potato', market: 'Jalandhar', state: 'Punjab', modal_price: 1300, min_price: 1100, max_price: 1600, source: 'reference' },
    { commodity: 'Cotton', market: 'Bathinda', state: 'Punjab', modal_price: 6700, min_price: 6400, max_price: 7100, source: 'reference' },
    { commodity: 'Mustard', market: 'Ludhiana', state: 'Punjab', modal_price: 5500, min_price: 5200, max_price: 5900, source: 'reference' },
    { commodity: 'Mustard', market: 'Jaipur', state: 'Rajasthan', modal_price: 5650, min_price: 5350, max_price: 6050, source: 'reference' },
    { commodity: 'Coriander', market: 'Ramganj Mandi', state: 'Rajasthan', modal_price: 8000, min_price: 7200, max_price: 9200, source: 'reference' },
    { commodity: 'Chickpea', market: 'Bikaner', state: 'Rajasthan', modal_price: 5600, min_price: 5300, max_price: 5950, source: 'reference' },
    { commodity: 'Wheat', market: 'Kota', state: 'Rajasthan', modal_price: 2200, min_price: 2100, max_price: 2350, source: 'reference' },
    { commodity: 'Bajra', market: 'Jodhpur', state: 'Rajasthan', modal_price: 2350, min_price: 2200, max_price: 2500, source: 'reference' },
    { commodity: 'Fenugreek', market: 'Nagaur', state: 'Rajasthan', modal_price: 6500, min_price: 6000, max_price: 7200, source: 'reference' },
    { commodity: 'Garlic', market: 'Kota', state: 'Rajasthan', modal_price: 9000, min_price: 7500, max_price: 11000, source: 'reference' },
    { commodity: 'Moong', market: 'Bharatpur', state: 'Rajasthan', modal_price: 8500, min_price: 8000, max_price: 9200, source: 'reference' },
    { commodity: 'Cardamom', market: 'Gangtok', state: 'Sikkim', modal_price: 140000, min_price: 120000, max_price: 160000, source: 'reference' },
    { commodity: 'Ginger', market: 'Namchi', state: 'Sikkim', modal_price: 8000, min_price: 7000, max_price: 9200, source: 'reference' },
    { commodity: 'Orange', market: 'Jorethang', state: 'Sikkim', modal_price: 5000, min_price: 4200, max_price: 6000, source: 'reference' },
    { commodity: 'Coconut', market: 'Pollachi', state: 'Tamil Nadu', modal_price: 3500, min_price: 3000, max_price: 4100, source: 'reference' },
    { commodity: 'Banana', market: 'Trichy', state: 'Tamil Nadu', modal_price: 2200, min_price: 1800, max_price: 2700, source: 'reference' },
    { commodity: 'Paddy', market: 'Thanjavur', state: 'Tamil Nadu', modal_price: 2183, min_price: 2050, max_price: 2280, source: 'reference' },
    { commodity: 'Tomato', market: 'Coimbatore', state: 'Tamil Nadu', modal_price: 3500, min_price: 2000, max_price: 5000, source: 'reference' },
    { commodity: 'Tapioca', market: 'Salem', state: 'Tamil Nadu', modal_price: 1100, min_price: 900, max_price: 1400, source: 'reference' },
    { commodity: 'Mango', market: 'Krishnagiri', state: 'Tamil Nadu', modal_price: 5500, min_price: 4000, max_price: 7500, source: 'reference' },
    { commodity: 'Turmeric', market: 'Erode', state: 'Tamil Nadu', modal_price: 9200, min_price: 8500, max_price: 10500, source: 'reference' },
    { commodity: 'Sugarcane', market: 'Vellore', state: 'Tamil Nadu', modal_price: 350, min_price: 330, max_price: 380, source: 'reference' },
    { commodity: 'Paddy', market: 'Warangal', state: 'Telangana', modal_price: 2183, min_price: 2050, max_price: 2250, source: 'reference' },
    { commodity: 'Cotton', market: 'Adilabad', state: 'Telangana', modal_price: 6800, min_price: 6400, max_price: 7200, source: 'reference' },
    { commodity: 'Turmeric', market: 'Nizamabad', state: 'Telangana', modal_price: 8500, min_price: 7800, max_price: 9500, source: 'reference' },
    { commodity: 'Maize', market: 'Karimnagar', state: 'Telangana', modal_price: 2100, min_price: 1950, max_price: 2300, source: 'reference' },
    { commodity: 'Chilli (Dry)', market: 'Khammam', state: 'Telangana', modal_price: 11500, min_price: 10000, max_price: 13500, source: 'reference' },
    { commodity: 'Groundnut', market: 'Mahbubnagar', state: 'Telangana', modal_price: 5800, min_price: 5500, max_price: 6200, source: 'reference' },
    { commodity: 'Rice', market: 'Agartala', state: 'Tripura', modal_price: 2800, min_price: 2500, max_price: 3100, source: 'reference' },
    { commodity: 'Pineapple', market: 'Udaipur', state: 'Tripura', modal_price: 2500, min_price: 2000, max_price: 3200, source: 'reference' },
    { commodity: 'Jackfruit', market: 'Dharmanagar', state: 'Tripura', modal_price: 1500, min_price: 1100, max_price: 2000, source: 'reference' },
    { commodity: 'Rubber', market: 'Khowai', state: 'Tripura', modal_price: 15000, min_price: 13500, max_price: 17000, source: 'reference' },
    { commodity: 'Wheat', market: 'Agra', state: 'Uttar Pradesh', modal_price: 2175, min_price: 2100, max_price: 2280, source: 'reference' },
    { commodity: 'Sugarcane', market: 'Muzaffarnagar', state: 'Uttar Pradesh', modal_price: 380, min_price: 360, max_price: 400, source: 'reference' },
    { commodity: 'Potato', market: 'Aligarh', state: 'Uttar Pradesh', modal_price: 1200, min_price: 1000, max_price: 1500, source: 'reference' },
    { commodity: 'Menthol Mint', market: 'Barabanki', state: 'Uttar Pradesh', modal_price: 1800, min_price: 1600, max_price: 2100, source: 'reference' },
    { commodity: 'Onion', market: 'Hathras', state: 'Uttar Pradesh', modal_price: 1700, min_price: 1400, max_price: 2100, source: 'reference' },
    { commodity: 'Paddy', market: 'Lucknow', state: 'Uttar Pradesh', modal_price: 2183, min_price: 2050, max_price: 2270, source: 'reference' },
    { commodity: 'Mustard', market: 'Mathura', state: 'Uttar Pradesh', modal_price: 5600, min_price: 5300, max_price: 6000, source: 'reference' },
    { commodity: 'Maize', market: 'Gorakhpur', state: 'Uttar Pradesh', modal_price: 2050, min_price: 1900, max_price: 2200, source: 'reference' },
    { commodity: 'Wheat', market: 'Haridwar', state: 'Uttarakhand', modal_price: 2200, min_price: 2100, max_price: 2350, source: 'reference' },
    { commodity: 'Apple', market: 'Uttarkashi', state: 'Uttarakhand', modal_price: 8500, min_price: 7000, max_price: 11000, source: 'reference' },
    { commodity: 'Mandarin', market: 'Almora', state: 'Uttarakhand', modal_price: 4000, min_price: 3200, max_price: 5000, source: 'reference' },
    { commodity: 'Potato', market: 'Dehradun', state: 'Uttarakhand', modal_price: 1400, min_price: 1200, max_price: 1700, source: 'reference' },
    { commodity: 'Linseed', market: 'Pithoragarh', state: 'Uttarakhand', modal_price: 5000, min_price: 4500, max_price: 5500, source: 'reference' },
    { commodity: 'Jute', market: 'Murshidabad', state: 'West Bengal', modal_price: 5500, min_price: 5000, max_price: 6200, source: 'reference' },
    { commodity: 'Rice', market: 'Bardhaman', state: 'West Bengal', modal_price: 2400, min_price: 2200, max_price: 2600, source: 'reference' },
    { commodity: 'Potato', market: 'Hooghly', state: 'West Bengal', modal_price: 1200, min_price: 1000, max_price: 1500, source: 'reference' },
    { commodity: 'Banana', market: 'Nadia', state: 'West Bengal', modal_price: 1800, min_price: 1400, max_price: 2300, source: 'reference' },
    { commodity: 'Tomato', market: 'North 24 Parganas', state: 'West Bengal', modal_price: 3200, min_price: 2200, max_price: 4500, source: 'reference' },
    { commodity: 'Mustard', market: 'Birbhum', state: 'West Bengal', modal_price: 5600, min_price: 5200, max_price: 6100, source: 'reference' },
    { commodity: 'Saffron', market: 'Pampore', state: 'Jammu and Kashmir', modal_price: 280000, min_price: 220000, max_price: 350000, source: 'reference' },
    { commodity: 'Apple', market: 'Shopian', state: 'Jammu and Kashmir', modal_price: 10000, min_price: 8000, max_price: 13000, source: 'reference' },
    { commodity: 'Walnut', market: 'Anantnag', state: 'Jammu and Kashmir', modal_price: 22000, min_price: 18000, max_price: 28000, source: 'reference' },
    { commodity: 'Cherry', market: 'Srinagar', state: 'Jammu and Kashmir', modal_price: 15000, min_price: 12000, max_price: 20000, source: 'reference' },
    { commodity: 'Pear', market: 'Sopore', state: 'Jammu and Kashmir', modal_price: 4500, min_price: 3800, max_price: 5500, source: 'reference' },
    { commodity: 'Pear', market: 'Kinnaur', state: 'Himachal Pradesh', modal_price: 4500, min_price: 3800, max_price: 5500, source: 'reference' },
    { commodity: 'Apricot', market: 'Leh', state: 'Ladakh', modal_price: 12000, min_price: 10000, max_price: 15000, source: 'reference' },
    { commodity: 'Sea Buckthorn', market: 'Kargil', state: 'Ladakh', modal_price: 8000, min_price: 6500, max_price: 9500, source: 'reference' }
];

const PAGE_SIZE = 24;

    const SORT_OPTIONS = [
    { value: 'live', label: 'Live First' },
    { value: 'highest', label: 'Highest Price' },
    { value: 'lowest', label: 'Lowest Price' },
    { value: 'alpha', label: 'Alphabetical (A–Z)' },
];

const UNIT_OPTIONS = [
    { id: 'bag', label: 'Default Bag' },
    { id: 'quintal', label: 'Quintal (100 kg)' },
    { id: 'kg', label: 'Per 1 kg' },
];

const getCropBagWeight = (name = '') => {
    const lower = name.toLowerCase();
    if (lower.includes('sugarcane')) return 1000;
    const fiftyKgCrops = [
        'tomato', 'brinjal', 'cabbage', 'cauliflower', 'chilli', 'okra', 'lady finger',
        'mango', 'orange', 'papaya', 'pineapple',
        'ginger', 'pepper', 'arecanut'
    ];
    if (fiftyKgCrops.some(c => lower.includes(c))) return 50;
    if (lower.includes('apple') || lower.includes('grapes')) return 20;
    if (lower.includes('cardamom')) return 10;
    return 100;
};

const getUnitWeight = (commodity, unitMode) => {
    if (unitMode === 'quintal') return 100;
    if (unitMode === 'kg') return 1;
    return getCropBagWeight(commodity);
};

const convertPrice = (pricePerQuintal, weightKg) => {
    const val = (Number(pricePerQuintal) || 0) / 100 * weightKg;
    if (weightKg === 1) return Number(val.toFixed(1));
    return Math.round(val);
};

const formatRupee = (num, unitMode) => {
    if (!Number.isFinite(num)) return '₹0';
    return `₹${num.toLocaleString('en-IN', { maximumFractionDigits: unitMode === 'kg' ? 1 : 0 })}`;
};

const makeItemKey = (item) => `${item.commodity}__${item.market}__${item.state}`;

const getPricePosition = (item) => {
    const min = Number(item.min_price) || 0;
    const max = Number(item.max_price) || 0;
    const modal = Number(item.modal_price) || 0;
    const span = max - min;
    if (span <= 0) {
        return { pct: 50, label: 'Mid Range', badgeCls: 'bg-slate-100 text-slate-600', barCls: 'bg-slate-500' };
    }
    const pct = Math.max(0, Math.min(100, Math.round(((modal - min) / span) * 100)));
    if (pct >= 67) {
        return { pct, label: 'Near High', badgeCls: 'bg-emerald-50 text-emerald-700 border border-emerald-200', barCls: 'bg-emerald-500' };
    }
    if (pct <= 33) {
        return { pct, label: 'Near Low', badgeCls: 'bg-amber-50 text-amber-700 border border-amber-200', barCls: 'bg-amber-500' };
    }
    return { pct, label: 'Mid Range', badgeCls: 'bg-sky-50 text-sky-700 border border-sky-200', barCls: 'bg-sky-500' };
};

const formatTimeLabel = (isoOrDate = new Date()) =>
    new Date(isoOrDate).toLocaleString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });

const ClockIcon = () => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10" />
        <polyline points="12 6 12 12 16 14" />
    </svg>
);

const MandiPrices = () => {
    const { t } = useLanguage();
    const { user } = useAuth();
    const navigate = useNavigate();

    const uid = user?.uid || 'guest';
    const watchlistKey = `mandi_watchlist_${uid}`;
    const targetsKey = `mandi_targets_${uid}`;

    const [prices, setPrices] = useState(() => {
        try {
            const cached = localStorage.getItem('cached_mandi_prices');
            if (cached) {
                const parsed = JSON.parse(cached);
                if (Array.isArray(parsed?.data) && parsed.data.length > 0) return parsed.data;
            }
        } catch {
            // ignore corrupted cache
        }
        return FRONTEND_MANDI_FALLBACK;
    });

    const [dataSource, setDataSource] = useState(() => {
        try {
            const cached = localStorage.getItem('cached_mandi_prices');
            if (cached) return 'cache';
        } catch {
            // ignore
        }
        return 'fallback';
    });

    const [liveCount, setLiveCount] = useState(0);
    const [hasApiKey, setHasApiKey] = useState(true);
    const [liveOnly, setLiveOnly] = useState(false);
    const [loading, setLoading] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [lastUpdated, setLastUpdated] = useState(() => {
        try {
            const cached = localStorage.getItem('cached_mandi_prices');
            if (cached) {
                const parsed = JSON.parse(cached);
                if (parsed?.time) return parsed.time;
            }
        } catch {
            // ignore
        }
        return formatTimeLabel();
    });

    const [activeTab, setActiveTab] = useState('all'); // all | watchlist | compare
    const [search, setSearch] = useState('');
    const [selectedState, setSelectedState] = useState('All');
    const [selectedCommodity, setSelectedCommodity] = useState('All');
    const [sortBy, setSortBy] = useState('live');
    const [unitMode, setUnitMode] = useState('bag'); // bag | quintal | kg
    const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
    const [compareCrop, setCompareCrop] = useState('Tomato');
    const [editingTargetKey, setEditingTargetKey] = useState(null);
    const [targetDraft, setTargetDraft] = useState('');

    const [watchlist, setWatchlist] = useState(() => {
        try {
            const saved = localStorage.getItem(watchlistKey);
            return saved ? JSON.parse(saved) : [];
        } catch {
            return [];
        }
    });

    const [targets, setTargets] = useState(() => {
        try {
            const saved = localStorage.getItem(targetsKey);
            return saved ? JSON.parse(saved) : {};
        } catch {
            return {};
        }
    });

    // Reload per-user watchlist when auth uid changes
    useEffect(() => {
        try {
            const savedList = localStorage.getItem(watchlistKey);
            setWatchlist(savedList ? JSON.parse(savedList) : []);
            const savedTargets = localStorage.getItem(targetsKey);
            setTargets(savedTargets ? JSON.parse(savedTargets) : {});
        } catch {
            setWatchlist([]);
            setTargets({});
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [uid]);

    const persistWatchlist = (next) => {
        setWatchlist(next);
        try {
            localStorage.setItem(watchlistKey, JSON.stringify(next));
        } catch {
            // ignore quota errors
        }
    };

    const persistTargets = (next) => {
        setTargets(next);
        try {
            localStorage.setItem(targetsKey, JSON.stringify(next));
        } catch {
            // ignore quota errors
        }
    };

    const toggleWatch = (key) => {
        if (watchlist.includes(key)) {
            persistWatchlist(watchlist.filter(k => k !== key));
        } else {
            persistWatchlist([...watchlist, key]);
        }
    };

    const saveTarget = (key, commodity) => {
        const parsed = parseFloat(targetDraft);
        const next = { ...targets };
        if (!Number.isFinite(parsed) || parsed <= 0) {
            delete next[key];
        } else {
            // Normalize target input back to Rs/quintal so alerts stay accurate across unit toggles
            const weight = getUnitWeight(commodity, unitMode);
            next[key] = Math.round((parsed / weight) * 100);
            if (!watchlist.includes(key)) {
                persistWatchlist([...watchlist, key]);
            }
        }
        persistTargets(next);
        setEditingTargetKey(null);
        setTargetDraft('');
    };

    const fetchPrices = useCallback(async (isBackground = false, force = false) => {
        if (!isBackground) setLoading(true);
        setRefreshing(true);
        try {
            const response = await getMandiPrices(true, force);
            let data = [];
            let source = 'fallback';
            let updatedAt = new Date().toISOString();
            let count = 0;
            let keyConfigured = true;

            if (Array.isArray(response)) {
                data = response;
                source = response.some(r => r?.source === 'live') ? 'live' : 'fallback';
                count = response.filter(r => r?.source === 'live').length;
            } else if (response && Array.isArray(response.records)) {
                data = response.records;
                source = response.source || 'fallback';
                updatedAt = response.updatedAt || updatedAt;
                count = Number(response.liveCount) || 0;
                if (typeof response.hasApiKey === 'boolean') keyConfigured = response.hasApiKey;
            }

            if (data.length === 0) {
                data = FRONTEND_MANDI_FALLBACK;
                source = 'fallback';
                count = 0;
            }

            const time = formatTimeLabel(updatedAt);
            setPrices(data);
            setDataSource(source);
            setLiveCount(count);
            setHasApiKey(keyConfigured);
            setLastUpdated(time);
            localStorage.setItem('cached_mandi_prices', JSON.stringify({ data, time, source, liveCount: count }));
        } catch (err) {
            console.error('Mandi fetch failed', err);
            const cached = localStorage.getItem('cached_mandi_prices');
            if (cached) {
                setDataSource('cache');
            } else {
                setPrices(FRONTEND_MANDI_FALLBACK);
                setDataSource('fallback');
            }
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        // Auto-refresh fresh Agmarknet rates whenever user visits the Mandi section
        const timer = setTimeout(() => fetchPrices(true, true), 0);
        // Gentle background check every 60s while staying on the page
        const interval = setInterval(() => fetchPrices(true, false), 60000);
        return () => {
            clearTimeout(timer);
            clearInterval(interval);
        };
    }, [fetchPrices]);

    const states = useMemo(
        () => ['All', ...Array.from(new Set(prices.map(p => p.state).filter(Boolean))).sort()],
        [prices]
    );

    const commodities = useMemo(
        () => ['All', ...Array.from(new Set(prices.map(p => p.commodity).filter(Boolean))).sort()],
        [prices]
    );

    const comparableCommodities = useMemo(() => {
        const counts = new Map();
        prices.forEach(p => {
            if (!p.commodity) return;
            counts.set(p.commodity, (counts.get(p.commodity) || 0) + 1);
        });
        return Array.from(counts.entries())
            .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
            .map(([name]) => name);
    }, [prices]);

    const activeCompareCrop = useMemo(() => {
        if (comparableCommodities.includes(compareCrop)) return compareCrop;
        return comparableCommodities[0] || '';
    }, [comparableCommodities, compareCrop]);

    const targetHits = useMemo(() => {
        return prices.filter(item => {
            const key = makeItemKey(item);
            const target = targets[key];
            return watchlist.includes(key) && Number.isFinite(target) && Number(item.modal_price) >= target;
        });
    }, [prices, targets, watchlist]);

    const filteredPrices = useMemo(() => {
        const q = search.trim().toLowerCase();
        const base = prices.filter(item => {
            if (activeTab === 'watchlist' && !watchlist.includes(makeItemKey(item))) return false;
            if (liveOnly && item.source !== 'live') return false;
            const matchesSearch = !q ||
                (item.commodity || '').toLowerCase().includes(q) ||
                (item.market || '').toLowerCase().includes(q) ||
                (item.state || '').toLowerCase().includes(q);
            const matchesState = selectedState === 'All' || item.state === selectedState;
            const matchesCommodity = selectedCommodity === 'All' || item.commodity === selectedCommodity;
            return matchesSearch && matchesState && matchesCommodity;
        });

        return [...base].sort((a, b) => {
            if (sortBy === 'live') {
                const aLive = a.source === 'live' ? 1 : 0;
                const bLive = b.source === 'live' ? 1 : 0;
                if (aLive !== bLive) return bLive - aLive;
                return (a.commodity || '').localeCompare(b.commodity || '');
            }
            if (sortBy === 'lowest') return (Number(a.modal_price) || 0) - (Number(b.modal_price) || 0);
            if (sortBy === 'alpha') return (a.commodity || '').localeCompare(b.commodity || '') || (a.market || '').localeCompare(b.market || '');
            return (Number(b.modal_price) || 0) - (Number(a.modal_price) || 0);
        });
    }, [prices, activeTab, watchlist, liveOnly, search, selectedState, selectedCommodity, sortBy]);

    const summaryStats = useMemo(() => {
        if (filteredPrices.length === 0) {
            return { count: 0, highest: 0, lowest: 0, avg: 0, unitLabel: unitMode === 'kg' ? 'kg' : 'qtl' };
        }
        const effectiveUnit = unitMode === 'bag' ? 'quintal' : unitMode;
        const weight = effectiveUnit === 'kg' ? 1 : 100;
        const converted = filteredPrices.map(p => convertPrice(p.modal_price, weight));
        const highest = Math.max(...converted);
        const lowest = Math.min(...converted);
        const avg = converted.reduce((sum, n) => sum + n, 0) / converted.length;
        return {
            count: filteredPrices.length,
            highest,
            lowest,
            avg: effectiveUnit === 'kg' ? Number(avg.toFixed(1)) : Math.round(avg),
            unitLabel: effectiveUnit === 'kg' ? 'kg' : 'qtl',
            displayUnitMode: effectiveUnit,
        };
    }, [filteredPrices, unitMode]);

    const compareData = useMemo(() => {
        if (!activeCompareCrop) return { items: [], chartData: null, chartOptions: null };
        const items = prices
            .filter(p => p.commodity === activeCompareCrop && (selectedState === 'All' || p.state === selectedState))
            .sort((a, b) => (Number(b.modal_price) || 0) - (Number(a.modal_price) || 0))
            .slice(0, 15);

        const weight = getUnitWeight(activeCompareCrop, unitMode);
        const unitLabel = `${weight} kg`;
        const values = items.map(p => convertPrice(p.modal_price, weight));
        const maxVal = values[0] || 0;

        return {
            items,
            unitLabel,
            weight,
            chartData: {
                labels: items.map(p => `${p.market}`),
                datasets: [
                    {
                        label: `${activeCompareCrop} (₹ / ${unitLabel})`,
                        data: values,
                        backgroundColor: values.map(v => (v === maxVal ? '#059669' : '#34d399')),
                        hoverBackgroundColor: '#047857',
                        borderRadius: 10,
                        maxBarThickness: 42,
                    },
                ],
            },
            chartOptions: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        callbacks: {
                            title: (ctx) => {
                                const idx = ctx[0]?.dataIndex ?? 0;
                                const rec = items[idx];
                                return rec ? `${rec.market}, ${rec.state}` : '';
                            },
                            label: (ctx) => `Modal Rate: ${formatRupee(ctx.raw, unitMode)} / ${unitLabel}`,
                        },
                    },
                },
                scales: {
                    x: {
                        grid: { display: false },
                        ticks: { color: '#475569', font: { size: 11, weight: 'bold' } },
                    },
                    y: {
                        beginAtZero: true,
                        grid: { color: '#f1f5f9' },
                        ticks: {
                            color: '#64748b',
                            font: { size: 11, weight: 'bold' },
                            callback: (val) => `₹${Number(val).toLocaleString('en-IN')}`,
                        },
                    },
                },
            },
        };
    }, [prices, activeCompareCrop, selectedState, unitMode]);

    const visibleItems = filteredPrices.slice(0, visibleCount);
    const hasMore = filteredPrices.length > visibleCount;

    const resetFilters = () => {
        setSearch('');
        setSelectedState('All');
        setSelectedCommodity('All');
        setSortBy('live');
        setLiveOnly(false);
        setVisibleCount(PAGE_SIZE);
    };

    const handleShareWhatsApp = (item, displayMin, displayModal, displayMax, unitWeight) => {
        const cropName = t(item.commodity) || item.commodity;
        const marketName = t(item.market) || item.market;
        const stateName = t(item.state) || item.state;
        const text = [
            `Mandi Rate Alert - Smart Crop Doctor`,
            `Crop: ${cropName}`,
            `Market: ${marketName}, ${stateName}`,
            `Modal Price: ${formatRupee(displayModal, unitMode)} / ${unitWeight} kg`,
            `Range: ${formatRupee(displayMin, unitMode)} - ${formatRupee(displayMax, unitMode)}`,
            `Updated: ${lastUpdated}`,
        ].join('\n');
        window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
    };

    const handleCalculateProfit = (item) => {
        navigate('/profit', {
            state: {
                prefill: {
                    crop: item.commodity,
                    market: item.market,
                    marketPrice: item.modal_price,
                },
            },
        });
    };

    const sourceBadge = dataSource === 'live'
        ? { label: liveCount > 0 ? `Live · ${liveCount} Agmarknet` : 'Live · Agmarknet', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', icon: Radio }
        : dataSource === 'cache'
            ? { label: 'Cached Prices', cls: 'bg-sky-50 text-sky-700 border-sky-200', icon: Database }
            : { label: 'Reference Prices', cls: 'bg-amber-50 text-amber-700 border-amber-200', icon: Layers };
    const SourceIcon = sourceBadge.icon;

    return (
        <div className="max-w-7xl mx-auto space-y-6 pb-24">
            {/* Header */}
            <header className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-3">
                        <h1 className="text-4xl md:text-5xl font-black text-slate-900 tracking-tighter">
                            {t('mandiTitle')}
                        </h1>
                        <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider border ${sourceBadge.cls}`}>
                            <SourceIcon size={12} className={dataSource === 'live' ? 'animate-pulse' : ''} />
                            {sourceBadge.label}
                        </span>
                    </div>
                    <p className="text-slate-500 font-medium tracking-wide uppercase text-xs">
                        {t('mandiSubtitle')}
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-2 bg-white px-4 py-2.5 rounded-2xl border border-slate-100 shadow-sm text-xs font-bold text-slate-500">
                        <ClockIcon />
                        <span>{t('updated')}: {lastUpdated}</span>
                    </div>
                    <button
                        type="button"
                        onClick={() => fetchPrices(false, true)}
                        disabled={refreshing}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-2xl shadow-lg shadow-emerald-200 transition-all active:scale-95 disabled:opacity-70 flex items-center gap-2 text-xs font-black uppercase tracking-wider cursor-pointer"
                        aria-label={t('refreshPrices')}
                    >
                        <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} />
                        {refreshing ? 'Refreshing...' : 'Refresh'}
                    </button>
                </div>
            </header>

            {/* Target Hit Alert Banner */}
            {targetHits.length > 0 && (
                <motion.div
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="bg-emerald-600 text-white p-4 rounded-2xl shadow-lg shadow-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                    <div className="flex items-start sm:items-center gap-3">
                        <div className="p-2 bg-white/15 rounded-xl shrink-0">
                            <BellRing size={20} />
                        </div>
                        <div className="text-xs font-bold">
                            <span className="uppercase tracking-widest text-emerald-100 block text-[10px]">
                                Target Hit! ({targetHits.length})
                            </span>
                            <span>
                                {targetHits.slice(0, 3).map(h => `${h.commodity} at ${h.market}`).join(' · ')}
                                {targetHits.length > 3 ? ` +${targetHits.length - 3} more` : ''}
                            </span>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={() => setActiveTab('watchlist')}
                        className="bg-white text-emerald-700 px-4 py-2 rounded-xl text-[11px] font-black uppercase tracking-wider hover:bg-emerald-50 transition-all shrink-0 cursor-pointer"
                    >
                        View Watchlist
                    </button>
                </motion.div>
            )}

            {/* Official Data Notice when using demo key */}
            {!hasApiKey && (
                <div className="bg-amber-50 border border-amber-200 text-amber-900 px-5 py-3.5 rounded-2xl text-xs font-bold flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <span>
                        Showing <strong>{liveCount}</strong> live Agmarknet records (demo API key limit). Add your free <code className="bg-amber-100 px-1.5 py-0.5 rounded font-mono text-[11px]">DATA_GOV_API_KEY</code> in <code className="bg-amber-100 px-1.5 py-0.5 rounded font-mono text-[11px]">server/.env</code> to load up to <strong>1,000+ live daily mandi prices</strong> across India.
                    </span>
                    <div className="flex items-center gap-3 shrink-0">
                        <a href="https://data.gov.in" target="_blank" rel="noopener noreferrer" className="underline text-amber-800 hover:text-amber-950 font-black">Get Free Key</a>
                        <a href="https://agmarknet.gov.in" target="_blank" rel="noopener noreferrer" className="underline text-amber-800 hover:text-amber-950 font-black">Agmarknet</a>
                        <a href="https://enam.gov.in/web/dashboard/live_price" target="_blank" rel="noopener noreferrer" className="underline text-amber-800 hover:text-amber-950 font-black">e-NAM</a>
                    </div>
                </div>
            )}

            {/* Tabs + Unit Toggle */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white p-2.5 rounded-3xl border border-slate-100 shadow-sm">
                <div className="flex flex-wrap items-center gap-1.5">
                    {[
                        { id: 'all', label: `All Markets (${prices.length})` },
                        { id: 'watchlist', label: `Watchlist (${watchlist.length})`, icon: Star },
                        { id: 'compare', label: 'Compare Markets', icon: BarChart3 },
                    ].map(tab => {
                        const active = activeTab === tab.id;
                        const TabIcon = tab.icon;
                        return (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setActiveTab(tab.id)}
                                className={`px-4 py-2.5 rounded-2xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer ${
                                    active
                                        ? 'bg-emerald-600 text-white shadow-md shadow-emerald-200'
                                        : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'
                                }`}
                            >
                                {TabIcon && <TabIcon size={14} className={active && tab.id === 'watchlist' ? 'fill-white' : ''} />}
                                {tab.label}
                            </button>
                        );
                    })}
                    {activeTab !== 'compare' && (
                        <button
                            type="button"
                            onClick={() => { setLiveOnly(v => !v); setVisibleCount(PAGE_SIZE); }}
                            className={`px-3.5 py-2.5 rounded-2xl text-xs font-black uppercase tracking-wider flex items-center gap-1.5 border transition-all cursor-pointer ${
                                liveOnly
                                    ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                                    : 'bg-white border-slate-200 text-slate-500 hover:border-emerald-300 hover:text-emerald-700'
                            }`}
                        >
                            <span className={`w-2 h-2 rounded-full ${liveOnly ? 'bg-emerald-500 animate-pulse' : 'bg-slate-300'}`} />
                            Live Only ({prices.filter(p => p.source === 'live').length})
                        </button>
                    )}
                </div>

                <div className="flex items-center gap-1 bg-slate-50 p-1 rounded-2xl border border-slate-100 self-start md:self-auto">
                    {UNIT_OPTIONS.map(opt => (
                        <button
                            key={opt.id}
                            type="button"
                            onClick={() => setUnitMode(opt.id)}
                            className={`px-3 py-1.5 rounded-xl text-[11px] font-black transition-all cursor-pointer ${
                                unitMode === opt.id
                                    ? 'bg-white text-emerald-700 shadow-sm border border-emerald-100'
                                    : 'text-slate-500 hover:text-slate-800'
                            }`}
                        >
                            {opt.label}
                        </button>
                    ))}
                </div>
            </div>

            {/* Filters Toolbar */}
            <div className="bg-white p-4 rounded-3xl border border-slate-100 shadow-sm space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                    {activeTab !== 'compare' ? (
                        <div className="md:col-span-4 relative">
                            <Search className="text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" size={18} />
                            <input
                                id="mandi-search"
                                name="mandiSearch"
                                type="text"
                                placeholder={t('searchMandi')}
                                className="w-full bg-slate-50 border border-slate-200 rounded-2xl pl-11 pr-4 py-3 text-sm font-bold text-slate-700 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 transition-all"
                                value={search}
                                onChange={(e) => { setSearch(e.target.value); setVisibleCount(PAGE_SIZE); }}
                            />
                        </div>
                    ) : (
                        <div className="md:col-span-4">
                            <CustomDropdown
                                id="mandi-compare-crop"
                                value={activeCompareCrop}
                                options={comparableCommodities.map(c => ({ value: c, label: t(c) || c }))}
                                onChange={setCompareCrop}
                                icon={BarChart3}
                                searchable
                                searchPlaceholder="Search crop..."
                                buttonClassName="bg-emerald-50 border border-emerald-200 text-emerald-800 py-3 px-4 rounded-2xl text-xs font-black uppercase tracking-wide"
                            />
                        </div>
                    )}

                    <div className="md:col-span-3">
                        <CustomDropdown
                            id="mandi-state-filter"
                            value={selectedState}
                            options={states.map(s => ({ value: s, label: s === 'All' ? `All States` : (t(s) || s) }))}
                            onChange={(val) => { setSelectedState(val); setVisibleCount(PAGE_SIZE); }}
                            icon={MapPin}
                            searchable
                            searchPlaceholder="Search state..."
                            buttonClassName="bg-slate-50 border border-slate-200 text-slate-700 py-3 px-4 rounded-2xl text-xs font-bold hover:border-emerald-400"
                        />
                    </div>

                    {activeTab !== 'compare' && (
                        <>
                            <div className="md:col-span-3">
                                <CustomDropdown
                                    id="mandi-commodity-filter"
                                    value={selectedCommodity}
                                    options={commodities.map(c => ({ value: c, label: c === 'All' ? `All Crops` : (t(c) || c) }))}
                                    onChange={(val) => { setSelectedCommodity(val); setVisibleCount(PAGE_SIZE); }}
                                    icon={Filter}
                                    searchable
                                    searchPlaceholder="Search crop..."
                                    buttonClassName="bg-slate-50 border border-slate-200 text-slate-700 py-3 px-4 rounded-2xl text-xs font-bold hover:border-emerald-400"
                                />
                            </div>
                            <div className="md:col-span-2">
                                <CustomDropdown
                                    id="mandi-sort"
                                    value={sortBy}
                                    options={SORT_OPTIONS}
                                    onChange={setSortBy}
                                    align="right"
                                    icon={ArrowUpDown}
                                    buttonClassName="bg-slate-50 border border-slate-200 text-slate-700 py-3 px-4 rounded-2xl text-xs font-bold hover:border-emerald-400"
                                />
                            </div>
                        </>
                    )}
                </div>

                {activeTab !== 'compare' && (search || selectedState !== 'All' || selectedCommodity !== 'All' || sortBy !== 'highest') && (
                    <div className="flex items-center justify-between pt-1">
                        <span className="text-[11px] font-bold text-slate-400">
                            Showing {filteredPrices.length} matching records
                        </span>
                        <button
                            type="button"
                            onClick={resetFilters}
                            className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-slate-500 hover:text-emerald-700 cursor-pointer"
                        >
                            <RotateCcw size={12} /> Reset Filters
                        </button>
                    </div>
                )}
            </div>

            {/* Summary Strip */}
            {activeTab !== 'compare' && (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    {[
                        { label: 'Markets Shown', value: summaryStats.count.toLocaleString('en-IN'), sub: activeTab === 'watchlist' ? 'saved items' : 'filtered records', cls: 'text-slate-900' },
                        { label: `Highest Rate (${summaryStats.unitLabel})`, value: formatRupee(summaryStats.highest, summaryStats.displayUnitMode), sub: 'top modal price', cls: 'text-emerald-600' },
                        { label: `Lowest Rate (${summaryStats.unitLabel})`, value: formatRupee(summaryStats.lowest, summaryStats.displayUnitMode), sub: 'lowest modal price', cls: 'text-amber-600' },
                        { label: `Average Modal (${summaryStats.unitLabel})`, value: formatRupee(summaryStats.avg, summaryStats.displayUnitMode), sub: 'across selection', cls: 'text-sky-600' },
                    ].map(card => (
                        <div key={card.label} className="bg-white rounded-3xl p-5 border border-slate-100 shadow-sm hover-lift animate-fade-up">
                            <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">{card.label}</p>
                            <p className={`text-2xl font-black mt-1 tracking-tight ${card.cls}`}>{card.value}</p>
                            <p className="text-[11px] font-bold text-slate-400 mt-0.5">{card.sub}</p>
                        </div>
                    ))}
                </div>
            )}

            {/* Main Content */}
            {loading && prices.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 gap-4">
                    <Loader2 className="w-10 h-10 text-emerald-500 animate-spin" />
                    <p className="text-slate-400 font-black uppercase tracking-widest text-xs">{t('loadingRecords')}</p>
                </div>
            ) : activeTab === 'compare' ? (
                <div className="space-y-6">
                    <div className="bg-white rounded-[2rem] p-6 md:p-8 border border-slate-100 shadow-sm">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-6">
                            <div>
                                <h2 className="text-xl font-black text-slate-900">
                                    {t(activeCompareCrop) || activeCompareCrop} — Market Comparison
                                </h2>
                                <p className="text-xs font-bold text-slate-400 mt-1">
                                    Top {compareData.items.length} markets sorted highest to lowest (₹ / {compareData.unitLabel})
                                    {selectedState !== 'All' ? ` in ${selectedState}` : ' across India'}
                                </p>
                            </div>
                        </div>

                        {compareData.items.length > 0 && compareData.chartData ? (
                            <div className="h-[340px] w-full">
                                <Bar data={compareData.chartData} options={compareData.chartOptions} />
                            </div>
                        ) : (
                            <div className="py-16 text-center text-slate-400 font-bold text-sm">
                                No markets found for {activeCompareCrop}{selectedState !== 'All' ? ` in ${selectedState}` : ''}. Try selecting &ldquo;All States&rdquo;.
                            </div>
                        )}
                    </div>

                    {compareData.items.length > 0 && (
                        <div className="bg-white rounded-[2rem] border border-slate-100 shadow-sm overflow-hidden">
                            <div className="overflow-x-auto">
                                <table className="w-full text-left border-collapse">
                                    <thead>
                                        <tr className="bg-slate-50 border-b border-slate-100 text-[10px] font-black uppercase tracking-widest text-slate-400">
                                            <th className="py-3.5 px-5">Rank</th>
                                            <th className="py-3.5 px-5">Market</th>
                                            <th className="py-3.5 px-5">State</th>
                                            <th className="py-3.5 px-5 text-right">Min</th>
                                            <th className="py-3.5 px-5 text-right">Modal</th>
                                            <th className="py-3.5 px-5 text-right">Max</th>
                                            <th className="py-3.5 px-5 text-right">Action</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-50 text-sm">
                                        {compareData.items.map((item, i) => {
                                            const minV = convertPrice(item.min_price, compareData.weight);
                                            const modV = convertPrice(item.modal_price, compareData.weight);
                                            const maxV = convertPrice(item.max_price, compareData.weight);
                                            return (
                                                <tr key={makeItemKey(item)} className="hover:bg-slate-50/70">
                                                    <td className="py-3.5 px-5 font-black text-slate-400">#{i + 1}</td>
                                                    <td className="py-3.5 px-5 font-black text-slate-900">
                                                        <div className="flex items-center gap-2">
                                                            <span>{t(item.market) || item.market}</span>
                                                            <span
                                                                title={item.source === 'live' ? 'Live rate from Agmarknet' : 'Built-in reference rate'}
                                                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider shrink-0 ${
                                                                    item.source === 'live'
                                                                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                                                        : 'bg-slate-100 text-slate-500 border border-slate-200'
                                                                }`}
                                                            >
                                                                <span className={`w-1.5 h-1.5 rounded-full ${item.source === 'live' ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'}`} />
                                                                {item.source === 'live' ? 'LIVE' : 'REF'}
                                                            </span>
                                                        </div>
                                                    </td>
                                                    <td className="py-3.5 px-5 text-xs font-bold text-slate-500">{t(item.state) || item.state}</td>
                                                    <td className="py-3.5 px-5 text-right text-xs font-bold text-slate-500">{formatRupee(minV, unitMode)}</td>
                                                    <td className="py-3.5 px-5 text-right font-black text-emerald-600">{formatRupee(modV, unitMode)}</td>
                                                    <td className="py-3.5 px-5 text-right text-xs font-bold text-slate-500">{formatRupee(maxV, unitMode)}</td>
                                                    <td className="py-3.5 px-5 text-right">
                                                        <button
                                                            type="button"
                                                            onClick={() => handleCalculateProfit(item)}
                                                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-[11px] font-black cursor-pointer"
                                                        >
                                                            <Calculator size={12} /> Profit
                                                        </button>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}
                </div>
            ) : filteredPrices.length > 0 ? (
                <div className="space-y-6">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                        {visibleItems.map((item, idx) => {
                            const key = makeItemKey(item);
                            const isWatched = watchlist.includes(key);
                            const targetPerQuintal = targets[key];
                            const hasTarget = Number.isFinite(targetPerQuintal);
                            const targetHit = hasTarget && Number(item.modal_price) >= targetPerQuintal;

                            const unitWeight = getUnitWeight(item.commodity, unitMode);
                            const displayModal = convertPrice(item.modal_price, unitWeight);
                            const displayMin = convertPrice(item.min_price, unitWeight);
                            const displayMax = convertPrice(item.max_price, unitWeight);
                            const displayTarget = hasTarget ? convertPrice(targetPerQuintal, unitWeight) : null;
                            const pos = getPricePosition(item);

                            return (
                                <motion.div
                                    key={key}
                                    initial={{ opacity: 0, y: 12 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    transition={{ delay: Math.min((idx % PAGE_SIZE) * 0.015, 0.25) }}
                                    className={`bg-white p-6 rounded-[2rem] border shadow-sm hover:shadow-xl transition-all flex flex-col justify-between ${
                                        targetHit ? 'border-emerald-400 ring-2 ring-emerald-100' : 'border-slate-100'
                                    }`}
                                >
                                    <div>
                                        {/* Top Row */}
                                        <div className="flex justify-between items-start gap-3 mb-3">
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-2">
                                                    <h3 className="text-lg font-black text-slate-900 truncate">
                                                        {t(item.commodity) || item.commodity}
                                                    </h3>
                                                    <span
                                                        title={item.source === 'live' ? 'Live rate from Agmarknet' : 'Built-in reference rate'}
                                                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider shrink-0 ${
                                                            item.source === 'live'
                                                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                                                : 'bg-slate-100 text-slate-500 border border-slate-200'
                                                        }`}
                                                    >
                                                        <span className={`w-1.5 h-1.5 rounded-full ${item.source === 'live' ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'}`} />
                                                        {item.source === 'live' ? 'LIVE' : 'REF'}
                                                    </span>
                                                </div>
                                                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1 mt-1 truncate">
                                                    <MapPin size={12} className="shrink-0" />
                                                    <span className="truncate">
                                                        {t(item.market) || item.market}, {t(item.state) || item.state}
                                                    </span>
                                                </p>
                                                {item.source === 'live' && item.arrival_date && (
                                                    <p className="text-[10px] font-bold text-emerald-600 mt-0.5">
                                                        Official report: {item.arrival_date}
                                                    </p>
                                                )}
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => toggleWatch(key)}
                                                aria-label={isWatched ? 'Remove from watchlist' : 'Add to watchlist'}
                                                className={`p-2 rounded-xl border transition-all shrink-0 cursor-pointer ${
                                                    isWatched
                                                        ? 'bg-amber-50 border-amber-200 text-amber-500'
                                                        : 'bg-slate-50 border-slate-100 text-slate-400 hover:text-amber-500'
                                                }`}
                                            >
                                                <Star size={16} className={isWatched ? 'fill-amber-400' : ''} />
                                            </button>
                                        </div>

                                        {targetHit && (
                                            <div className="mb-3 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-black flex items-center gap-1.5">
                                                <CheckCircle2 size={14} /> Target Hit! ({formatRupee(displayTarget, unitMode)}+)
                                            </div>
                                        )}

                                        {/* Modal Price */}
                                        <div className="flex justify-between items-baseline py-3 border-y border-slate-50">
                                            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                                                {t('modalPrice')}
                                            </span>
                                            <span className="text-2xl font-black text-emerald-600">
                                                {formatRupee(displayModal, unitMode)}{' '}
                                                <span className="text-xs font-bold text-slate-400">
                                                    / {unitWeight} {t('kgUnit') || 'kg'}
                                                </span>
                                            </span>
                                        </div>

                                        {/* Honest Price Position + Visual Range Bar */}
                                        <div className="mt-4 space-y-2">
                                            <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider">
                                                <span className="text-slate-400">Price Position</span>
                                                <span className={`px-2 py-0.5 rounded-md ${pos.badgeCls}`}>
                                                    {pos.label}
                                                </span>
                                            </div>
                                            <div className="relative h-2 bg-slate-100 rounded-full overflow-visible">
                                                <div
                                                    className={`h-full rounded-full ${pos.barCls}`}
                                                    style={{ width: `${pos.pct}%` }}
                                                />
                                                <span
                                                    className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-white border-[3px] border-slate-800 shadow-sm"
                                                    style={{ left: `${pos.pct}%` }}
                                                    title={`Modal price is at ${pos.pct}% of today's min–max range`}
                                                />
                                            </div>
                                            <div className="flex justify-between text-[11px] font-bold text-slate-500">
                                                <span>{t('minPrice')}: {formatRupee(displayMin, unitMode)}</span>
                                                <span>{t('maxPrice')}: {formatRupee(displayMax, unitMode)}</span>
                                            </div>
                                        </div>

                                        {/* Target Alert Editor */}
                                        <div className="mt-3 pt-3 border-t border-slate-50">
                                            {editingTargetKey === key ? (
                                                <div className="flex items-center gap-2">
                                                    <input
                                                        id={`target-${idx}`}
                                                        name={`target-${idx}`}
                                                        type="number"
                                                        min="0"
                                                        value={targetDraft}
                                                        onChange={(e) => setTargetDraft(e.target.value)}
                                                        placeholder={`Target ₹/${unitWeight}kg`}
                                                        className="flex-1 min-w-0 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold outline-none focus:border-emerald-500"
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={() => saveTarget(key, item.commodity)}
                                                        className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-[11px] font-black cursor-pointer"
                                                    >
                                                        Save
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => { setEditingTargetKey(null); setTargetDraft(''); }}
                                                        className="px-2 py-1.5 rounded-xl bg-slate-100 text-slate-500 text-[11px] font-bold cursor-pointer"
                                                    >
                                                        ✕
                                                    </button>
                                                </div>
                                            ) : (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setEditingTargetKey(key);
                                                        setTargetDraft(hasTarget ? String(displayTarget) : String(displayModal));
                                                    }}
                                                    className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-500 hover:text-emerald-700 cursor-pointer"
                                                >
                                                    <Bell size={12} className={hasTarget ? 'text-emerald-600' : ''} />
                                                    {hasTarget
                                                        ? `Alert at ${formatRupee(displayTarget, unitMode)} / ${unitWeight}kg (edit)`
                                                        : 'Set price target alert'}
                                                </button>
                                            )}
                                        </div>
                                    </div>

                                    {/* Actions Row */}
                                    <div className="mt-4 pt-3 border-t border-slate-100 grid grid-cols-2 gap-2">
                                        <button
                                            type="button"
                                            onClick={() => handleShareWhatsApp(item, displayMin, displayModal, displayMax, unitWeight)}
                                            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[11px] font-black transition-all cursor-pointer"
                                        >
                                            <Share2 size={13} /> Share
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleCalculateProfit(item)}
                                            className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-black transition-all cursor-pointer"
                                        >
                                            <Calculator size={13} /> Calc Profit
                                        </button>
                                    </div>
                                </motion.div>
                            );
                        })}
                    </div>

                    {/* Pagination / Load More */}
                    <div className="flex flex-col items-center gap-2 pt-2">
                        <p className="text-xs font-bold text-slate-400">
                            Showing {visibleItems.length} of {filteredPrices.length} markets
                        </p>
                        {hasMore && (
                            <button
                                type="button"
                                onClick={() => setVisibleCount(c => c + PAGE_SIZE)}
                                className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-white border border-slate-200 hover:border-emerald-400 hover:text-emerald-700 text-slate-700 text-xs font-black uppercase tracking-wider shadow-sm transition-all cursor-pointer"
                            >
                                <ChevronDown size={16} /> Load More ({filteredPrices.length - visibleItems.length} remaining)
                            </button>
                        )}
                    </div>
                </div>
            ) : (
                <div className="text-center py-20 bg-white rounded-[2rem] border border-dashed border-slate-200 space-y-3">
                    <p className="text-slate-500 font-bold">
                        {activeTab === 'watchlist'
                            ? 'Your watchlist is empty. Tap the star icon on any market card to save it here.'
                            : t('noRecords')}
                    </p>
                    {activeTab === 'watchlist' ? (
                        <button
                            type="button"
                            onClick={() => setActiveTab('all')}
                            className="px-5 py-2.5 rounded-2xl bg-emerald-600 text-white text-xs font-black uppercase tracking-wider cursor-pointer"
                        >
                            Browse All Markets
                        </button>
                    ) : (
                        <button
                            type="button"
                            onClick={resetFilters}
                            className="px-5 py-2.5 rounded-2xl bg-slate-900 text-white text-xs font-black uppercase tracking-wider cursor-pointer"
                        >
                            Reset Filters
                        </button>
                    )}
                </div>
            )}
        </div>
    );
};

export default MandiPrices;
