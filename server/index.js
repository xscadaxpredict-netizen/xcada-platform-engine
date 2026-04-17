const express = require('express');
const cors = require('cors');
const http = require('http');
const { Server } = require("socket.io");
const path = require('path');
const dotenv = require('dotenv');

dotenv.config();

const app = express();
const port = process.env.PORT || 3000;

const fs = require('fs');

process.on('uncaughtException', (err) => {
  console.error('UNCAUGHT EXCEPTION:', err);
  try {
    fs.appendFileSync(require('path').join(__dirname, 'crash.log'), `[${new Date().toISOString()}] UNCAUGHT EXCEPTION: ${err.stack}\n`);
  } catch (e) { console.error('Failed to write crash log', e); }
  // process.exit(1); // Optional: keep running for debug or exit
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('UNHANDLED REJECTION:', reason);
  try {
    const stack = reason instanceof Error ? reason.stack : reason;
    fs.appendFileSync(require('path').join(__dirname, 'crash.log'), `[${new Date().toISOString()}] UNHANDLED REJECTION: ${stack}\n`);
  } catch (e) { console.error('Failed to write crash log', e); }
});

// Middleware
app.use(cors());
app.use(express.json());

// --- Platform Core Services ---
const authController = require('./src/core/auth/auth.controller');
const jwtMiddleware = require('./src/core/auth/jwt.middleware');
const usersController = require('./src/core/users/users.controller');
const rbacController = require('./src/core/rbac/rbac.controller');
const organizationsController = require('./src/core/organizations/organizations.controller');
const subscriptionPlansController = require('./src/core/subscriptions/subscriptionPlans.controller');
const orgSubscriptionsController = require('./src/core/orgSubscriptions/orgSubscriptions.controller');
const projectsController = require('./src/core/projects/projects.controller');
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
// Auth Controller init(runtime, secret, expires)
authController.init(runtimeMock, platformConfig.jwtSecret, platformConfig.jwtExpiresIn);

// Initialize Other Controllers
// Most take (runtime, secureFnc, checkGroupsFnc)
usersController.init(runtimeMock, secureFnc, checkGroupsFnc);
rbacController.init(runtimeMock, secureFnc, checkGroupsFnc);
organizationsController.init(runtimeMock, secureFnc, checkGroupsFnc);
subscriptionPlansController.init(runtimeMock, secureFnc, checkGroupsFnc);
orgSubscriptionsController.init(runtimeMock, secureFnc, checkGroupsFnc);
projectsController.init(runtimeMock, secureFnc, checkGroupsFnc);

// --- Mount Routes ---
// Auth
app.use('/', authController.app());

// Users & RBAC
// Users & RBAC
app.use('/', usersController.app()); // usersController defines /api/users and /api/roles internally
app.use('/api/rbac', rbacController.app()); // Note: rbac export is .app()

// Organizations & Subscriptions
app.use('/api/organizations', organizationsController.app());
app.use('/api/subscription-plans', subscriptionPlansController.app());
app.use('/api/org-subscriptions', orgSubscriptionsController.app());
app.use('/api/projects', projectsController.app());


const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

// Serve static frontend files
const clientPath = path.join(__dirname, '../client/dist/client');
app.use(express.static(clientPath));

// For all other routes, send the index.html file to support Angular routing
app.get('*', (req, res) => {
  res.sendFile(path.join(clientPath, 'index.html'));
});

io.on('connection', (socket) => {
  console.log('a user connected');
  socket.on('disconnect', () => {
    console.log('user disconnected');
  });
});

server.listen(port, '0.0.0.0', () => {
  console.log(`Platform Engine Server running on port ${port}`);
});
