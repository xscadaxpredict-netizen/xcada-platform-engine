const fs = require('fs');
const path = require('path');

const LOG_FILE = path.join(__dirname, '../../runtime-data/access-logs.json');
const MAX_LOGS = 2000;

// Ensure runtime-data folder exists
const runtimeDir = path.dirname(LOG_FILE);
if (!fs.existsSync(runtimeDir)) {
  try {
    fs.mkdirSync(runtimeDir, { recursive: true });
  } catch (e) {
    console.error('Failed to create runtime-data directory:', e);
  }
}

let logsMemory = [];

// Load existing logs from disk on startup
try {
  if (fs.existsSync(LOG_FILE)) {
    const raw = fs.readFileSync(LOG_FILE, 'utf8');
    logsMemory = JSON.parse(raw);
  }
} catch (e) {
  console.error('Failed to read access-logs.json:', e.message);
  logsMemory = [];
}

let saveTimeout = null;
function scheduleSave() {
  if (saveTimeout) return;
  saveTimeout = setTimeout(() => {
    try {
      fs.writeFileSync(LOG_FILE, JSON.stringify(logsMemory, null, 2), 'utf8');
    } catch (e) {
      console.error('Failed to write access-logs.json:', e.message);
    }
    saveTimeout = null;
  }, 3000);
}

function parseUserAgent(ua = '') {
  let device = 'Desktop';
  if (/mobile/i.test(ua)) device = 'Mobile';
  else if (/ipad|tablet|playbook|silk/i.test(ua)) device = 'Tablet';

  let os = 'Unknown OS';
  if (/windows/i.test(ua)) os = 'Windows';
  else if (/macintosh|mac os x/i.test(ua)) os = 'macOS';
  else if (/android/i.test(ua)) os = 'Android';
  else if (/iphone|ipad|ipod/i.test(ua)) os = 'iOS';
  else if (/linux/i.test(ua)) os = 'Linux';

  let browser = 'Unknown Browser';
  if (/edg/i.test(ua)) browser = 'Edge';
  else if (/chrome|crios/i.test(ua)) browser = 'Chrome';
  else if (/firefox|fxios/i.test(ua)) browser = 'Firefox';
  else if (/safari/i.test(ua) && !/chrome/i.test(ua)) browser = 'Safari';
  else if (/curl|postman|insomnia|axios|fetch/i.test(ua)) browser = 'API Tool / Bot';

  return { device, os, browser };
}

function addAccessLog(req, statusCode = 200, responseTime = 0) {
  const url = req.originalUrl || req.url || '';
  if (url.startsWith('/socket.io') || url.endsWith('.ico') || url.endsWith('.css') || url.endsWith('.js') || url.endsWith('.png') || url.endsWith('.jpg') || url.endsWith('.svg')) {
    return;
  }

  const clientIp = req.headers['cf-connecting-ip'] || 
                   (req.headers['x-forwarded-for'] ? req.headers['x-forwarded-for'].split(',')[0].trim() : null) || 
                   req.headers['x-real-ip'] || 
                   req.socket.remoteAddress || 
                   'Unknown IP';

  const userAgentStr = req.headers['user-agent'] || '';
  const parsedUa = parseUserAgent(userAgentStr);

  const entry = {
    id: Date.now().toString(36) + Math.random().toString(36).substr(2, 5),
    timestamp: new Date().toISOString(),
    ip: clientIp,
    host: req.headers.host || 'Unknown Host',
    method: req.method,
    url: url,
    statusCode: statusCode,
    responseTimeMs: responseTime,
    device: parsedUa.device,
    os: parsedUa.os,
    browser: parsedUa.browser,
    userAgent: userAgentStr
  };

  logsMemory.unshift(entry);
  if (logsMemory.length > MAX_LOGS) {
    logsMemory = logsMemory.slice(0, MAX_LOGS);
  }

  scheduleSave();
}

function getAccessLogs(limit = 200, search = '') {
  let result = logsMemory;
  if (search) {
    const query = search.toLowerCase();
    result = result.filter(log => 
      log.ip.toLowerCase().includes(query) ||
      log.host.toLowerCase().includes(query) ||
      log.url.toLowerCase().includes(query) ||
      log.device.toLowerCase().includes(query) ||
      log.browser.toLowerCase().includes(query) ||
      log.os.toLowerCase().includes(query)
    );
  }

  const totalLogs = logsMemory.length;
  const uniqueIps = new Set(logsMemory.map(l => l.ip)).size;
  const mobileCount = logsMemory.filter(l => l.device === 'Mobile').length;
  const desktopCount = logsMemory.filter(l => l.device === 'Desktop').length;

  return {
    summary: {
      totalLogs,
      uniqueIps,
      mobileCount,
      desktopCount
    },
    logs: result.slice(0, limit)
  };
}

function clearAccessLogs() {
  logsMemory = [];
  try {
    fs.writeFileSync(LOG_FILE, JSON.stringify([], null, 2), 'utf8');
  } catch (e) {
    console.error('Failed to clear access-logs.json:', e.message);
  }
}

module.exports = {
  addAccessLog,
  getAccessLogs,
  clearAccessLogs
};
