# Deployment Guide: Shoutcast Live Drop

This guide covers how to push your local code to a Git repository and then deploy it to your VPS.

## Part 1: Push to Git (Local Machine)

I have already created a `.gitignore` file in your project root to ensure you don't push sensitive files (like `.env`) or large dependencies (`node_modules`, `venv`) to Git.

### 1. Initialize Git
Open your terminal in the project root (`c:\Users\HASHMI\Desktop\Projects\Shoutcast Live Drop\backup 1-2-2026`) and run:

```powershell
# Initialize a new git repository
git init

# Add all files (respecting .gitignore)
git add .
```

> **Note:** Only the files *not* ignored by `.gitignore` will be staged. This correctly excludes `node_modules`, `venv`, `__pycache__`, and your `.env` files.

### 2. Commit
```powershell
git commit -m "Initial commit of Shoutcast Live Drop"
```

### 3. Push to Remote
1.  Create a new **empty** repository on GitHub, GitLab, or Bitbucket.
2.  Copy the "HTTPS" or "SSH" URL of your new repository.
3.  Run the following commands (replace `<YOUR_REPO_URL>` with the actual URL):

```powershell
git remote add origin <YOUR_REPO_URL>
git branch -M main
git push -u origin main
```

---

## Part 2: VPS Deployment (On Your Server)

Login to your VPS via SSH to begin.

### 1. Prerequisites (Install Software)

Update your system and install necessary tools: Node.js (v20+), Python (3.10+), PostgreSQL, Nginx, and Git.

```bash
# Update system
sudo apt update && sudo apt upgrade -y

# Install Git, Python, pip, venv, Nginx, PostgreSQL
sudo apt install -y git python3 python3-pip python3-venv nginx postgresql postgresql-contrib

# Install Node.js (using NVM is recommended, but here is the direct source method for Ubuntu)
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

# Install PM2 (Process Manager to keep apps running)
sudo npm install -g pm2
```

### 2. Database Setup (PostgreSQL)

If you are using a local database on the VPS:

```bash
sudo -u postgres psql
```

Inside the SQL prompt:
```sql
CREATE DATABASE shoutcast_db;
CREATE USER shoutcast_user WITH PASSWORD 'your_secure_password';
ALTER ROLE shoutcast_user SET client_encoding TO 'utf8';
ALTER ROLE shoutcast_user SET default_transaction_isolation TO 'read committed';
ALTER ROLE shoutcast_user SET timezone TO 'UTC';
GRANT ALL PRIVILEGES ON DATABASE shoutcast_db TO shoutcast_user;
\q
```

### 3. Clone Repository

```bash
# Navigate to a directory (e.g., /var/www or your home dir)
cd /var/www
sudo mkdir shoutcast
sudo chown $USER:$USER shoutcast
cd shoutcast

# Clone your repo
git clone <YOUR_REPO_URL> .
```

### 4. Backend Deployment (`/backend`)

```bash
cd backend

# Create virtual environment
python3 -m venv venv

# Activate and install dependencies
source venv/bin/activate
pip install -r requirements.txt

# Create .env file with your production secrets
nano .env
```

**Paste your `.env` content here.** Make sure to update `DATABASE_URL`:
```env
DATABASE_URL=postgresql://shoutcast_user:your_secure_password@localhost/shoutcast_db
OPENAI_API_KEY=sk-...
ELEVENLABS_API_KEY=...
# ... other keys
```

**Run Database Migrations:**
```bash
alembic upgrade head
```

**Start with PM2:**
```bash
# Exit venv mostly, but we use the venv python path for PM2
pm2 start "venv/bin/uvicorn main:app --host 127.0.0.1 --port 8001" --name backend
```

### 5. Frontend Deployment (`/frontend`)

```bash
cd ../frontend

# Install dependencies
npm install

# Create environment file
nano .env.local
```

**Paste your environment variables:**
```env
NEXT_PUBLIC_API_URL=https://shoutcastvoice.ai/api
# ... others
```

**Build the app:**
```bash
npm run build
```

**Start with PM2:**
```bash
pm2 start "npm start" --name frontend
```

### 6. Nginx Configuration

Use the configuration file already in your project as a base.

```bash
# Copy config to Nginx sites
sudo cp ../shoutcastaimedia.com.conf /etc/nginx/sites-available/shoutcastvoice.ai

# Enable the site
sudo ln -s /etc/nginx/sites-available/shoutcastvoice.ai /etc/nginx/sites-enabled/

# Test config
sudo nginx -t

# Restart Nginx
sudo systemctl restart nginx
```

### 7. SSL Certificate (HTTPS)

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d shoutcastvoice.ai -d www.shoutcastvoice.ai
```

### 8. Finalize

Save the PM2 list so apps restart on reboot:
```bash
pm2 save
pm2 startup
```
