const fs = require('fs');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function check() {
    const users = await prisma.user.findMany({
        include: { organization: true }
    });
    let out = "Users:\n";
    users.forEach(u => {
        out += `- Username: ${u.username}, Role: ${u.organization?.type}, Org: ${u.organization?.name} (${u.orgId}), ID: ${u.id}\n`;
    });
    fs.writeFileSync('users_detailed_utf8.txt', out, 'utf8');
    process.exit(0);
}

check();
