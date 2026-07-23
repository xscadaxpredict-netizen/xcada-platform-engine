const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
    console.log('Seeding Xcada RBAC Module and Permissions...');
    
    // 1. Create or ensure Xcada Module exists
    const xcadaModule = await prisma.module.upsert({
        where: { name: 'xcada' },
        update: {},
        create: { name: 'xcada' }
    });

    // 2. Create Permissions
    const permissions = [
        { name: 'view' },
        { name: 'operate' },
        { name: 'design' },
        { name: 'controls' }
    ];

    const permMap = {};
    for (const p of permissions) {
        const perm = await prisma.modulePermission.upsert({
            where: { name: p.name },
            update: {},
            create: { name: p.name }
        });
        permMap[p.name] = perm;
        
        // Link to module if not linked
        const mp = await prisma.moduleJunction.findFirst({
            where: { moduleId: xcadaModule.id, permissionId: perm.id }
        });
        
        if (!mp) {
            await prisma.moduleJunction.create({
                data: {
                    moduleId: xcadaModule.id,
                    permissionId: perm.id
                }
            });
        }
    }
    console.log('Created Xcada permissions: view, operate, design, controls');

    // 3. Create Default Groups (Roles)
    const roles = [
        { name: 'Manager', permissions: ['view', 'operate', 'design', 'controls'], un: 16 },
        { name: 'Engineer', permissions: ['view', 'operate', 'design'], un: 4 },
        { name: 'Operator', permissions: ['view', 'operate'], un: 2 },
        { name: 'Viewer', permissions: ['view'], un: 1 }
    ];

    for (const role of roles) {
        let group = await prisma.group.findFirst({
            where: { name: role.name } // System-level default groups
        });

        if (!group) {
            group = await prisma.group.create({
                data: {
                    name: role.name,
                    un: role.un
                }
            });
            console.log(`Created group: ${role.name}`);
        }

        // Assign ModulePermissions to Group
        for (const permName of role.permissions) {
            const gmp = await prisma.groupModulePermission.findFirst({
                where: { groupId: group.id, moduleId: xcadaModule.id, permissionId: permMap[permName].id }
            });
            
            if (!gmp) {
                await prisma.groupModulePermission.create({
                    data: {
                        groupId: group.id,
                        moduleId: xcadaModule.id,
                        permissionId: permMap[permName].id
                    }
                });
            }
        }
    }
    
    console.log('RBAC Seeding complete!');
}

main()
  .then(async () => {
    await prisma.$disconnect()
  })
  .catch(async (e) => {
    console.error(e)
    await prisma.$disconnect()
    process.exit(1)
  });
