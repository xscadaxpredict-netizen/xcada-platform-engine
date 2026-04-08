const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function check() {
    try {
        const plans = await prisma.subscriptionPlan.findMany();
        console.log('Plans:', plans.length);
        if (plans.length === 0) {
            console.log('No plans found. Seeding default plan...');
            await prisma.subscriptionPlan.create({
                data: {
                    name: 'Free Trial',
                    description: 'A free trial plan',
                    price: 0,
                    currency: 'USD',
                    featuresJson: JSON.stringify({ durationDays: 30, maxUsers: 5, maxDevices: 10 }),
                    status: 'active'
                }
            });
            console.log('Default plan seeded.');
        } else {
            console.log('Plans exist:', plans.map(p => p.name));
        }
    } catch (e) {
        console.error(e);
    } finally {
        await prisma.$disconnect();
    }
}

check();
