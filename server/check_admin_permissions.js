const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function check() {
    try {
        // 1. Check Admin User
        const admin = await prisma.user.findUnique({
            where: { username: 'admin' },
            include: {
                groups: { include: { group: true } }
            }
        });

        if (!admin) {
            console.log('Admin user not found in Prisma.');
        } else {
            console.log('Admin User:', admin.username);
            console.log('Admin Groups:', admin.groups.map(ug => ug.group.name));
        }

        // 2. Check Admin Group
        const adminGroup = await prisma.group.findUnique({ where: { name: 'admin' } });
        console.log('Admin Group in DB:', adminGroup);

    } catch (e) {
        console.error(e);
    } finally {
        await prisma.$disconnect();
    }
}

check();
