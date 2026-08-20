const express = require('express');
const cors = require('cors');
const http = require('http');
const { Server } = require("socket.io");
const path = require('path');
const dotenv = require('dotenv');
const httpProxy = require('http-proxy');

dotenv.config();

const app = express();
const port = process.env.PORT || 3000;

const fs = require('fs');
const proxy = httpProxy.createProxyServer({});
const fuxaDockerService = require('./src/core/fuxa/fuxaDocker.service');

// Helper to extract project ID from host header (e.g. project-123.domain.com or project-123.1.2.3.4.nip.io)
function getProjectIdFromHost(host) {
  if (!host) return null;
  const cleanHost = host.split(':')[0];
  const match = cleanHost.match(/^p-([a-zA-Z0-9_-]+)\./i);
  return match ? match[1] : null;
}

process.on('uncaughtException', (err) => {
  console.error('UNCAUGHT EXCEPTION:', err);
  try {
    fs.appendFileSync('crash.log', `[${new Date().toISOString()}] UNCAUGHT EXCEPTION: ${err.stack}\n`);
  } catch (e) { console.error('Failed to write crash log', e); }
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('UNHANDLED REJECTION:', reason);
  try {
    const stack = reason instanceof Error ? reason.stack : reason;
    fs.appendFileSync('crash.log', `[${new Date().toISOString()}] UNHANDLED REJECTION: ${stack}\n`);
  } catch (e) { console.error('Failed to write crash log', e); }
});

app.set('trust proxy', true);
const accessLogService = require('./src/core/accessLog.service');

// Global Access Logger Middleware
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    accessLogService.addAccessLog(req, res.statusCode, duration);
  });
  next();
});

// Dynamic Reverse Proxy Middleware for Project Subdomains (HTTP)
app.use(async (req, res, next) => {
  const projectId = getProjectIdFromHost(req.headers.host);
  if (projectId) {
    console.log(`[Proxy HTTP] Incoming subdomain request. Host: "${req.headers.host}", Project ID: "${projectId}", Path: "${req.url}"`);
    try {
      const hostPort = await fuxaDockerService.getContainerPort(projectId);
      if (hostPort) {
        const target = `http://127.0.0.1:${hostPort}`;
        console.log(`[Proxy HTTP] Dynamic routing to container target: "${target}"`);
        proxy.web(req, res, { target }, (err) => {
          console.error(`[Proxy HTTP] [ERROR] Failed to proxy HTTP request for project ${projectId} (Port: ${hostPort}):`, err.message);
          res.status(502).json({
            error: 'proxy_failed',
            message: `Could not connect to project container. Ensure the project is started in the platform dashboard.`,
            details: err.message
          });
        });
        return; // Handled by proxy, do not call next()
      } else {
        console.warn(`[Proxy HTTP] [WARNING] Container port not found for project ID: "${projectId}". Is the container started?`);
        res.status(404).send(`Project container "${projectId}" is not running or does not exist. Please start the project from the Platform Engine dashboard.`);
        return;
      }
    } catch (error) {
      console.error(`[Proxy HTTP] [CRITICAL ERROR] Exception while resolving container port for project ${projectId}:`, error);
      res.status(500).json({ error: 'routing_error', message: 'Internal server error resolving project route.', details: error.message });
      return;
    }
  }
  next();
});

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// --- Access Logs Monitoring Endpoint ---
app.get('/api/access-logs', (req, res) => {
  const limit = parseInt(req.query.limit) || 200;
  const search = req.query.search || '';
  const data = accessLogService.getAccessLogs(limit, search);
  res.json(data);
});

app.delete('/api/access-logs', (req, res) => {
  accessLogService.clearAccessLogs();
  res.json({ success: true, message: 'Access logs cleared successfully.' });
});

// --- Platform Core Services ---
const authController = require('./src/core/auth/auth.controller');
const jwtMiddleware = require('./src/core/auth/jwt.middleware');
const usersController = require('./src/core/users/users.controller');
const rbacController = require('./src/core/rbac/rbac.controller');
const organizationsController = require('./src/core/organizations/organizations.controller');
const subscriptionPlansController = require('./src/core/subscriptions/subscriptionPlans.controller');
const orgSubscriptionsController = require('./src/core/orgSubscriptions/orgSubscriptions.controller');
const projectsController = require('./src/core/projects/projects.controller');
const usageSyncService = require('./src/core/fuxa/usageSync.service');
const platformConfig = require('./src/config/platform.config');

