const fs = require('fs');
const orgSubscriptionsService = require('./src/core/orgSubscriptions/orgSubscriptions.service');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function test() {
    const orgs = await prisma.organization.findMany({ where: { type: 'broker' } });
    let out = "Capacity:\n";
    for (const org of orgs) {
        try {
            const cap = await orgSubscriptionsService.getBrokerCapacity(org.id);
            out += `Org: ${org.name} (${org.id}) -> \n${JSON.stringify(cap, null, 2)}\n`;
        } catch (e) {
            out += `Org: ${org.name} (${org.id}) -> Error: ${e.message}\n`;
        }
    }
    fs.writeFileSync('capacity_out.txt', out, 'utf8');
    process.exit(0);
}

test();
