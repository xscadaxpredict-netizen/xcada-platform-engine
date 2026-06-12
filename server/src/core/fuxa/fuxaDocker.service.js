const Docker = require('dockerode');
const docker = new Docker();
const path = require('path');
const fs = require('fs');


    



/**
 * Ensures all runtime folders exist for a project
 */
function ensureProjectRuntimeDirs(orgId, projectId) {
    const basePath = path.resolve(
        __dirname,
        '../../../../runtime-data',
        `org-${orgId}`,
        `project-${projectId}`
    );

    const folders = {
        base: basePath,
        db: path.join(basePath, 'db'),
        appdata: path.join(basePath, 'appdata'),
        logs: path.join(basePath, 'logs'),
        images: path.join(basePath, 'images'),
    };

    Object.values(folders).forEach((folder) => {
        if (!fs.existsSync(folder)) {
            fs.mkdirSync(folder, { recursive: true });
        }
    });

    return folders;
}



class FuxaDockerService {

    async createAndStartContainer(orgId, projectId, limits = {}) {
        const containerName = `fuxa-project-${projectId}`;

        const runtimeDirs = ensureProjectRuntimeDirs(orgId, projectId);


        // Resource limits
        const maxMemoryBytes = (limits.memoryMB || 512) * 1024 * 1024;


        const containerConfig = {
            Image: 'custom-fuxa:latest',

            name: containerName,



            ExposedPorts: {
                '1881/tcp': {}
            },

            HostConfig: {

                // IMPORTANT: FULL RUNTIME ISOLATION
                Binds: [

                    // SQLite DBs
                    `${runtimeDirs.db}:/usr/src/app/FUXA/server/_db`,

                    // Project runtime/app state
                    `${runtimeDirs.appdata}:/usr/src/app/FUXA/server/_appdata`,

                    // Logs
                    `${runtimeDirs.logs}:/usr/src/app/FUXA/server/_logs`,

                    // Images/uploads
                    `${runtimeDirs.images}:/usr/src/app/FUXA/server/_images`,
                ],
                PortBindings: {
                    '1881/tcp': [{ HostPort: '0' }]
                },

                RestartPolicy: {
                    Name: 'unless-stopped'
                },

                Memory: maxMemoryBytes,

            }
        };

        try {

            // Check if container already exists
            const existing = await docker
                .getContainer(containerName)
                .inspect()
                .catch(() => null);

            if (existing) {

                const container = docker.getContainer(containerName);

                if (!existing.State.Running) {
                    await container.start();
                }

                const info = await container.inspect();

                const portBindings =
                    info.NetworkSettings.Ports?.['1881/tcp'];

                const hostPort =
                    portBindings?.[0]?.HostPort || null;

                return {
                    container,
                    port: hostPort
                };
            }

            // Create new isolated container
            const container = await docker.createContainer(containerConfig);

            await container.start();

            const info = await container.inspect();

            const portBindings =
                info.NetworkSettings.Ports?.['1881/tcp'];

            const hostPort =
                portBindings?.[0]?.HostPort || null;

            return {
                container,
                port: hostPort
            };

        } catch (error) {

            console.error(
                `Error creating FUXA container for project ${projectId}:`,
                error
            );

            throw error;
        }
    }

    async getContainerStatus(projectId) {

        const containerName = `fuxa-project-${projectId}`;

        try {

            const container = docker.getContainer(containerName);

            const info = await container.inspect();

            return {
                status: info.State.Status,
                running: info.State.Running,
                error: info.State.Error,
                startedAt: info.State.StartedAt
            };

        } catch (error) {

            if (error.statusCode === 404) {
                return {
                    status: 'not_found',
                    running: false
                };
            }

            throw error;
        }
    }

    async getContainerPort(projectId) {
        const containerName = `fuxa-project-${projectId}`;

        try {
            const container = docker.getContainer(containerName);
            const info = await container.inspect();
            const portBindings = info.NetworkSettings.Ports['1881/tcp'];
            return portBindings?.[0]?.HostPort || null;
        } catch (error) {
            if (error.statusCode === 404) {
                return null;
            }
            throw error;
        }
    }

    async stopContainer(projectId) {

        const containerName = `fuxa-project-${projectId}`;

        try {

            const container = docker.getContainer(containerName);

            await container.stop();

        } catch (error) {

            if (
                error.statusCode !== 404 &&
                error.statusCode !== 304
            ) {

                console.error(
                    `Error stopping container ${containerName}:`,
                    error
                );

                throw error;
            }
        }
    }
}

module.exports = new FuxaDockerService();
