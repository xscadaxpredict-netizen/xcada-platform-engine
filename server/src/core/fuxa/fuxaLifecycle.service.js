const fuxaDockerService = require('./fuxaDocker.service');

class FuxaLifecycleService {
    async startProject(orgId, projectId, limits) {
        return await fuxaDockerService.createAndStartContainer(orgId, projectId, limits);
    }

    async stopProject(projectId) {
        return await fuxaDockerService.stopContainer(projectId);
    }

    async getStatus(projectId) {
        return await fuxaDockerService.getContainerStatus(projectId);
    }
}

module.exports = new FuxaLifecycleService();
