const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function list() {
    const users = await prisma.user.findMany({
        select: { username: true }
    });
    console.log('--- USERNAMES IN PRISMA ---');
    users.forEach(u => console.log(u.username));
    console.log('---------------------------');
}

list().catch(console.error).finally(() => prisma.$disconnect());
