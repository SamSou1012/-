const axios = require('axios');

async function testApi() {
  try {
    console.log('Testing backend API...');
    const response = await axios.get('http://localhost:3001/accounts');
    console.log('✅ Backend API is running!');
    console.log('Accounts count:', response.data.length);
    console.log('Sample account:', response.data[0]);
  } catch (error) {
    console.error('❌ Failed to reach backend API:', error.message);
  }
}

testApi();