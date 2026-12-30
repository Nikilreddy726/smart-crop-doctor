import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Crosshair, Layers, Maximize2, Plus, Minus, Navigation, X, ExternalLink, Loader2 } from 'lucide-react';

const STREET_TILES = {
    url: 'https://{s}.google.com/vt/lyrs=m&hl=en&scale=2&x={x}&y={y}&z={z}',
    subdomains: ['mt0', 'mt1', 'mt2', 'mt3'],
    attribution: '&copy; Google Maps',
    maxZoom: 20,
    detectRetina: false,
};

const SATELLITE_TILES = {
    url: 'https://{s}.google.com/vt/lyrs=y&hl=en&scale=2&x={x}&y={y}&z={z}',
    subdomains: ['mt0', 'mt1', 'mt2', 'mt3'],
    attribution: '&copy; Google Maps',
    maxZoom: 20,
    detectRetina: false,
};

const createUserIcon = () =>
    L.divIcon({
        className: 'custom-user-pin',
        html: `
            <div style="position:relative;width:28px;height:28px;display:flex;align-items:center;justify-content:center;">
                <span style="position:absolute;width:30px;height:30px;border-radius:9999px;background:rgba(37,99,235,0.28);animation:ping 1.6s cubic-bezier(0,0,0.2,1) infinite;"></span>
                <span style="position:relative;width:15px;height:15px;border-radius:9999px;background:#2563eb;border:3px solid #ffffff;box-shadow:0 2px 10px rgba(37,99,235,0.75);"></span>
            </div>
        `,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
    });

const createRedShopIcon = (isSelected = false) =>
    L.divIcon({
        className: 'custom-shop-pin',
        html: `
            <div style="
                width:${isSelected ? 36 : 28}px;
                height:${isSelected ? 36 : 28}px;
                border-radius:9999px 9999px 9999px 0;
                transform:rotate(-45deg);
                background:${isSelected ? '#b91c1c' : '#ea4335'};
                border:2.5px solid #ffffff;
                box-shadow:0 4px 12px rgba(0,0,0,0.34);
                display:flex;
                align-items:center;
                justify-content:center;
            ">
                <span style="width:${isSelected ? 10 : 8}px;height:${isSelected ? 10 : 8}px;border-radius:9999px;background:#7f1d1d;transform:rotate(45deg);border:1.5px solid #ffffff;"></span>
            </div>
        `,
        iconSize: isSelected ? [36, 36] : [28, 28],
        iconAnchor: isSelected ? [18, 36] : [14, 28],
        popupAnchor: [0, -28],
    });

const escapeHtml = (str = '') =>
    String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

const formatDuration = (seconds) => {
    const mins = Math.max(1, Math.round(seconds / 60));
    if (mins < 60) return `${mins} min`;
    const hrs = Math.floor(mins / 60);
    const rem = mins % 60;
    return rem ? `${hrs} hr ${rem} min` : `${hrs} hr`;
};

const formatRadiusLabel = (km) => (km < 1 ? `${Math.round(km * 1000)}m` : `${km} km`);

