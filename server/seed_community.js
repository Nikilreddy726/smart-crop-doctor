const axios = require('axios');

const API_URL = 'http://localhost:5000/api/community';

const posts = [
    {
        author: "Ramesh Kumar",
        type: "disease",
        crops: ["Tomato"],
        location: "Kolar, Karnataka",
        content: "My lower tomato leaves have dark brown spots with concentric rings and yellow edges. Should I spray Mancozeb or neem oil first?",
        sampleComments: [
            { author: "Dr. Ananya Rao", verified: true, text: "Sounds like Early Blight. Remove infected lower leaves first, then spray Mancozeb 75% WP (2.5 g/L) in the evening. Avoid overhead watering." }
        ],
        markFirstSolved: true
    },
    {
        author: "Lakshmi Devi",
        type: "tip",
        crops: ["Paddy", "Chilli"],
        location: "Guntur, Andhra Pradesh",
        content: "Tip before heavy rain: clear field drainage channels early and avoid top-dressing urea right before downpours. It saves both fertilizer cost and reduces bacterial blight risk.",
        sampleComments: []
    },
    {
        author: "Suresh Patel",
        type: "help",
        crops: ["Cotton"],
        location: "Surat, Gujarat",
        content: "Seeing sticky white coating and small whiteflies under my cotton leaves. Has anyone used yellow sticky traps along with neem oil spray?",
        sampleComments: [
            { author: "Vijay Deshmukh", text: "Yes! Put 12 yellow sticky traps per acre plus 3 ml/L cold-pressed neem oil early morning. It reduced whiteflies noticeably in 5 days." }
        ]
    },
    {
        author: "Harpreet Singh",
        type: "success",
        crops: ["Wheat"],
        location: "Ludhiana, Punjab",
        content: "Switched to balanced soil-test NPK and Trichoderma seed treatment this season. Crop stand is stronger and I cut fungicide sprays in half!",
        sampleComments: []
    },
    {
        author: "Meena Reddy",
        type: "discussion",
        crops: ["Maize", "Groundnut"],
        location: "Warangal, Telangana",
        content: "Which short-duration hybrid varieties gave the best yield in your district during low-rainfall months?",
        sampleComments: []
    },
    {
        author: "Prakash Nair",
        type: "disease",
        crops: ["Potato"],
        location: "Hassan, Karnataka",
        content: "Cloudy and foggy mornings here — noticing dark water-soaked patches spreading fast on potato leaf tips. Any urgent preventive spray?",
        sampleComments: []
    }
];

const seed = async () => {
    console.log("Seeding community forum...");
    for (const post of posts) {
        try {
            const { sampleComments = [], markFirstSolved = false, ...payload } = post;
            const res = await axios.post(API_URL, payload);
            const createdId = res.data?.id;
            console.log(`Posted: ${post.content.substring(0, 40)}...`);

            if (createdId && sampleComments.length > 0) {
                for (const c of sampleComments) {
                    await axios.post(`${API_URL}/${createdId}/comment`, c);
                }
                if (markFirstSolved) {
                    await axios.post(`${API_URL}/${createdId}/solve`, { commentIndex: 0 });
                }
            }
        } catch (error) {
            console.error(`Failed to post: ${error.message}`);
            if (error.code === 'ECONNREFUSED') {
                console.error("Make sure the server is running on port 5000!");
                process.exit(1);
            }
        }
    }
    console.log("Seeding complete!");
};

seed();
