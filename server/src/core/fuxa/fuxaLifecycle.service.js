const fuxaDockerService = require('./fuxaDocker.service');
const net = require('net');

function waitForPort(port, host = '127.0.0.1', timeoutMs = 15000, intervalMs = 200) {
    return new Promise((resolve, reject) => {
        const startTime = Date.now();
        
        function tryConnect() {
            const socket = new net.Socket();
            socket.setTimeout(1000);
            
            socket.on('connect', () => {
                socket.destroy();
                resolve();
            });
            
            socket.on('error', (err) => {
                socket.destroy();
                if (Date.now() - startTime > timeoutMs) {
                    reject(new Error(`Timeout waiting for port ${port} on ${host}`));
                } else {
                    setTimeout(tryConnect, intervalMs);
                }
            });
            
            socket.on('timeout', () => {
                socket.destroy();
                if (Date.now() - startTime > timeoutMs) {
                    reject(new Error(`Timeout waiting for port ${port} on ${host}`));
                } else {
                    setTimeout(tryConnect, intervalMs);
                }
            });
            
            socket.connect(port, host);
        }
        
        tryConnect();
    });
}

class FuxaLifecycleService {
    async startProject(orgId, projectId, limits) {
        const result = await fuxaDockerService.createAndStartContainer(orgId, projectId, limits);
        if (result && result.port) {
            try {
                await waitForPort(parseInt(result.port, 10));
            } catch (error) {
                console.warn(`[FuxaLifecycle] Warning: waitForPort timed out for project ${projectId} on port ${result.port}:`, error.message);
            }
        }
        return result;
    }

    async stopProject(projectId) {
        return await fuxaDockerService.stopContainer(projectId);
    }

    async getStatus(projectId) {
        return await fuxaDockerService.getContainerStatus(projectId);
    }

    async updateProject(orgId, projectId, limits) {
        const result = await fuxaDockerService.recreateContainer(orgId, projectId, limits);
        if (result && result.port) {
            try {
                await waitForPort(parseInt(result.port, 10));
            } catch (error) {
                console.warn(`[FuxaLifecycle] Warning: waitForPort timed out for project ${projectId} on port ${result.port}:`, error.message);
            }
        }
        return result;
    }
}

module.exports = new FuxaLifecycleService();

