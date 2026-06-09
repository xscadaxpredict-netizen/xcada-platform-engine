const axios = require('axios');
const fs = require('fs');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();
const rbacManager = require('../rbac/rbac.service');
const prisma = rbacManager.prismaService;
const fuxaDockerService = require('./fuxaDocker.service');

const RUNTIME_DATA_ROOT = path.resolve(__dirname, '../../../../runtime-data');

function isUserDevice(device) {
    return device && device.id !== '0' && device.type !== 'FuxaServer' && device.type !== 'internal';
}

function isUserTag(tag) {
    return tag && (tag.sysType === undefined || tag.sysType === null);
}

function countUserTags(devices) {
    return devices.reduce((total, device) => {
        return total + Object.values(device.tags || {}).filter(isUserTag).length;
    }, 0);
}

function all(db, sql) {
    return new Promise((resolve, reject) => {
        db.all(sql, (err, rows) => err ? reject(err) : resolve(rows));
    });
}

class UsageSyncService {
    constructor() {
        this.interval = null;
    }

    startSync(intervalMs = 60000) {
        if (this.interval) return;
        this.interval = setInterval(() => this.syncAllProjects(), intervalMs);
        console.log('Usage Sync Service started');
    }

    stopSync() {
        if (this.interval) {
            clearInterval(this.interval);
            this.interval = null;
        }
    }

    async syncAllProjects() {
        try {
            // Find all active projects from the DB
            const activeProjects = await prisma.project.findMany({
                where: { status: 'active' } // example condition
            });

            for (const project of activeProjects) {
                await this.syncProject(project.id);
            }
        } catch (error) {
            console.error('Error during global usage sync:', error.message);
        }
    }

    async syncProject(projectId) {
        try {
            const usage = await this.getProjectUsage(projectId);
            if (!usage) return;

            await prisma.project.update({
                where: { id: projectId },
                data: {
                    usedTags: usage.used?.tags || 0,
                    usedDevices: usage.used?.devices || 0,
                    usedViews: usage.used?.views || 0
                }
            });
        } catch (error) {
            // It might be down or not responding yet
        }
    }

    async getProjectUsage(projectId) {
        const httpUsage = await this.getProjectUsageFromContainer(projectId);
        if (httpUsage) return httpUsage;
        return await this.getProjectUsageFromDatabase(projectId);
    }

    async getProjectUsageFromContainer(projectId) {
        try {
            const hostPort = await fuxaDockerService.getContainerPort(projectId);
            if (!hostPort) return null;

            const containerUrl = `http://127.0.0.1:${hostPort}/internal/usage`;
            const response = await axios.get(containerUrl, { timeout: 5000 });
            return response.data;
        } catch (error) {
            return null;
        }
    }

    async getProjectUsageFromDatabase(projectId) {
        const project = await prisma.project.findUnique({ where: { id: projectId } });
        if (!project) return null;

        const dbPath = path.join(
            RUNTIME_DATA_ROOT,
            `org-${project.orgId}`,
            `project-${project.id}`,
            'appdata',
            'project.fuxap.db'
        );
        if (!fs.existsSync(dbPath)) return null;

        return await new Promise((resolve, reject) => {
            const db = new sqlite3.Database(dbPath, sqlite3.OPEN_READONLY, async (err) => {
                if (err) {
                    reject(err);
                    return;
                }

                try {
                    db.run('PRAGMA busy_timeout = 5000;');
                    const viewRows = await all(db, 'SELECT COUNT(*) AS count FROM views');
                    const deviceRows = await all(db, 'SELECT value FROM devices');
                    const devices = deviceRows
                        .map(row => {
                            try { return JSON.parse(row.value); } catch { return null; }
                        })
                        .filter(isUserDevice);

                    resolve({
                        used: {
                            views: viewRows[0]?.count || 0,
                            devices: devices.length,
                            tags: countUserTags(devices)
                        }
                    });
                } catch (error) {
                    reject(error);
                } finally {
                    db.close();
                }
            });
        });
    }
}

module.exports = new UsageSyncService();
