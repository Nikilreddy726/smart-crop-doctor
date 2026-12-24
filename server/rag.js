const kb = require('./data/knowledge_base.json');

const normalize = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * Check if a crop name matches an entry's verified host_crops list.
 */
const isHostCrop = (entry, cropName) => {
    if (!entry || !Array.isArray(entry.host_crops)) return false;
    const normCrop = normalize(cropName);
    if (!normCrop || normCrop === 'unknown crop' || normCrop === 'unknown object' || normCrop === 'detected plant') {
        return true; // Unknown crop — do not exclude prematurely, caller marks uncertainty
    }
    return entry.host_crops.some((h) => {
        const nh = normalize(h);
        return nh === 'all crops' || nh === normCrop || nh.includes(normCrop) || normCrop.includes(nh);
    });
};

/**
 * Retrieve a verified scientific knowledge base entry matching the disease name & crop.
 * Returns null if no verified entry exists (never fabricates fake references or dosages).
 */
const lookupDiseaseKB = (diseaseName, cropName = '') => {
    const q = normalize(diseaseName);
    if (!q || q === 'not a crop' || q === 'unknown' || q === 'unknown disease') return null;

    // 1. Exact ID or exact name match
    let match = kb.entries.find((e) => normalize(e.id) === q || normalize(e.name) === q);

    // 2. Alias match (longest alias wins to avoid weak partial collisions)
    if (!match) {
        let bestScore = 0;
        for (const entry of kb.entries) {
            const aliases = Array.isArray(entry.aliases) ? entry.aliases : [];
            for (const alias of aliases) {
                const na = normalize(alias);
                if (!na) continue;
                if (q === na || q.includes(na) || na.includes(q)) {
                    const hostBonus = cropName && isHostCrop(entry, cropName) ? 20 : 0;
                    const score = na.length + hostBonus;
                    if (score > bestScore) {
                        bestScore = score;
                        match = entry;
                    }
                }
            }
        }
    }

    if (!match) return null;
    return {
        ...match,
        host_verified: cropName ? isHostCrop(match, cropName) : true
    };
};

/**
 * Filter alternative disease candidates so cross-crop mismatches (e.g. Apple Scab on Pear)
 * are removed when we have verified host information.
 */
const filterSameCropAlternatives = (alternatives, identifiedCrop) => {
    if (!Array.isArray(alternatives)) return [];
    const normCrop = normalize(identifiedCrop);
    if (!normCrop || normCrop === 'unknown crop' || normCrop === 'unknown object') {
        return alternatives;
    }
    return alternatives.filter((alt) => {
        const entry = lookupDiseaseKB(alt?.disease, identifiedCrop);
        if (!entry) return true; // Keep unknown/unsupported disease names for honest display
        return isHostCrop(entry, identifiedCrop);
    });
};

module.exports = {
    kbMeta: kb.meta,
    isHostCrop,
    lookupDiseaseKB,
    filterSameCropAlternatives
};
