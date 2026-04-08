const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function update() {
    try {
        const adminGroup = await prisma.group.update({
            where: { id: 1 },
            data: { un: 255 }
        });
        console.log('Admin Group Updated:', adminGroup);
    } catch (e) {
        console.error(e);
    } finally {
        await prisma.$disconnect();
    }
}

update();
