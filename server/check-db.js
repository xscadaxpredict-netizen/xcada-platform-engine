const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
    const orgs = await prisma.organization.count();
    const plans = await prisma.subscriptionPlan.count();
    const users = await prisma.user.count();
    console.log(`DB Stats: Orgs(${orgs}), Plans(${plans}), Users(${users})`);
}

main()
    .catch(e => console.error(e))
    .finally(async () => await prisma.$disconnect());
