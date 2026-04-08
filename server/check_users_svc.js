const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const usersService = require('./src/core/users/users.service');

const mockRuntime = {
    settings: { workDir: __dirname },
    logger: console
};

async function check() {
    try {
        await usersService.init(mockRuntime.settings, mockRuntime.logger);

        const actor = {
            orgType: 'provider',
            orgId: null, // Admin usually has null orgId or specific one
            username: 'admin'
        };

        console.log('Fetching users with actor:', actor);
        const users = await usersService.getUsers({}, actor);
        console.log('Result:', users);

        if (users) {
            console.log('Found users:', users.length);
            console.log('First user:', users[0]);
        } else {
            console.log('No users returned (null).');
        }

    } catch (e) {
        console.error('Error:', e);
    }
}

check();
