const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../../.env') });

const { PrismaService, UsersService, GroupsService } = require('@xplbs/rbac');

// Instantiate PrismaService
const prismaService = new PrismaService();

// Instantiate RBAC Services with shared PrismaService
const usersService = new UsersService(prismaService);
const groupsService = new GroupsService(prismaService);

module.exports = {
    prismaService,
    usersService,
    groupsService
};
