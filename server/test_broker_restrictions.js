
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
        // 1. Login as Broker (Assuming 'broker_test' exists from previous steps or manual creation)
        // If not, we might need to use the provider to create one first, but let's try a known broker if possible.
        // For now, I'll assume we need to use the 'provider to create a broker' flow if I can't login.
        // But let's try to login as 'provider' first to set up the test environment properly.

        console.log('Logging in as Provider to setup...');
        const providerLogin = await request('POST', '/api/signin', { username: 'admin', password: '123' }); // default admin
        if (!providerLogin.ok) {
            console.error('Provider login failed', providerLogin.body);
            return;
        }
        const providerToken = JSON.parse(providerLogin.body).data.token;

        // Create a unique broker for this test
        const brokerName = 'TestBroker_' + Date.now();
        const brokerUser = 'broker_' + Date.now();

        console.log(`Creating Broker Org: ${brokerName}`);
        const createBrokerRes = await request('POST', '/api/organizations', {
            name: brokerName,
            type: 'broker'
        }, { 'x-access-token': providerToken });

        if (!createBrokerRes.ok) {
            console.error('Failed to create broker org', createBrokerRes.body);
            return;
        }
        const brokerOrgId = JSON.parse(createBrokerRes.body).id;

        console.log(`Creating Broker User: ${brokerUser}`);
        const createBrokerUserRes = await request('POST', '/api/users', {
            username: brokerUser,
            password: '123', // matching default for tests
            fullName: 'Test Broker User',
            orgId: brokerOrgId, // Assign to the new broker org
            role: 'admin' // or whatever logic assigns them admin rights
        }, { 'x-access-token': providerToken });

        if (!createBrokerUserRes.ok) {
            console.error('Failed to create broker user', createBrokerUserRes.body);
            return;
        }

        // Now Login as the new BROKER
        console.log('Logging in as the new Broker...');
        const brokerLogin = await request('POST', '/api/signin', { username: brokerUser, password: '123' });
        if (!brokerLogin.ok) {
            console.error('Broker login failed', brokerLogin.body);
            return;
        }
        const brokerToken = JSON.parse(brokerLogin.body).data.token;
        console.log('Broker logged in successfully.');

        // TEST 1: Broker tries to create a CLIENT Org (Should Succeed)
        console.log('Test 1: Broker creating Client Org...');
        const clientName = 'ClientOf_' + brokerName;
        const createClientRes = await request('POST', '/api/organizations', {
            name: clientName,
            type: 'client',
            parentOrgId: brokerOrgId
        }, { 'x-access-token': brokerToken });

        if (createClientRes.ok) {
            console.log('SUCCESS: Broker created Client Org.');
        } else {
            console.error('FAILURE: Broker failed to create Client Org:', createClientRes.status, createClientRes.body);
        }

        // TEST 2: Broker tries to create a BROKER Org (Should Fail)
        console.log('Test 2: Broker creating Broker Org...');
        const subBrokerName = 'SubBrokerOf_' + brokerName;
        const createSubBrokerRes = await request('POST', '/api/organizations', {
            name: subBrokerName,
            type: 'broker',
            parentOrgId: brokerOrgId
        }, { 'x-access-token': brokerToken });

        if (!createSubBrokerRes.ok && createSubBrokerRes.status === 403) {
            console.log('SUCCESS: Broker prevented from creating another Broker (403).');
        } else if (createSubBrokerRes.ok) {
            console.error('FAILURE: Broker WAS ABLE to create a Broker Org (Should be forbidden).');
        } else {
            console.log('INFO: Broker creation failed with:', createSubBrokerRes.status);
        }

        // TEST 3: Broker tries to create a USER (Should Succeed)
        console.log('Test 3: Broker creating User...');
        const subUser = 'user_of_' + brokerUser;
        const createUserRes = await request('POST', '/api/users', {
            username: subUser,
            password: '123',
            fullName: 'Sub User',
            orgId: brokerOrgId
        }, { 'x-access-token': brokerToken });

        if (createUserRes.ok) {
            console.log('SUCCESS: Broker created User.');
        } else {
            console.error('FAILURE: Broker failed to create User:', createUserRes.status, createUserRes.body);
        }

    } catch (e) {
        console.error('Test Error:', e);
    }
}

test();
