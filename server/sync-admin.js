const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const bcrypt = require('bcryptjs');

async function sync() {
    // 1. Get Provider Org
    let providerOrg = await prisma.organization.findFirst({
        where: { type: 'provider' }
    });

    if (!providerOrg) {
        console.log('Provider Org not found, creating one...');
        providerOrg = await prisma.organization.create({
            data: {
                name: 'Super Admin Org',
                type: 'provider',
                status: 'active'
            }
        });
    }
    console.log('Provider Org ID:', providerOrg.id);

    // 2. Check Admin User
    const admin = await prisma.user.findUnique({ where: { username: 'admin' } });
    if (!admin) {
        console.log('Creating admin user in Prisma...');
        const hashedPassword = bcrypt.hashSync('123456', 10);
        const newAdmin = await prisma.user.create({
            data: {
                username: 'admin',
                password: hashedPassword,
                fullName: 'Administrator',
                orgId: providerOrg.id,
                info: '{}'
            }
        });
        console.log('Admin user created:', newAdmin.username);

        // 3. Assign to Admin Group if exists
        const adminGroup = await prisma.group.findFirst({ where: { name: { contains: 'Admin' } } });
        if (adminGroup) {
            await prisma.userGroup.create({
                data: {
                    userId: newAdmin.id,
                    groupId: adminGroup.id
                }
            });
            console.log('Assigned admin to group:', adminGroup.name);
        }
    } else {
        console.log('Admin user already exists in Prisma.');
    }
}

sync().catch(console.error).finally(() => prisma.$disconnect());
