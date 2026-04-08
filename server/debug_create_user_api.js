const fetch = require('node-fetch');

const API_URL = 'http://localhost:5000';

async function test() {
    try {
        // 1. Login
        console.log('Logging in...');
        const loginRes = await fetch(`${API_URL}/api/signin`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: 'admin', password: '123' }) // Assuming seed pwd
            // Or use the one from seed_users.js
        });

        if (!loginRes.ok) {
            console.error('Login failed:', await loginRes.text());
            return;
        }

        const loginData = await loginRes.json();
        const token = loginData.data.token;
        console.log('Login successful. Token obtained.');
        console.log('User OrgType:', loginData.data.orgType);

        // 2. Create User
        console.log('Creating User...');
        const payload = {
            params: {
                username: 'api_test_user_' + Date.now(),
                fullname: 'API Test User',
                password: 'password123',
                // orgId: loginData.data.orgId, 
                // We need a valid orgId. 
                // If admin has null orgId (Provider), they can create without orgId?
                // Or let's try to fetch orgs first to pick one?
                // For now, let's omit orgId if provider, or use the one from login if exists.
                orgId: loginData.data.orgId,
                groups: []
            }
        };

        // If orgId is null (Provider Admin), we might need to pick an org or create as provider user?
        // Let's assume we want to create a user in the first available org if any.

        const createRes = await fetch(`${API_URL}/api/users`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`,
                'x-access-token': token
            },
            body: JSON.stringify(payload)
        });

        if (createRes.ok) {
            console.log('Create User API Call Succeeded');
        } else {
            console.error('Create User Failed:', createRes.status, await createRes.text());
            // This error text might be an HTML error page if it crashed, or JSON error.
        }

    } catch (e) {
        console.error('Test Failed:', e);
    }
}

test();
