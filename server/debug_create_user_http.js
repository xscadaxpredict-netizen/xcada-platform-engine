const http = require('http');

function request(options, data) {
    return new Promise((resolve, reject) => {
        const req = http.request(options, (res) => {
            let body = '';
            res.on('data', (chunk) => body += chunk);
            res.on('end', () => resolve({ status: res.statusCode, body: body }));
        });
        req.on('error', (e) => reject(e));
        if (data) req.write(JSON.stringify(data));
        req.end();
    });
}

async function test() {
    try {
        console.log('Logging in...');
        const loginRes = await request({
            hostname: 'localhost',
            port: 5000,
            path: '/api/signin',
            method: 'POST',
            headers: { 'Content-Type': 'application/json' }
        }, { username: 'admin', password: '123' });

        if (loginRes.status !== 200) {
            console.error('Login Failed:', loginRes.status, loginRes.body);
            return;
        }

        const loginData = JSON.parse(loginRes.body);
        const token = loginData.data.token;
        const orgId = loginData.data.orgId; // might be null for admin
        console.log('Login successful. Token obtained.');

        console.log('Creating User...');
        const userPayload = {
            params: {
                username: 'api_http_user_' + Date.now(),
                fullname: 'API HTTP User',
                password: 'password123',
                orgId: orgId, // Pass null if provider
                groups: []
            }
        };

        const createRes = await request({
            hostname: 'localhost',
            port: 5000,
            path: '/api/users',
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            }
        }, userPayload);

        console.log('Create User Status:', createRes.status);
        console.log('Create User Body:', createRes.body);

    } catch (e) {
        console.error('Test Failed:', e);
    }
}

test();
