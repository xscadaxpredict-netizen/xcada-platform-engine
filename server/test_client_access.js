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
        console.log('1. Admin Login...');
        const loginRes = await request('POST', '/api/signin', { username: 'admin', password: '123456' });

        if (!loginRes.ok) {
            console.log('Admin login failed: ' + loginRes.status + ' ' + loginRes.body);
            return;
        }
        const adminData = JSON.parse(loginRes.body);
        const adminToken = adminData.data.token;
        console.log('Admin Token Obtain. OrgType:', adminData.data.orgType);

        // 2a. Find/Create Client Org
        console.log('2a. FINDING CLIENT ORG...');
        let clientOrg;

        const orgsRes = await request('GET', '/api/organizations', null, { 'x-access-token': adminToken });
        if (orgsRes.ok) {
            const orgs = JSON.parse(orgsRes.body);
            clientOrg = orgs.find(o => o.type === 'client');
        }

        if (!clientOrg) {
            console.log('Creating new Client Org...');
            const createOrgRes = await request('POST', '/api/organizations', {
                name: 'Test Client Org ' + Date.now(),
                type: 'client',
                parentOrgId: adminData.data.orgId // Assuming admin is provider
            }, { 'x-access-token': adminToken });

            if (createOrgRes.ok) clientOrg = JSON.parse(createOrgRes.body);
            else {
                console.error('Failed to create org: ' + createOrgRes.body);
                return;
            }
        }
        console.log('Target Client Org:', clientOrg.id);

        // 2b. Create Client User
        const clientUsername = 'client_test_' + Date.now();
        console.log('2b. Creating Client User:', clientUsername);
        const createUserRes = await request('POST', '/api/users', {
            params: {
                username: clientUsername,
                fullname: 'Test Client',
                password: '123',
                orgId: clientOrg.id,
                groups: []
            }
        }, { 'x-access-token': adminToken });

        if (!createUserRes.ok) {
            console.error('Failed to create user: ' + createUserRes.body);
            // Verify if user already exists? assume new username.
            return;
        }

        // 3. Login as Client
        console.log('3. Logging in as Client...');
        const clientLoginRes = await request('POST', '/api/signin', { username: clientUsername, password: '123' });
        if (!clientLoginRes.ok) {
            console.error('Client login failed: ' + clientLoginRes.body);
            return;
        }
        const clientData = JSON.parse(clientLoginRes.body);
        const clientToken = clientData.data.token;
        console.log('Client OrgType:', clientData.data.orgType);

        // 4. Client GET Users
        console.log('4. Client GET /api/users...');
        const getUsersRes = await request('GET', '/api/users', null, { 'x-access-token': clientToken });
        console.log('GET Users Status:', getUsersRes.status);
        if (getUsersRes.ok) {
            const users = JSON.parse(getUsersRes.body);
            console.log('Client can see users count:', users.length);
        } else {
            console.log('Error Body:', getUsersRes.body);
        }

        // 5. Client Create User
        console.log('5. Client POST /api/users...');
        const subUserRes = await request('POST', '/api/users', {
            params: {
                username: clientUsername + '_sub',
                fullname: 'Sub Client',
                password: '123',
                orgId: clientOrg.id,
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
