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

    async createAndStartContainer(orgId, projectId, limits = {}, overrideImageName = null) {
        const containerName = `fuxa-project-${projectId}`;

        const runtimeDirs = ensureProjectRuntimeDirs(orgId, projectId);


        // Resource limits
        const maxMemoryBytes = (limits.memoryMB || 512) * 1024 * 1024;
        const imageName = overrideImageName || process.env.FUXA_IMAGE_NAME || 'xcada:image';

        const containerConfig = {
            Image: imageName,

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

            // Ensure image is available locally, pull if not
            const images = await docker.listImages();
            const hasImage = images.some(img => img.RepoTags && img.RepoTags.includes(imageName));
            if (!hasImage) {
                console.log(`[FuxaDocker] Image ${imageName} not found locally. Attempting to pull...`);
                await new Promise((resolve, reject) => {
                    docker.pull(imageName, (err, stream) => {
                        if (err) return reject(err);
                        docker.modem.followProgress(stream, onFinished, onProgress);
                        function onFinished(err, output) {
                            if (err) return reject(err);
                            resolve(output);
                        }
                        function onProgress(event) {}
                    });
                });
            }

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

    async recreateContainer(orgId, projectId, limits = {}) {
        const containerName = `fuxa-project-${projectId}`;

        try {
            // Check if container already exists
            const existing = await docker
                .getContainer(containerName)
                .inspect()
                .catch(() => null);

            let existingImageName = null;
            if (existing) {
                existingImageName = existing.Config.Image;
                const container = docker.getContainer(containerName);

                if (existing.State.Running) {
                    console.log(`[FuxaDocker] Stopping outdated container for project ${projectId}...`);
                    await container.stop();
                }

                console.log(`[FuxaDocker] Removing outdated container for project ${projectId}...`);
                await container.remove();
            }

            console.log(`[FuxaDocker] Recreating container for project ${projectId} with newest image...`);

            // Recreate using existing function, it will mount the same volumes
            return await this.createAndStartContainer(orgId, projectId, limits, existingImageName);

        } catch (error) {
            console.error(
                `Error recreating FUXA container for project ${projectId}:`,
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
            
            let isOutdated = false;
            try {
                // Dynamically read the image name/tag this container was originally started with
                // e.g. "custom-fuxa:latest" or "nishanthxcada:latest"
                const imageName = info.Config.Image;
                
                if (imageName) {
                    const latestImage = docker.getImage(imageName);
                    const imageInfo = await latestImage.inspect();
                    // info.Image is the actual SHA hash the container is currently running.
                    // If the tag now points to a new SHA, it's outdated.
                    if (imageInfo && imageInfo.Id !== info.Image) {
                        isOutdated = true;
                    }
                }
            } catch (err) {
                // Ignore if image not found
            }

            return {
                status: info.State.Status,
                running: info.State.Running,
                error: info.State.Error,
                startedAt: info.State.StartedAt,
                isOutdated: isOutdated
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
