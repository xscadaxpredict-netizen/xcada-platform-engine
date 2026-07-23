const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function run() {
    await prisma.groupJunction.deleteMany({
        where: { groupId: { in: [2, 3, 4] } }
    });
    await prisma.projectUser.deleteMany({
        where: { groupId: { in: [2, 3, 4] } }
    });
    await prisma.userGroup.deleteMany({
        where: { groupId: { in: [2, 3, 4] } }
    });
    await prisma.group.deleteMany({
        where: { id: { in: [2, 3, 4] } }
    });
    console.log("Old duplicate groups removed.");
}
run().finally(() => {
    prisma.$disconnect();
});
