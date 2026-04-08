const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const bcrypt = require('bcryptjs');

async function main() {
    try {
        console.log('Connecting to DB...');
        // 1. Find/Create Client Org
        let clientOrg = await prisma.organization.findFirst({ where: { type: 'client' } });

        if (!clientOrg) {
            const provider = await prisma.organization.findFirst({ where: { type: 'provider' } });
            if (!provider) throw new Error("No provider org found");

            console.log('Creating Client Org...');
            clientOrg = await prisma.organization.create({
                data: {
                    name: 'DB Test Client Org ' + Date.now(),
                    type: 'client',
                    status: 'active',
                    parentOrgId: provider.id
                }
            });
        }
        console.log('Using Client Org:', clientOrg.id, clientOrg.name);

        // 2. Create User
        const username = 'client_test_fixed';
        const password = '123';
        const hashedPassword = bcrypt.hashSync(password, 10);

        const user = await prisma.user.create({
            data: {
                username: username,
                fullName: 'DB Test Client User',
                password: hashedPassword,
                orgId: clientOrg.id,
                // groups relation create? No groups.
            }
        });

        console.log('CREATED_USER_JSON:' + JSON.stringify({ username, password, orgId: clientOrg.id }));

    } catch (e) {
        console.error(e);
    } finally {
        await prisma.$disconnect();
    }
}

main();