// Initialize Services (Mocking Runtime for now)
const runtimeMock = {
  logger: console,
  events: { on: () => { }, emit: () => { } }, // Mock event emitter
  settings: {
    workDir: __dirname // Set workDir to server root for users.fuxap.db
  }
};

// Middleware Functions for Controllers
const secureFnc = jwtMiddleware.verifyToken;
const checkGroupsFnc = (req) => req.userGroups || 0; // Legacy controllers check groups bitmask

// Initialize Auth with Config
authController.init(runtimeMock, platformConfig.jwtSecret, platformConfig.jwtExpiresIn);

// Initialize Other Controllers
usersController.init(runtimeMock, secureFnc, checkGroupsFnc);
rbacController.init(runtimeMock, secureFnc, checkGroupsFnc);
organizationsController.init(runtimeMock, secureFnc, checkGroupsFnc);
subscriptionPlansController.init(runtimeMock, secureFnc, checkGroupsFnc);
orgSubscriptionsController.init(runtimeMock, secureFnc, checkGroupsFnc);
projectsController.init(runtimeMock, secureFnc, checkGroupsFnc);

// --- Mount Routes ---
app.use('/', authController.app());
app.use('/', usersController.app()); 
app.use('/api/rbac', rbacController.app()); 
app.use('/api/organizations', organizationsController.app());
app.use('/api/subscription-plans', subscriptionPlansController.app());
app.use('/api/org-subscriptions', orgSubscriptionsController.app());
app.use('/api/projects', projectsController.app());

const server = http.createServer(app);

// Dynamic Reverse Proxy for WebSockets — MUST be registered BEFORE socket.io
// so engine.io saves this handler and calls it for non-socket.io upgrade paths.
server.on('upgrade', (req, socket, head) => {
  const projectId = getProjectIdFromHost(req.headers.host);
  if (projectId) {
    console.log(`[Proxy WS] Incoming WebSocket upgrade request. Host: "${req.headers.host}", Project ID: "${projectId}", Path: "${req.url}"`);
    fuxaDockerService.getContainerPort(projectId).then(hostPort => {
      if (hostPort) {
        const target = `http://127.0.0.1:${hostPort}`;
        console.log(`[Proxy WS] Routing upgrade to container target: "${target}"`);
        proxy.ws(req, socket, head, { target }, (err) => {
          console.error(`[Proxy WS] [ERROR] Failed to proxy WebSocket for project ${projectId} (Port: ${hostPort}):`, err.message);
          socket.destroy();
        });
      } else {
        console.warn(`[Proxy WS] [WARNING] Container port not found for project ID: "${projectId}". Rejecting upgrade.`);
        socket.destroy();
      }
    }).catch(error => {
      console.error(`[Proxy WS] [CRITICAL ERROR] Exception while resolving container port for project ${projectId}:`, error);
      socket.destroy();
    });
  }
});

// Socket.io — attached AFTER the upgrade handler so engine.io preserves it
const io = new Server(server, {
  path: '/platform-socket.io/',
  destroyUpgrade: false, // Allow non-socket.io WebSocket upgrades (e.g. Node-RED /nodered/comms) to pass through
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

// Serve static frontend files
const clientPath = process.env.CLIENT_PATH || path.join(__dirname, '../client/dist/client');
if (fs.existsSync(clientPath)) {
  app.use(express.static(clientPath));

  app.get('*', (req, res) => {
    res.sendFile(path.join(clientPath, 'index.html'));
  });
} else {
  console.warn(`[WARNING] Client path not found dynamically resolving to empty or 404: ${clientPath}`);
  app.get('*', (req, res) => {
    res.status(404).send('Frontend build not found on server.');
  });
}

io.on('connection', (socket) => {
  console.log('a user connected');
  socket.on('disconnect', () => {
    console.log('user disconnected');
  });
});

server.listen(port, () => {
  console.log(`Platform Engine Server running on port ${port}`);
  usageSyncService.startSync(10000); // Poll running FUXA containers every 10 seconds
});
