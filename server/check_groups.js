const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const { PrismaService, GroupsService } = require('@xplbs/rbac');

const prisma = new PrismaService();
const groupsService = new GroupsService(prisma);

async function check() {
    try {
        const groups = await groupsService.getAllGroups();
        console.log('Groups found:', groups.length);
        if (groups.length > 0) {
            console.log('Sample Group:', groups[0]);
            if (groups[0].un !== undefined) {
                console.log('Legacy "un" property exists.');
            } else {
                console.log('Legacy "un" property matches MISSING.');
            }
        } else {
            console.log('No groups found.');
        }
    } catch (e) {
        console.error(e);
    } finally {
        await prisma.$disconnect();
    }
}

check();
