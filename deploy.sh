#!/bin/bash
# =============================================================
#  Platform Engine - Linux Ubuntu Production Deploy Script
#  Run this ONCE after cloning on your Linux server:
#    chmod +x deploy.sh && ./deploy.sh
# =============================================================

set -e  # Exit on any error

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SERVER_DIR="$REPO_DIR/server"

echo ""
echo "======================================"
echo "  Platform Engine - Production Setup  "
echo "======================================"
echo ""

# ── Step 1: Check Node.js ──────────────────────────────────
echo "[1/6] Checking Node.js..."
if ! command -v node &> /dev/null; then
  echo "ERROR: Node.js is not installed."
  echo "Install it with: curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash - && sudo apt-get install -y nodejs"
  exit 1
fi
NODE_VER=$(node -v)
echo "      Node.js $NODE_VER found ✓"

# ── Step 2: Create .env if not exists ─────────────────────
echo ""
echo "[2/6] Checking environment file..."
if [ ! -f "$SERVER_DIR/.env" ]; then
  echo "      .env not found — creating from .env.example..."
  cp "$SERVER_DIR/.env.example" "$SERVER_DIR/.env"
  echo ""
  echo "  ⚠️  IMPORTANT: Edit $SERVER_DIR/.env and set a strong JWT_SECRET!"
  echo "      nano $SERVER_DIR/.env"
  echo ""
  read -p "      Press ENTER to continue after editing .env..." _
else
  echo "      .env already exists ✓"
fi

# ── Step 3: Install server dependencies ───────────────────
echo ""
echo "[3/6] Installing server dependencies (this also runs prisma generate)..."
cd "$SERVER_DIR"
npm install
echo "      Dependencies installed ✓"

# ── Step 4: Verify Prisma client & DB ─────────────────────
echo ""
echo "[4/6] Verifying Prisma setup..."
if [ ! -f "$SERVER_DIR/prisma/platform.db" ]; then
  echo "      platform.db not found — running prisma migrate deploy..."
  npx prisma migrate deploy
else
  echo "      platform.db found ✓"
  echo "      Applying any pending migrations..."
  npx prisma migrate deploy 2>/dev/null || echo "      (no pending migrations)"
fi

# ── Step 5: Create log directory ──────────────────────────
echo ""
echo "[5/6] Creating log directory..."
sudo mkdir -p /var/log/platform-engine
sudo chown $(whoami):$(whoami) /var/log/platform-engine
echo "      Log directory ready ✓"

# ── Step 6: Start with PM2 ────────────────────────────────
echo ""
echo "[6/6] Starting server with PM2..."
if ! command -v pm2 &> /dev/null; then
  echo "      PM2 not found — installing globally..."
  sudo npm install -g pm2
fi

pm2 stop platform-engine 2>/dev/null || true
pm2 start "$SERVER_DIR/ecosystem.config.js"
pm2 save

# Register PM2 to start on system reboot
echo ""
echo "      Setting up PM2 auto-start on reboot..."
pm2 startup systemd -u $(whoami) --hp $HOME 2>/dev/null | tail -1 | bash 2>/dev/null || \
  echo "      Run 'pm2 startup' manually if auto-start setup failed."

echo ""
echo "======================================"
echo "  ✅ Platform Engine is RUNNING!       "
echo "     Access it at: http://<your-ip>:$(grep PORT $SERVER_DIR/.env | cut -d= -f2 || echo 3000)"
echo "     Logs: pm2 logs platform-engine"
echo "     Stop: pm2 stop platform-engine"
echo "     Restart: pm2 restart platform-engine"
echo "======================================"
echo ""
