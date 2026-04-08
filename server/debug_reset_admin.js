const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const usersService = require('./src/core/users/users.service');

const mockRuntime = {
    settings: { workDir: __dirname },
    logger: console
};

async function reset() {
    try {
        await usersService.init(mockRuntime.settings, mockRuntime.logger);

        // Reset Admin Password
        // We act as system admin (no actor check needed for internal svc call if we bypass?)
        // setUsers checks actor. If we pass null actor?
        // _validateOrgAssignment(_targetOrgId, actor) -> if (!actor) return;

        const adminUser = {
            username: 'admin',
            password: '123', // setUsers will hash it
            groups: -1 // Admin group mask
        };

        console.log('Resetting admin password...');
        // Passing null as actor to bypass checks (System Action)
        const result = await usersService.setUsers(adminUser, null);
        console.log('Admin updated:', result.username);

    } catch (e) {
        console.error('Reset Failed:', e);
    }
}

reset();
