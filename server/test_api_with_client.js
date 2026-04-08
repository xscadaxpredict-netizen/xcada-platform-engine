/* eslint-disable no-console */
const http = require('http');

const API_PORT = 5000;
const API_HOST = 'localhost';

function request(method, path, body = null, headers = {}) {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: API_HOST,
            port: API_PORT,
            path: path,
            method: method,
            headers: {
                'Content-Type': 'application/json',
                ...headers
            }
        };

        const req = http.request(options, (res) => {
            let data = '';
            res.on('data', (chunk) => {
                data += chunk;
            });
            res.on('end', () => {
                resolve({
                    status: res.statusCode,
                    headers: res.headers,
                    body: data,
                    ok: res.statusCode >= 200 && res.statusCode < 300
                });
            });
        });

        req.on('error', (e) => {
            reject(e);
        });

        if (body) {
            req.write(typeof body === 'string' ? body : JSON.stringify(body));
        }
        req.end();
    });
}

async function test() {
    try {
        const clientUsername = 'client_test_fixed';
        const clientPassword = '123';

        // 3. Login as Client
        console.log('Logging in as Client:', clientUsername);
        const clientLoginRes = await request('POST', '/api/signin', { username: clientUsername, password: clientPassword });
        if (!clientLoginRes.ok) {
            console.error('Client login failed: ' + clientLoginRes.body);
            return;
        }
        const clientData = JSON.parse(clientLoginRes.body);
        const clientToken = clientData.data.token;
        console.log('Client Token obtained. OrgType:', clientData.data.orgType);
        console.log('Client OrgId:', clientData.data.orgId);


        // 4. Client GET Users
        console.log('Client GET /api/users...');
        const getUsersRes = await request('GET', '/api/users', null, { 'x-access-token': clientToken });
        console.log('GET Users Status:', getUsersRes.status);
        if (getUsersRes.ok) {
            const users = JSON.parse(getUsersRes.body);
            console.log('Client can see users count:', users.length);
        } else {
            console.log('Error Body:', getUsersRes.body);
        }

        // 5. Client Create User (in own org)
        console.log('Client POST /api/users (Create new user in own org)...');
        const subUserRes = await request('POST', '/api/users', {
            params: {
                username: clientUsername + '_sub_' + Date.now(),
                fullname: 'Sub Client Fixed',
                password: '123',
                orgId: clientData.data.orgId, // Must be same org
                groups: []
            }
        }, { 'x-access-token': clientToken });

        console.log('POST Users Status:', subUserRes.status);
        if (subUserRes.ok) {
            console.log('Client successfully created a user!');
        } else {
            console.log('Error Body:', subUserRes.body);
        }

    } catch (e) {
        console.error('Script Error:', e);
    }
}

test();
