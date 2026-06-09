const path = require('path');
const fs = require('fs');

class FuxaLimitService {
    async updateLimits(orgId, projectId, limits) {
        const runtimeDataPath = path.resolve(__dirname, '../../../../runtime-data', `org-${orgId}`, `project-${projectId}`, 'db');
        if (!fs.existsSync(runtimeDataPath)) {
            fs.mkdirSync(runtimeDataPath, { recursive: true });
        }
        
        const limitsFilePath = path.join(runtimeDataPath, 'fuxa-limits.json');
        
        // Write the limits dynamically so FUXA can read it
        fs.writeFileSync(limitsFilePath, JSON.stringify(limits, null, 2), 'utf-8');
        return true;
    }
}

module.exports = new FuxaLimitService();
