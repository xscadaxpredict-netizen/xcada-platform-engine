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

        console.log('Logging in as Client:', clientUsername);
        const clientLoginRes = await request('POST', '/api/signin', { username: clientUsername, password: clientPassword });
        if (!clientLoginRes.ok) {
            console.error('Client login failed: ' + clientLoginRes.body);
            return;
        }
        const clientData = JSON.parse(clientLoginRes.body);
        const clientToken = clientData.data.token;
        console.log('Client Token obtained.');

        // 1. Get Subscriptions
        console.log('GET /api/org-subscriptions...');
        const subRes = await request('GET', '/api/org-subscriptions', null, { 'x-access-token': clientToken });
        if (subRes.ok) {
            const subs = JSON.parse(subRes.body);
            console.log('Subscriptions found:', subs.length);
            if (subs.length > 0) {
                const s = subs[0];
                console.log('First Sub Plan:', s.plan ? s.plan.name : 'N/A');
                console.log('Usage Params:',
                    'UsedProjects:', s.usedProjects,
                    'UsedTags:', s.usedTags,
                    'UsedDevices:', s.usedDevices
                );
            }
        } else {
            console.log('Error getting subs:', subRes.body);
        }

        // 2. Get Projects
        console.log('GET /api/projects...');
        const projRes = await request('GET', '/api/projects', null, { 'x-access-token': clientToken });
        if (projRes.ok) {
            const projs = JSON.parse(projRes.body);
            console.log('Projects found:', projs.length);
        } else {
            console.log('Error getting projects:', projRes.body);
        }

    } catch (e) {
        console.error('Script Error:', e);
    }
}

test();
