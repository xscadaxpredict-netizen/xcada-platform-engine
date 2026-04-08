const fs = require('fs');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function check() {
    const subs = await prisma.orgSubscription.findMany({
        include: { organization: true, plan: true }
    });
    let out = "All Subs:\n";
    subs.forEach(s => {
        out += `- Org: ${s.organization?.name} (${s.orgId}), Plan: ${s.plan?.name}, Status: ${s.status}, EndAt: ${s.endAt}, Now: ${new Date()}\n`;
    });
    fs.writeFileSync('subs_utf8.txt', out, 'utf8');
    process.exit(0);
}

check();
