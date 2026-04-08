const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function check() {
    try {
        const adminGroup = await prisma.group.findUnique({ where: { name: 'admin' } });
        console.log('Admin Group:', adminGroup);
    } catch (e) {
        console.error(e);
    } finally {
        await prisma.$disconnect();
    }
}

check();
