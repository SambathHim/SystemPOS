# SystemPOS Custom Domain Setup Guide

This guide explains how to connect your custom domain name (e.g. `yourdomain.com`) to your SystemPOS application.

---

## 1. Quick Overview of the Solution

The project has been configured so you only need to specify your domain name in `.env`.

- **Dynamic CORS**: Accepts your custom domain, any subdomain (e.g. `pos.yourdomain.com`, `api.yourdomain.com`), and `localhost` automatically.
- **Dynamic Frontend API Detection**: The frontend automatically routes API requests to your domain whether configured via `.env` or running behind an Nginx reverse proxy.
- **Dynamic OAuth & Cookie Handling**: Google/GitHub logins and HTTP-only session cookies adapt to your production domain name automatically.

---

## 2. Environment Variables Configuration

### A. Backend (`integrate-backend/.env`)

When you are ready to point your domain name, open [integrate-backend/.env](file:///d:/Study/node-example/SystemPOS/integrate-backend/.env) and update these lines:

```env
# Your primary production domain (e.g., yourdomain.com)
DOMAIN_NAME=yourdomain.com

# Frontend URL (where users access the web app)
FRONTEND_URL=https://yourdomain.com

# Backend API URL (optional if using Nginx /api reverse proxy; specify if on a subdomain)
# BACKEND_URL=https://api.yourdomain.com

# Optional: share cookies across all subdomains
COOKIE_DOMAIN=.yourdomain.com
```

> **Note:** While developing on `localhost`, you can leave `DOMAIN_NAME=` blank. The system defaults to `localhost:3000` and `localhost:5173`.

---

### B. Frontend (`integrate-frontend/.env`)

Open [integrate-frontend/.env](file:///d:/Study/node-example/SystemPOS/integrate-frontend/.env):

#### Option 1: Single Domain with Reverse Proxy (Recommended)
If your frontend and backend run on the same domain (e.g., `https://yourdomain.com` with API at `https://yourdomain.com/api`):
```env
VITE_BACKEND_URL=/api
VITE_DOMAIN_NAME=yourdomain.com
```

#### Option 2: Separate Subdomain for API
If your API runs on a separate subdomain (e.g. `https://api.yourdomain.com`):
```env
VITE_BACKEND_URL=https://api.yourdomain.com/api
VITE_DOMAIN_NAME=yourdomain.com
```

After modifying the frontend `.env`, re-build the frontend:
```bash
npm --prefix integrate-frontend run build
```

---

## 3. How to Connect Your Domain (DNS Setup)

Go to your domain registrar (GoDaddy, Namecheap, Cloudflare, etc.) and add DNS records pointing to your server's public IP address:

| Type | Name | Value / Target | Description |
| :--- | :--- | :--- | :--- |
| **A** | `@` | `YOUR_SERVER_IP` | Points `yourdomain.com` to your server |
| **A** or **CNAME** | `www` | `yourdomain.com` | Points `www.yourdomain.com` |
| **A** | `api` *(optional)* | `YOUR_SERVER_IP` | Only if using `api.yourdomain.com` |

---

## 4. Production Deployment with Nginx (Recommended Architecture)

A ready-to-use template has been generated at [nginx.conf.example](file:///d:/Study/node-example/SystemPOS/nginx.conf.example).

### Basic Steps on Ubuntu / Debian VPS:
1. **Copy Nginx configuration:**
   ```bash
   sudo cp nginx.conf.example /etc/nginx/sites-available/systempos
   sudo ln -s /etc/nginx/sites-available/systempos /etc/nginx/sites-enabled/
   ```
2. **Obtain Free SSL Certificate with Let's Encrypt Certbot:**
   ```bash
   sudo apt install certbot python3-certbot-nginx
   sudo certbot --nginx -d yourdomain.com -d www.yourdomain.com
   ```
3. **Start backend with PM2:**
   ```bash
   cd /var/www/systempos/integrate-backend
   pm2 start src/index.js --name systempos-backend
   pm2 save
   ```
4. **Reload Nginx:**
   ```bash
   sudo nginx -t && sudo systemctl reload nginx
   ```

---

## 5. Google / GitHub OAuth Update (If using Social Login)

When switching from `localhost` to your live domain:
1. **Google Cloud Console** (`Credentials` -> `OAuth 2.0 Client IDs`):
   - **Authorized JavaScript origins**: `https://yourdomain.com`
   - **Authorized redirect URIs**: `https://yourdomain.com/api/auth/google/callback`
2. **GitHub Developer Settings** (`OAuth Apps`):
   - **Homepage URL**: `https://yourdomain.com`
   - **Authorization callback URL**: `https://yourdomain.com/api/auth/github/callback`
