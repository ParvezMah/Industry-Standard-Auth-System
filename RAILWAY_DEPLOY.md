# 🚀 Railway Deployment Guide

## Prerequisites
- Railway account (railway.app)
- Railway CLI: `npm install -g @railway/cli`

## 1. Project Setup on Railway

```bash
railway login
railway init        # creates new project
railway link        # link to existing project
```

## 2. Add Services

In Railway dashboard, add:
- **MongoDB** → click "New" → "Database" → "MongoDB"
- **Redis** → click "New" → "Database" → "Redis"

## 3. Environment Variables

Set these in Railway → your service → Variables:

```
NODE_ENV=production
PORT=5000
MONGODB_URI=${{MongoDB.MONGODB_URI}}        # auto-injected by Railway
REDIS_URL=${{Redis.REDIS_URL}}               # auto-injected by Railway

ACCESS_TOKEN_SECRET=<generate 64-char random string>
REFRESH_TOKEN_SECRET=<generate 64-char random string>

FRONTEND_URL=https://your-frontend.vercel.app

SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your@gmail.com
SMTP_PASS=your_gmail_app_password
EMAIL_FROM="Auth System <no-reply@yourdomain.com>"

MAX_LOGIN_ATTEMPTS=5
ACCOUNT_LOCK_DURATION_MINUTES=30
```

Generate secrets:
```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

## 4. Deploy

```bash
railway up
```

Or connect GitHub repo → Railway auto-deploys on push.

## 5. Nixpacks Configuration (railway.json)

```json
{
  "$schema": "https://railway.app/railway.schema.json",
  "build": {
    "builder": "NIXPACKS"
  },
  "deploy": {
    "startCommand": "npm run build && npm start",
    "healthcheckPath": "/health",
    "healthcheckTimeout": 300,
    "restartPolicyType": "ON_FAILURE"
  }
}
```

## 6. Custom Domain

Railway Dashboard → your service → Settings → Custom Domain → add yours.

## Security Checklist (Production)

- [ ] NODE_ENV=production
- [ ] Strong 64-char secrets
- [ ] CORS set to exact frontend URL
- [ ] SMTP credentials set
- [ ] MongoDB Atlas (not Railway for prod persistence) or Railway volume
- [ ] Enable Railway's DDoS protection
- [ ] Set up health check monitoring (UptimeRobot, etc.)
