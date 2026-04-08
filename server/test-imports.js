try {
    console.log('Testing Core Modules...');
    require('express'); console.log('express OK');
    require('cors'); console.log('cors OK');
    require('http'); console.log('http OK');
    require('socket.io'); console.log('socket.io OK');
    require('path'); console.log('path OK');
    require('dotenv'); console.log('dotenv OK');

    console.log('Testing App Modules...');
    require('./src/core/auth/auth.controller'); console.log('1. auth.controller OK');
    require('./src/core/auth/jwt.middleware'); console.log('2. jwt.middleware OK');
    require('./src/core/users/users.controller'); console.log('3. users.controller OK');
    require('./src/core/rbac/rbac.controller'); console.log('4. rbac.controller OK');

    console.log('Testing Organizations...');
    require('./src/core/organizations/organizations.controller'); console.log('5. organizations.controller OK');

    console.log('Testing Subscriptions...');
    require('./src/core/subscriptions/subscriptionPlans.controller'); console.log('6. subscriptionPlans.controller OK');

    console.log('Testing Org Subscriptions...');
    require('./src/core/orgSubscriptions/orgSubscriptions.controller'); console.log('7. orgSubscriptions.controller OK');

    console.log('Testing Projects...');
    require('./src/core/projects/projects.controller'); console.log('8. projects.controller OK');

    console.log('Testing Config...');
    require('./src/config/platform.config'); console.log('9. platform.config OK');

    console.log('All imports OK!');
} catch (e) {
    console.error('Import failed:', e.message);
    console.error(e.stack);
}
