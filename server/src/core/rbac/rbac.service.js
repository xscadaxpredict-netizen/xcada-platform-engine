const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../../.env') });

const { UsersService, GroupsService } = require('@xplbs/rbac');
const { PrismaClient } = require('@prisma/client');

// Instantiate PrismaService
const prismaService = new PrismaClient();

// Instantiate RBAC Services with shared PrismaService
const usersService = new UsersService(prismaService);
const groupsService = new GroupsService(prismaService);

module.exports = {
    prismaService,
    usersService,
    groupsService
};
