const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const usersService = require('./src/core/users/users.service');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const mockRuntime = {
    settings: { workDir: __dirname },
    logger: console
};

async function debugCreate() {
    try {
        await usersService.init(mockRuntime.settings, mockRuntime.logger);

        // 1. Fetch a valid Organization to assign
        const org = await prisma.organization.findFirst();
        if (!org) {
            console.error('No organizations found. Cannot test user creation with orgId.');
            return;
        }
        console.log('Using Organization:', org.id, org.name);

        // 2. Mock Actor (Provider Admin)
        const actor = {
            orgType: 'provider',
            orgId: org.id,
            username: 'admin',
            role: 'admin'
        };

        // 3. Mock User Data
        const newUser = {
            username: 'test_user_' + Date.now(),
            fullname: 'Test User',
            password: 'password123',
            orgId: org.id,
            groups: [] // Empty groups for now
        };

        console.log('Attempting to create user:', newUser.username);
        const result = await usersService.setUsers(newUser, actor);
        console.log('User created successfully:', result.username, result.id);

    } catch (e) {
        console.error('Create User Failed:', e);
        // Log full error details
        if (e.meta) console.error('Prisma Meta:', e.meta);
    } finally {
        await prisma.$disconnect();
    }
}

debugCreate();
