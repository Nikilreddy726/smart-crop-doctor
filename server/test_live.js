const axios = require('axios');

async function test() {
    try {
        const response = await axios.post('https://crop-backend-avko.onrender.com/api/auth/forgot-password-phone', {
            phone: '8341965070'
        });
        console.log("Success Response:", response.status, response.data);
    } catch (error) {
        console.log("Error Response Status:", error.response?.status);
        console.log("Error Response Data:", error.response?.data);
        console.log("Error Message:", error.message);
    }
}

test();
