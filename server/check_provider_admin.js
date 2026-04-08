const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const bcrypt = require('bcryptjs');

async function check() {
    try {
        const user = await prisma.user.findUnique({
            where: { username: 'provider_admin' },
            include: { groups: true }
        });
        console.log('User found:', user);
        if (user) {
            const match = await bcrypt.compare('admin123', user.password);
            console.log('Password match:', match);
        }
    } catch (e) {
        console.error(e);
    } finally {
        await prisma.$disconnect();
    }
}

check();
