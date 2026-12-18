# 🛒 SystemPOS — Modern Retail Point of Sale & Inventory Platform

[![Node.js Version](https://img.shields.io/badge/Node.js-v20%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![Vue 3](https://img.shields.io/badge/Vue-3.5%20(Composition%20API)-4FC08D?logo=vue.js&logoColor=white)](https://vuejs.org/)
[![Express 5](https://img.shields.io/badge/Express-5.x-000000?logo=express&logoColor=white)](https://expressjs.com/)
[![MongoDB Atlas](https://img.shields.io/badge/MongoDB-Atlas-47A248?logo=mongodb&logoColor=white)](https://www.mongodb.com/)
[![Tailwind CSS v4](https://img.shields.io/badge/TailwindCSS-v4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![License](https://img.shields.io/badge/License-ISC-blue.svg)](LICENSE)

An enterprise-grade, cloud-connected **Point of Sale (POS), Inventory, and Financial Analytics Platform** designed for retail environments, supermarkets, and specialty merchants. 

Engineered with a **defense-in-depth security model** (Staff Cashier vs. Store Owner role segregation), **dual-currency settlement** (USD & KHR), **Bakong KHQR national QR payments**, real-time **hardware barcode scanner integration**, and **full bilingual support** (English & Khmer).

---

## 🌟 Executive Overview & Business Value

Retail businesses face two persistent operational challenges: **cashier fraud/revenue leakage** and **slow checkout processing**. SystemPOS was architected specifically to solve both:

1. **Zero-Trust Cashier Workstation**: Cashiers are locked into high-speed checkout workflows. Profit margins, financial summaries, revenue graphs, and store settings are strictly blocked behind server-verified Owner Security PIN and bcrypt-validated master authentication.
2. **Instant Modern Payments**: Supports traditional cash (with automated dual-currency change calculators) and instant cashless settlements via **Bakong KHQR** (National Bank of Cambodia standard).
3. **Real-Time Hardware Bridge**: Out-of-the-box integration with wireless barcode scanning servers, allowing smartphone and handheld wireless scanners to add items to the cart in milliseconds.

---

## 🏗️ High-Level System Architecture

```mermaid
flowchart TB
    subgraph ClientLayer ["Client Layer (Vue 3 + Vite + Tailwind v4)"]
        UI_Cashier["Cashier Terminal (POS Register)"]
        UI_Owner["Owner Dashboard (Financials & Settings)"]
        UI_Auth["Auth & OAuth (Google / Facebook / GitHub)"]
        PinModal["Zero-Leak Owner PIN Elevation Gate"]
    end

    subgraph Gateway ["Reverse Proxy & Network Boundary"]
        NGINX["Nginx Reverse Proxy / SSL Termination"]
    end

    subgraph BackendLayer ["Application Layer (Node.js & Express 5 REST API)"]
        AuthService["Auth Controller (JWT + Refresh Token Cookie)"]
        OrderService["Order & Checkout Engine"]
        ProductService["Product & Inventory Manager"]
        SettingsService["Settings & PIN Validator (Bcrypt Vault)"]
        ScannerDaemon["Barcode Scanner Daemon Bridge"]
        KHQR_Bridge["Bakong KHQR Payment Bridge"]
    end

    subgraph DataLayer ["Data & Storage Layer"]
        MongoDB[("MongoDB Atlas (Replica Set)")]
        S3["AWS S3 (Product Media + Local Fallback)"]
    end

    subgraph ExternalServices ["External Services"]
        BakongAPI["KHQR Payment Gateway (Bakong API)"]
        OAuthProviders["OAuth Providers (Google / Meta / GitHub)"]
        HardwareScanner["Barcode-to-PC Wireless Scanner"]
    end

    UI_Cashier & UI_Owner & UI_Auth --> NGINX
    NGINX --> AuthService & OrderService & ProductService & SettingsService & ScannerDaemon & KHQR_Bridge
    
    AuthService <--> OAuthProviders
    AuthService <--> MongoDB
    OrderService <--> MongoDB
    ProductService <--> MongoDB
    ProductService <--> S3
    SettingsService <--> MongoDB
    
    KHQR_Bridge <--> BakongAPI
    HardwareScanner -. Wireless TCP / JSON .-> ScannerDaemon
    ScannerDaemon -. Polled Event .-> UI_Cashier
```

---

## 🚀 Key Feature Matrix

### 1. 🛡️ Role-Based Access Control & PIN Elevation Model
* **Default Mode: Staff / Cashier**:
  * Frontline employees can register items, process transactions, issue thermal receipt prints, and view historical orders.
  * Strictly prevented from viewing net income, store profit calculations, or altering catalog prices.
* **Elevated Mode: Store Owner / Merchant**:
  * Unlocked via a **4–6 digit Security PIN** verified strictly server-side.
  * **Master Password Safeguard**: If an owner forgets their PIN, they can only reset it by entering their account login master password. Cashiers cannot reset or view the PIN.
  * **Zero-Leak Security**: The PIN is never exposed in client `localStorage`, never returned in API payloads (`hasMerchantPin: true` flag used instead), and automatically masked on input.

### 2. ⚡ High-Throughput POS Register
* **Fast Search & Category Filtering**: Instant client-side & server-side lookup across SKU, barcode, and product name.
* **Live Barcode Scanner Bridge**: Integrates with local barcode daemons (`barcode-to-pc-server`) over OS-level sockets and filesystem listeners, allowing smartphone cameras or USB lasers to trigger automatic cart insertion.
* **Flexible Order Discounts & Tax**: Built-in support for line-item quantities, percentage discounts, flat deductions, and taxable invoices.

### 3. 💳 Multi-Channel Payment & KHQR Integration
* **Cash Settlement with Dual-Currency Engine**:
  * Real-time currency conversion between **USD ($)** and **KHR (៛)** at configurable exchange rates (default `4,100 KHR / 1 USD`).
  * Calculates exact change in both USD and KHR to prevent cashier math errors.
* **Bakong KHQR (National Bank of Cambodia — Native EMVCo Engine)**:
  * Generates dynamic, EMVCo-compliant KHQR payloads (`010212`) natively on the backend (`khqrGenerator.js`) with **CRC-16/CCITT-FALSE** (`Tag 63`), mandatory **Tag 99** creation/expiration timestamps, and **ABA Bank / Bakong** routing (`Tag 29`).
  * Renders high-density QR SVGs via `qrcode` with **Level H (30%) Reed-Solomon error correction** and a centered currency badge (`$` for USD, `៛` for KHR).
  * **Dual-Currency Account Routing**: Supports separate **USD Account / Bakong ID** and optional **KHR Account / Bakong ID** in Store Settings, automatically selecting the matching settlement account at checkout.
* **Scrollable Checkout Modal**: Responsive `max-h-[92vh]` payment dialog with pinned header/footer so Cash, KHQR, and Card tabs fit cleanly on all laptop and tablet viewports.

### 4. 📦 Stock & Catalog Management
* **Inventory Tracking**: Stock counters decrement automatically on completed checkouts with low-stock alerts.
* **AWS S3 Media Uploads (with Local Fallback)**: Uploads product imagery directly to **AWS S3** (`/api/files/upload-s3`) using lazy-initialized `S3Client` credentials before persisting metadata in MongoDB, with automatic fallback to local `/uploads` storage (`/api/files/upload`) when S3 is unavailable.

### 5. 🌍 Internationalization (i18n), Settings UX & Theme Customization
* **Bilingual Support**: Instant reactive switching between **Khmer (ភាសាខ្មែរ 🇰🇭)** and **English (US 🇺🇸)**.
* **Two-Column Store Settings**: Side-by-side settings workspace with a left vertical navigation bar (**Store Profile**, **Currency & Regional Settings**, **Client KHQR Payment Account**, **Thermal Receipt**, **Merchant Security PIN**, and **Appearance & POS Theme**) and a **Technical Support Footer** with direct **Phone** and **Telegram** links.
* **Dark / Light Theme**: Ergonomically crafted with Tailwind CSS v4 — featuring a high-contrast Dark Mode for low-light counters and a glare-free matte slate Light Mode (`#eef2f6` canvas, `#f8fafc` panels).
* **Autofill & Modal Isolation**: Switch Role PIN inputs use `one-time-code` masking to prevent browser password managers from autofilling the product search bar, and global barcode scanner listeners automatically pause while any `[role="dialog"]` modal is open.

---

## 🔄 Core End-to-End User & Business Flows

### Flow 1: High-Speed Cashier Checkout & KHQR Payment
```mermaid
sequenceDiagram
    autonumber
    actor Customer
    actor Cashier
    participant Terminal as POS Frontend (Vue 3)
    participant Scanner as Hardware Scanner
    participant Backend as Express 5 API
    participant DB as MongoDB Atlas
    participant KHQR as Bakong Gateway

    Cashier->>Terminal: Focuses Register View
    Customer->>Cashier: Hands over retail products
    Scanner->>Backend: Scans Barcode (Wireless Socket)
    Backend-->>Terminal: Pushes scanned Barcode / Product
    Terminal->>Terminal: Appends item to Cart & Calculates Total (USD / KHR)
    Customer->>Cashier: Chooses KHQR Payment
    Terminal->>Backend: POST /api/khqr/generate-qr
    Backend->>KHQR: Request dynamic payment payload
    KHQR-->>Backend: Returns KHQR QR String & MD5 Hash
    Backend-->>Terminal: Displays dynamic KHQR on customer display
    Customer->>KHQR: Scans QR with Banking App (ABA / Acleda / Wing)
    Terminal->>Backend: GET /api/khqr/check-payment (Poll every 2.5s)
    Backend->>KHQR: Inquires transaction status
    KHQR-->>Backend: Status = SUCCESS (Paid)
    Backend->>DB: Atomically persist Order & Decrement Stock
    Backend-->>Terminal: Order completed
    Terminal->>Cashier: Displays Printable Receipt & Resets Cart
```

### Flow 2: Zero-Trust Owner Security Elevation
```mermaid
sequenceDiagram
    autonumber
    actor Cashier as Cashier / Frontline Staff
    actor Owner as Store Owner
    participant Frontend as POS UI
    participant Backend as Express 5 API
    participant DB as MongoDB

    Cashier->>Frontend: Clicks on "Store Settings" or "Income"
    Frontend->>Frontend: Router Guard detects Staff mode -> Displays PIN Dialog
    Note over Frontend: No PIN or reset credentials exist in local storage
    Cashier->>Frontend: Attempts guess (e.g., '0000')
    Frontend->>Backend: POST /api/settings/verify-pin { pin: '0000' }
    Backend->>DB: Compares with hashed Owner PIN
    DB-->>Backend: Invalid match
    Backend-->>Frontend: 400 Bad Request ("Invalid PIN")
    Frontend-->>Cashier: Displays masked error. Access Denied.
    
    Owner->>Frontend: Approaches station & Enters secret PIN
    Frontend->>Backend: POST /api/settings/verify-pin { pin: '••••' }
    Backend-->>Frontend: 200 OK { success: true }
    Frontend->>Frontend: Elevates active session to Merchant Role
    Frontend-->>Owner: Grants access to Income Analytics & Sensitive Settings
```

---

## 🛠️ Technology Stack & Engineering Decisions

| Domain | Technology | Justification & Architectural Benefit |
| :--- | :--- | :--- |
| **Frontend Framework** | **Vue 3 (Composition API)** | Reactive state primitives (`ref`, `computed`, `watch`) enable seamless live recalculations of cart totals, currency conversions, and role changes without render lag. |
| **Build Tooling** | **Vite 8** | Sub-second Hot Module Replacement (HMR) and optimized Rollup production bundling (< 450ms build time). |
| **Styling** | **Tailwind CSS v4** | Modern, token-driven utility design with custom responsive layouts tailored for touch POS tablets and desktop screens. |
| **Backend Runtime** | **Node.js 20+ / Express 5** | Non-blocking asynchronous I/O with native promise error propagation, ideal for high-concurrency order processing and polling. |
| **Database** | **MongoDB Atlas + Mongoose 9** | Flexible document modeling for dynamic product catalogs, variable receipt structures, and embedded transaction line items. |
| **Security & Auth** | **JWT + Passport.js + Bcrypt** | Short-lived in-memory Access Tokens + HTTP-only rotation Refresh Cookies. Social OAuth 2.0 (Google, Facebook, GitHub) for unified SSO. |
| **Payments** | **EMVCo KHQR + `qrcode`** | Native EMVCo TLV + CRC-16/CCITT-FALSE payload builder with Level H error correction, dynamic Tag 99 timestamps, and dual USD/KHR account routing. |
| **Hardware** | **Node.js Socket & File Watcher** | Low-latency local daemon bridge enabling seamless barcode ingestion from external handheld laser guns and phone scanners. |
| **Cloud Assets** | **AWS S3 SDK (`@aws-sdk/client-s3`)** | Scalable object storage offloading product image uploads to S3 with automatic local disk fallback. |

---

## 📂 Project Structure & Clean Architecture

```text
SystemPOS/
├── integrate-backend/                # Core REST API & Business Services
│   ├── src/
│   │   ├── config/                   # Database (Mongoose) & Cloud S3/Cloudinary configs
│   │   ├── controllers/              # Request handlers (Auth, Products, Orders, KHQR, Settings)
│   │   ├── middlewares/              # JWT auth guards, Role authorization, Multer, Passport
│   │   ├── models/                   # Mongoose schemas (User, Product, Order, Settings, File)
│   │   ├── routes/                   # Modular Express routers (/auth, /products, /orders, /khqr, /settings)
│   │   ├── utils/                    # Token generation, EMVCo KHQR generator, seed fixtures
│   │   └── index.js                  # Express application bootstrapping & CORS/cookie configuration
│   ├── package.json
│   └── .env.example                  # Documented backend environment configuration
│
├── integrate-frontend/               # Single Page Application (Vue 3 + Vite)
│   ├── src/
│   │   ├── assets/                   # Static icons and vector illustrations
│   │   ├── components/               # Reusable UI widgets (ThemeToggle, LanguageToggle, Modals)
│   │   ├── router/                   # Vue Router with navigation guards & role verification
│   │   ├── utils/                    # Axios API client, token storage, reactive posService, i18n
│   │   ├── views/                    # Primary views
│   │   │   ├── HomeView.vue          # Landing & Login with Social OAuth options
│   │   │   ├── SignUpView.vue        # Merchant Registration with secure PIN initialization
│   │   │   ├── DashboardView.vue     # POS Shell container with Sidebar and Role Switcher
│   │   │   └── pos/                  # POS Sub-modules
│   │   │       ├── PosRegisterView.vue  # Main Cashier Terminal & Cart checkout
│   │   │       ├── PosProductsView.vue  # Catalog, SKU, and Stock manager
│   │   │       ├── PosOrdersView.vue    # Invoice audit log & Receipt generator
│   │   │       ├── PosIncomeView.vue    # Financial analytics & Margin reporting (Owner only)
│   │   │       └── PosSettingsView.vue  # Currency rates, Store info, Master PIN Vault
│   │   └── App.vue
│   ├── package.json
│   └── vite.config.js
│
├── DOMAIN_SETUP_GUIDE.md             # Production Domain, SSL/TLS & CORS runbook
├── nginx.conf.example                # Production-ready Nginx reverse proxy configuration
└── README.md                         # Comprehensive Project Documentation
```

---

## 🔒 Security Best Practices Implemented

1. **Authentication Token Lifecycle**:
   - Access tokens are short-lived (15 minutes) and stored in client memory.
   - Long-lived refresh tokens (7 days) are stored in secure, `httpOnly`, `SameSite=Lax` cookies, protected against cross-site scripting (XSS).
2. **Strict PIN Storage & Verification**:
   - The Store Owner PIN is never saved in plaintext; it is strictly evaluated on the server against bcrypt-hashed user master credentials or custom PIN salt.
   - The API sanitizes all settings queries (`delete settings.merchantPin`) before serializing JSON back to clients.
3. **Defense-in-Depth Frontend Navigation Guard**:
   - Client routes (`/dashboard/income`, `/dashboard/settings`) verify `posService.isMerchant()` prior to entering. Direct URL manipulation automatically routes unauthorized personnel back to the register view.
4. **Input Validation & Sanitization**:
   - All critical write endpoints implement `express-validator` to reject malformed payloads, SQL/NoSQL injections, and invalid number bounds.

---

## ⚙️ Local Development Setup

### Prerequisites
* **Node.js**: v20.0.0 or higher
* **npm** or **pnpm**
* **MongoDB**: A running local instance or free [MongoDB Atlas](https://www.mongodb.com/) cluster URI.

---

### 1. Backend Installation & Setup
```bash
# Navigate to the backend directory
cd integrate-backend

# Install dependencies
npm install

# Create environment configuration
cp .env.example .env   # (or configure your .env file with MongoDB & JWT secrets)

# Run database seed fixture (Optional: generates sample products & categories)
npm run seed

# Start development server with hot-reload
npm run dev
```
*Backend runs on `http://localhost:3000` by default.*

#### Essential Backend Environment Variables (`.env`):
```ini
PORT=3000
FRONTEND_URL=http://localhost:5173
JWT_SECRET=your_jwt_super_secret_key
JWT_EXPIRE_IN=15m
JWT_REFRESH_SECRET=your_refresh_secret_key
JWT_REFRESH_EXPIRE_IN=7d
MONGO_ATLAS=mongodb+srv://<user>:<password>@cluster0.mongodb.net/system_pos?retryWrites=true&w=majority

# Optional: Social OAuth Credentials
GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret
FACEBOOK_APP_ID=your_facebook_app_id
FACEBOOK_APP_SECRET=your_facebook_app_secret

# Optional: AWS S3 Product Image Uploads
AWS_S3_BUCKET=your_s3_bucket_name
AWS_ACCESS_KEY_ID=your_aws_access_key
AWS_SECRET_ACCESS_KEY=your_aws_secret_key
AWS_REGION=ap-southeast-2
```

---

### 2. Frontend Installation & Setup
```bash
# Navigate to frontend directory
cd ../integrate-frontend

# Install dependencies
npm install

# Start Vite development server
npm run dev
```
*Frontend runs on `http://localhost:5173`.*

---

## 🚀 Production Deployment & Nginx Architecture

For production environments, the application is designed to be served through an **Nginx Reverse Proxy** with HTTPS termination (e.g. Let's Encrypt / Certbot).

A pre-configured Nginx profile is provided in [`nginx.conf.example`](file:///d:/Study/node-example/SystemPOS/nginx.conf.example):
* Serves static frontend assets compiled by Vite with gzip compression and cache headers.
* Proxies `/api` and `/auth` routes to the Express backend cluster.
* Enforces TLS 1.3, HSTS, and secure header policies.

Refer to [`DOMAIN_SETUP_GUIDE.md`](file:///d:/Study/node-example/SystemPOS/DOMAIN_SETUP_GUIDE.md) for step-by-step instructions on deploying to cloud VPS providers (DigitalOcean, AWS EC2, Linode).

---

## 👥 Target Roles & Professional Demonstration

If you are an HR Professional or Technical Recruiter reviewing this repository, here is what this codebase demonstrates:

* **Production Architecture**: Demonstrates building scalable full-stack applications with clean architectural boundaries, modular controllers, and resilient error-handling middleware.
* **Complex UI/UX Engineering**: Demonstrates advanced Vue 3 reactivity handling hardware inputs (barcode scanners), dual-currency math, and multi-language reactivity without performance bottlenecks.
* **Real-World Financial Domain Knowledge**: Understanding of cashier retail workflows, fraud prevention models, payment gateway integrations (Bakong KHQR), and dual-currency accounting.
* **Security Conscious**: Practical application of token rotation, HTTP-only cookies, password hashing, and zero-leak role elevation.

---

## 📄 License
This project is licensed under the ISC License. Designed and developed with modern engineering standards.