const LiveShopsMap = ({
    userCoords,
    locationLabel,
    shops = [],
    radiusKm = 5,
    onChangeRadius,
    radiusOptions = [0.5, 1, 5],
    onSelectShop,
    onRequestLocation,
    selectedShop = null,
    onClearRoute,
    onOpenExternalDirections,
}) => {
    const containerRef = useRef(null);
    const mapRef = useRef(null);
    const tileLayerRef = useRef(null);
    const markersGroupRef = useRef(null);
    const routeGroupRef = useRef(null);
    const boundsRef = useRef([]);

    const [layerMode, setLayerMode] = useState('street'); // street | satellite
    const [routeLoading, setRouteLoading] = useState(false);
    const [routeMeta, setRouteMeta] = useState(null); // { distanceKm, durationText }

    // Init single persistent Leaflet map
    useEffect(() => {
        if (!containerRef.current || mapRef.current) return;

        const defaultCenter = userCoords
            ? [userCoords.lat, userCoords.lon]
            : [16.3067, 80.4365];

        const map = L.map(containerRef.current, {
            center: defaultCenter,
            zoom: userCoords ? 13 : 6,
            zoomControl: false,
            scrollWheelZoom: true,
            doubleClickZoom: true,
            dragging: true,
            touchZoom: true,
        });

        tileLayerRef.current = L.tileLayer(STREET_TILES.url, {
            subdomains: STREET_TILES.subdomains,
            attribution: STREET_TILES.attribution,
            maxZoom: STREET_TILES.maxZoom,
            detectRetina: false,
        }).addTo(map);

        mapRef.current = map;
        routeGroupRef.current = L.layerGroup().addTo(map);
        markersGroupRef.current = L.layerGroup().addTo(map);

        const t = setTimeout(() => map.invalidateSize(), 150);

        return () => {
            clearTimeout(t);
            map.remove();
            mapRef.current = null;
            tileLayerRef.current = null;
            routeGroupRef.current = null;
            markersGroupRef.current = null;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Switch Street / Satellite Google tiles
    useEffect(() => {
        const map = mapRef.current;
        if (!map) return;
        if (tileLayerRef.current) map.removeLayer(tileLayerRef.current);
        const cfg = layerMode === 'satellite' ? SATELLITE_TILES : STREET_TILES;
        tileLayerRef.current = L.tileLayer(cfg.url, {
            subdomains: cfg.subdomains,
            attribution: cfg.attribution,
            maxZoom: cfg.maxZoom,
            detectRetina: false,
        }).addTo(map);
    }, [layerMode]);

    // Render user blue dot + RED shop pins
    useEffect(() => {
        const map = mapRef.current;
        const group = markersGroupRef.current;
        if (!map || !group) return;

        group.clearLayers();
        const bounds = [];

        if (userCoords && Number.isFinite(userCoords.lat) && Number.isFinite(userCoords.lon)) {
            const pt = [userCoords.lat, userCoords.lon];
            bounds.push(pt);

            const circle = L.circle(pt, {
                radius: radiusKm * 1000,
                color: '#2563eb',
                weight: 2,
                dashArray: '6, 6',
                fillColor: '#3b82f6',
                fillOpacity: 0.08,
            }).addTo(group);

            if (!selectedShop) {
                const cb = circle.getBounds();
                bounds.push(cb.getNorthEast(), cb.getSouthWest());
            }

            L.marker(pt, { icon: createUserIcon(), zIndexOffset: 1000 })
                .bindPopup(
                    `<div style="font-family:system-ui,sans-serif;min-width:155px;">
                        <div style="font-size:10px;font-weight:800;text-transform:uppercase;color:#2563eb;letter-spacing:.06em;">Your Live Location</div>
                        <div style="font-size:13px;font-weight:800;color:#0f172a;margin-top:2px;">${escapeHtml(locationLabel || 'You are here')}</div>
                        <div style="font-size:10px;font-weight:600;color:#64748b;margin-top:2px;">${userCoords.lat.toFixed(4)}, ${userCoords.lon.toFixed(4)}</div>
                    </div>`
                )
                .addTo(group);
        }

        shops.forEach((shop) => {
            if (!Number.isFinite(shop.lat) || !Number.isFinite(shop.lon)) return;
            const pt = [shop.lat, shop.lon];
            bounds.push(pt);

            const isSelected = selectedShop?.id === shop.id;
            const marker = L.marker(pt, {
                icon: createRedShopIcon(isSelected),
                zIndexOffset: isSelected ? 950 : 500,
            });

            // Show permanent clean label next to selected shop pin (like Google Maps Pic 2)
            if (isSelected) {
                marker.bindTooltip(escapeHtml(shop.name), {
                    permanent: true,
                    direction: 'right',
                    offset: [14, -18],
                    className: 'font-bold text-xs',
                });
            }

            const popupEl = document.createElement('div');
            popupEl.style.cssText = 'font-family:system-ui,sans-serif;min-width:205px;';
            popupEl.innerHTML = `
                <div style="font-size:13px;font-weight:800;color:#0f172a;line-height:1.25;">${escapeHtml(shop.name)}</div>
                <div style="font-size:11px;font-weight:700;color:#64748b;margin-top:4px;">
                    ${shop.distance ? escapeHtml(shop.distance) : ''}
                    ${shop.rating ? ` · ★ ${escapeHtml(String(shop.rating))}` : ''}
                    ${shop.status === 'Open Now' ? ' · <span style="color:#059669;font-weight:800;">Open</span>' : ''}
                </div>
                <div style="margin-top:9px;display:flex;gap:6px;">
                    <button data-route-btn="1" style="flex:1;padding:7px 10px;border:none;border-radius:8px;background:#dc2626;color:#fff;font-size:11px;font-weight:800;cursor:pointer;">
                        Directions
                    </button>
                    ${shop.phone ? `<a href="tel:${escapeHtml(shop.phone)}" style="padding:7px 11px;border-radius:8px;background:#f1f5f9;color:#0f172a;font-size:11px;font-weight:800;text-decoration:none;">Call</a>` : ''}
                </div>
            `;

            const routeBtn = popupEl.querySelector('[data-route-btn="1"]');
            if (routeBtn && onSelectShop) {
                routeBtn.addEventListener('click', () => onSelectShop(shop));
            }

            marker.bindPopup(popupEl).addTo(group);
        });

        boundsRef.current = bounds;
        if (!selectedShop) {
            if (bounds.length >= 2) {
                map.fitBounds(bounds, { padding: [45, 45], maxZoom: 15 });
            } else if (bounds.length === 1) {
                map.setView(bounds[0], 14);
            }
        }
    }, [userCoords, locationLabel, shops, radiusKm, onSelectShop, selectedShop]);

    // Draw real driving route directly on the SAME map via OSRM
    useEffect(() => {
        const map = mapRef.current;
        const routeGroup = routeGroupRef.current;
        if (!map || !routeGroup) return;

        routeGroup.clearLayers();
        setRouteMeta(null);

        if (!selectedShop || !Number.isFinite(selectedShop.lat) || !Number.isFinite(selectedShop.lon)) {
            return;
        }

        if (!userCoords || !Number.isFinite(userCoords.lat) || !Number.isFinite(userCoords.lon)) {
            map.flyTo([selectedShop.lat, selectedShop.lon], 15, { duration: 0.7 });
            return;
        }

        let cancelled = false;
        const drawRoute = async () => {
            setRouteLoading(true);
            try {
                const url = `https://router.project-osrm.org/route/v1/driving/${userCoords.lon},${userCoords.lat};${selectedShop.lon},${selectedShop.lat}?overview=full&geometries=geojson`;
                const res = await fetch(url);
                if (!res.ok) throw new Error(`OSRM ${res.status}`);
                const data = await res.json();
                const route = data?.routes?.[0];
                if (cancelled || !route?.geometry?.coordinates) return;

                const latLngs = route.geometry.coordinates.map(([lon, lat]) => [lat, lon]);
                const distanceKm = (route.distance / 1000).toFixed(1);
                const durationText = formatDuration(route.duration);

                // Subtle dark outline + crisp Google-blue route line
                L.polyline(latLngs, { color: '#1e3a8a', weight: 8, opacity: 0.35, lineCap: 'round', lineJoin: 'round' }).addTo(routeGroup);
                const mainLine = L.polyline(latLngs, { color: '#2563eb', weight: 5, opacity: 0.95, lineCap: 'round', lineJoin: 'round' }).addTo(routeGroup);

                // Floating ETA + Distance badge right at the midpoint of the route
                const midPt = latLngs[Math.floor(latLngs.length / 2)];
                if (midPt) {
                    L.marker(midPt, {
                        interactive: false,
                        zIndexOffset: 980,
                        icon: L.divIcon({
                            className: 'route-eta-pill',
                            html: `
                                <div style="
                                    background:#ffffff;
                                    border:1.5px solid #e2e8f0;
                                    border-radius:10px;
                                    padding:5px 9px;
                                    box-shadow:0 4px 12px rgba(15,23,42,0.18);
                                    font-family:system-ui,sans-serif;
                                    white-space:nowrap;
                                    transform:translate(-50%,-50%);
                                ">
                                    <div style="font-size:12px;font-weight:900;color:#b45309;line-height:1.1;">🚗 ${escapeHtml(durationText)}</div>
                                    <div style="font-size:10px;font-weight:700;color:#475569;">${escapeHtml(distanceKm)} km</div>
                                </div>
                            `,
                            iconSize: [0, 0],
                        }),
                    }).addTo(routeGroup);
                }

                setRouteMeta({ distanceKm, durationText });
                map.fitBounds(mainLine.getBounds(), { padding: [70, 70], maxZoom: 16 });
            } catch {
                // Fallback: draw straight dashed line so user still sees direction on the same map
                if (cancelled) return;
                const line = L.polyline(
                    [[userCoords.lat, userCoords.lon], [selectedShop.lat, selectedShop.lon]],
                    { color: '#2563eb', weight: 4, dashArray: '8, 8', opacity: 0.9 }
                ).addTo(routeGroup);
                map.fitBounds(line.getBounds(), { padding: [70, 70], maxZoom: 15 });
            } finally {
                if (!cancelled) setRouteLoading(false);
            }
        };

        drawRoute();
        return () => { cancelled = true; };
    }, [selectedShop, userCoords]);

    const handleZoomIn = () => mapRef.current?.zoomIn();
    const handleZoomOut = () => mapRef.current?.zoomOut();

    const handleRecenterUser = () => {
        if (userCoords && mapRef.current) {
            mapRef.current.flyTo([userCoords.lat, userCoords.lon], 15, { duration: 0.7 });
        } else if (onRequestLocation) {
            onRequestLocation();
        }
    };

    const handleFitAll = () => {
        const map = mapRef.current;
        const b = boundsRef.current;
        if (!map || !b || b.length === 0) return;
        if (b.length >= 2) {
            map.fitBounds(b, { padding: [45, 45], maxZoom: 15 });
        } else {
            map.flyTo(b[0], 14, { duration: 0.6 });
        }
    };

    return (
        <div className="relative isolate z-0 w-full h-[460px] bg-slate-100 select-none overflow-hidden">
            <div
                ref={containerRef}
                className="w-full h-full z-0"
                aria-label="Interactive live map with your GPS point, red shop pins, and in-map directions"
            />

            {/* Top-Left: Route Card (when a shop is selected) OR Legend */}
            {selectedShop ? (
                <div className="absolute top-3 left-3 z-[400] bg-white/95 backdrop-blur-md rounded-2xl shadow-lg border border-slate-200 p-3.5 w-[265px] max-w-[calc(100%-100px)] space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1.5 min-w-0">
                            <div className="flex items-center gap-2 text-[11px] font-bold text-slate-600 truncate">
                                <span className="w-2.5 h-2.5 rounded-full bg-blue-600 ring-2 ring-blue-200 shrink-0" />
                                <span className="truncate">{locationLabel || 'Your Live Location'}</span>
                            </div>
                            <div className="flex items-center gap-2 text-xs font-black text-slate-900 truncate">
                                <span className="w-2.5 h-2.5 rounded-full bg-red-600 shrink-0" />
                                <span className="truncate">{selectedShop.name}</span>
                            </div>
                        </div>
                        {onClearRoute && (
                            <button
                                type="button"
                                onClick={onClearRoute}
                                className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
                                title="Clear route"
                            >
                                <X size={14} />
                            </button>
                        )}
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                        {routeLoading ? (
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-500">
                                <Loader2 size={12} className="animate-spin text-blue-600" /> Calculating route...
                            </span>
                        ) : routeMeta ? (
                            <span className="text-[11px] font-black text-amber-700">
                                {routeMeta.durationText} · <span className="text-slate-600">{routeMeta.distanceKm} km</span>
                            </span>
                        ) : (
                            <span className="text-[11px] font-bold text-slate-500">
                                {selectedShop.distance || 'Route shown on map'}
                            </span>
                        )}

                        {onOpenExternalDirections && (
                            <button
                                type="button"
                                onClick={() => onOpenExternalDirections(selectedShop)}
                                className="inline-flex items-center gap-1 text-[10px] font-black uppercase text-indigo-600 hover:text-indigo-800 cursor-pointer"
                            >
                                <Navigation size={10} /> Maps <ExternalLink size={10} />
                            </button>
                        )}
                    </div>
                </div>
            ) : (
                <div className="absolute top-3 left-3 z-[400] flex items-center gap-3 bg-white/95 backdrop-blur-md px-3 py-1.5 rounded-full shadow-md border border-slate-200/80 text-[10px] font-black uppercase tracking-wider text-slate-700 pointer-events-none">
                    <span className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-blue-600 ring-2 ring-blue-200" /> You
                    </span>
                    <span className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-red-600" /> Agri Shop
                    </span>
                </div>
            )}

            {/* Map Layer Toggle (Top-Right) */}
            <button
                type="button"
                onClick={() => setLayerMode(m => (m === 'street' ? 'satellite' : 'street'))}
                className="absolute top-3 right-3 z-[400] inline-flex items-center gap-1.5 bg-white/95 hover:bg-white backdrop-blur-md px-3 py-2 rounded-xl shadow-md border border-slate-200/80 text-[11px] font-black text-slate-700 cursor-pointer transition-all"
                title="Switch Street / Satellite view"
            >
                <Layers size={14} className="text-red-600" />
                {layerMode === 'street' ? 'Satellite' : 'Street'}
            </button>

            {/* Radius Circle Selector (Bottom-Left) */}
            {userCoords && onChangeRadius && !selectedShop && (
                <div className="absolute bottom-5 left-3 z-[400] flex items-center gap-1 bg-white/95 backdrop-blur-md p-1 rounded-xl shadow-md border border-slate-200/80">
                    {radiusOptions.map(r => (
                        <button
                            key={r}
                            type="button"
                            onClick={() => onChangeRadius(r)}
                            className={`px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider cursor-pointer transition-all ${
                                radiusKm === r
                                    ? 'bg-blue-600 text-white shadow-sm'
                                    : 'text-slate-600 hover:bg-slate-100'
                            }`}
                        >
                            {formatRadiusLabel(r)}
                        </button>
                    ))}
                </div>
            )}

            {/* Custom Controls (Bottom-Right): Recenter, Fit All, Zoom +/- */}
            <div className="absolute bottom-5 right-3 z-[400] flex flex-col gap-2">
                <button
                    type="button"
                    onClick={handleRecenterUser}
                    title="Center on my live location"
                    aria-label="Center on my live location"
                    className="w-10 h-10 bg-white hover:bg-blue-50 text-blue-600 rounded-xl shadow-md border border-slate-200 flex items-center justify-center cursor-pointer transition-all"
                >
                    <Crosshair size={18} />
                </button>
                {shops.length > 0 && (
                    <button
                        type="button"
                        onClick={handleFitAll}
                        title="Fit all shops on screen"
                        aria-label="Fit all shops on screen"
                        className="w-10 h-10 bg-white hover:bg-slate-50 text-slate-700 rounded-xl shadow-md border border-slate-200 flex items-center justify-center cursor-pointer transition-all"
                    >
                        <Maximize2 size={16} />
                    </button>
                )}
                <div className="flex flex-col bg-white rounded-xl shadow-md border border-slate-200 overflow-hidden">
                    <button
                        type="button"
                        onClick={handleZoomIn}
                        title="Zoom in"
                        aria-label="Zoom in"
                        className="w-10 h-10 hover:bg-slate-50 text-slate-800 flex items-center justify-center border-b border-slate-100 cursor-pointer"
                    >
                        <Plus size={18} />
                    </button>
                    <button
                        type="button"
                        onClick={handleZoomOut}
                        title="Zoom out"
                        aria-label="Zoom out"
                        className="w-10 h-10 hover:bg-slate-50 text-slate-800 flex items-center justify-center cursor-pointer"
                    >
                        <Minus size={18} />
                    </button>
                </div>
            </div>
        </div>
    );
};

export default LiveShopsMap;
