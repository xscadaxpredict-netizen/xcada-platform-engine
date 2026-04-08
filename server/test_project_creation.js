const fs = require('fs');
const projectsService = require('./src/core/projects/projects.service');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function test() {
    let out = "Project Creation Verification Results:\n\n";

    const users = [
        { username: 'admin', orgId: 'aa6d6b6a-9f91-425d-9db1-80365079038c', orgType: 'provider', userId: 42, label: 'Provider (The Boss)' },
        { username: 'shashank', orgId: 'd0824b85-1ed5-430c-8194-8297c5730cba', orgType: 'broker', userId: 49, label: 'Broker (Suspended Sub)' },
        { username: 'shiva', orgId: '102ef760-709c-4604-99b9-ab0d4a07f34f', orgType: 'broker', userId: 79, label: 'Broker (Active Sub)' }
    ];

    for (const u of users) {
        out += `--- Testing ${u.label} (${u.username}) ---\n`;
        try {
            const actor = { userId: u.userId, orgId: u.orgId, orgType: u.orgType };
            const payload = { name: `Test Project ${u.username}`, maxTags: 5, maxDevices: 1 };

            const project = await projectsService.createProject(payload, actor);
            out += `SUCCESS: Project '${project.name}' created for Org ID: ${project.orgId}\n`;

            // Cleanup
            await projectsService.deleteProject(project.id, actor);
            out += `CLEANUP: Project deleted.\n`;
        } catch (e) {
            out += `EXPECTED/ERROR: ${e.message}\n`;
        }
        out += "\n";
    }

    // Cross-org creation attempt (Provider trying to create for another org)
    out += "--- Testing Cross-Org Scoping (Provider trying to create for broker org) ---\n";
    try {
        const providerContext = { userId: 42, orgId: 'aa6d6b6a-9f91-425d-9db1-80365079038c', orgType: 'provider' };
        const payload = { name: 'Evil Cross-Org Project', orgId: 'd0824b85-1ed5-430c-8194-8297c5730cba', maxTags: 0, maxDevices: 0 };

        const project = await projectsService.createProject(payload, providerContext);
        out += `RESULT: Project created for Org ID: ${project.orgId}\n`;
        if (project.orgId === providerContext.orgId) {
            out += `VERIFIED: Project was FORCED to Provider's own org.\n`;
        } else {
            out += `FAILURE: Project was created for the external org ID provided in payload!\n`;
        }

        // Cleanup
        await projectsService.deleteProject(project.id, providerContext);
    } catch (e) {
        out += `ERROR: ${e.message}\n`;
    }

    fs.writeFileSync('project_creation_verification.txt', out, 'utf8');
    process.exit(0);
}

test();
