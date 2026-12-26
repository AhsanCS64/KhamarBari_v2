<div align="center">

# 🌱 KhamarBari

### Industrial-Scale Farm Management System

**One platform for livestock, poultry, fisheries, workforce, production, finance, and multi-branch operations.**

![MongoDB](https://img.shields.io/badge/MongoDB-47A248?style=flat-square&logo=mongodb&logoColor=white)
![Express.js](https://img.shields.io/badge/Express.js-000000?style=flat-square&logo=express&logoColor=white)
![React](https://img.shields.io/badge/React-61DAFB?style=flat-square&logo=react&logoColor=black)
![Node.js](https://img.shields.io/badge/Node.js-339933?style=flat-square&logo=nodedotjs&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=flat-square&logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![Vercel](https://img.shields.io/badge/Deployed_on-Vercel-000000?style=flat-square&logo=vercel&logoColor=white)

[**🚀 Live Demo**](https://khamar-bari-v2-rho.vercel.app/) · [**⚙️ API Health**](https://khamarbari-backend.vercel.app/api/health) · [**💻 Source Code**](https://github.com/AhsanCS64/KhamarBari_v2)

</div>

---

## 📑 Table of Contents

- [Why KhamarBari?](#-why-khamarbari)
- [Screenshots](#-screenshots)
- [Features](#-features)
- [Tech Stack](#-tech-stack)
- [Architecture](#-architecture)
- [Getting Started](#-getting-started)
- [API Overview](#-api-overview)
- [Deployment](#-deployment)
- [Roadmap](#-roadmap)
- [Contributing](#-contributing)
- [Development Team](#-development-team)

---

## 🌾 Why KhamarBari?

Many farms in Bangladesh still run on paper ledgers, spreadsheets, and memory. The result is fragmented records, manual calculations, and little visibility into what is being produced, spent, and earned.

**KhamarBari** replaces that patchwork with a single, API-driven web platform. Farm operators can manage every part of a diversified operation, from the barn to the pond to the books, and across multiple branches, from one place.

| Before | With KhamarBari |
|---|---|
| Scattered notebooks and spreadsheets | One centralized system |
| Manual totals and tallies | Structured, queryable records |
| No cross-branch visibility | Branch-level and farm-wide views |
| Guesswork in planning | Historical data to support forecasting |

---

## 📸 Screenshots

<!-- Add screenshots to /docs/screenshots and update the paths below. -->

| Dashboard | Production Records |
|:---:|:---:|
| ![Dashboard](docs/screenshots/dashboard.png) | ![Production](docs/screenshots/production.png) |

| Livestock | Fisheries |
|:---:|:---:|
| ![Livestock](docs/screenshots/livestock.png) | ![Fisheries](docs/screenshots/fisheries.png) |

---

## ✨ Features

| Module | What it does |
|---|---|
| 🐄 **Livestock** | Animal records and populations, farm-level inventory, and milk output tracking |
| 🐓 **Poultry** | Flock records, daily egg production, and poultry inventory |
| 🐟 **Fisheries** | Pond information, fish farming operations, and fisheries production records |
| 📊 **Production Monitoring** | Daily logging of milk, eggs, and other outputs with full historical records |
| 👷 **Workforce** | Worker profiles and farm-level employee administration |
| 💰 **Finance & Orders** | Bills, expenses, orders, and transaction records for spending visibility |
| 🚚 **[Deliveries](docs/deliveries.md)** | Map pickup and drop-off points, dispatch orders, record GPS check-ins and confirm handovers |
| 🏢 **Multi-Branch** | Branch-specific records with centralized administration |
| 📈 **Forecasting** | Planning support built on historical production data |

All modules share one authenticated backend and one database, so records stay consistent across the whole system.

---

## 🛠 Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | React, Vite, Tailwind CSS, Framer Motion |
| **Backend** | Node.js, Express.js |
| **Database** | MongoDB Atlas |
| **Auth** | JWT-based authentication |
| **API** | REST over HTTPS |
| **Hosting** | Vercel (frontend and backend) |
| **Tooling** | JavaScript, Git & GitHub |

---

## 🏗 Architecture

KhamarBari uses a client–server architecture with a separately deployed frontend and backend.

```mermaid
flowchart TD
    U["👤 Farm Users<br/>(Web Browser)"] --> F["⚛️ React Frontend<br/>Vite · Tailwind CSS · Framer Motion"]
    F -- "HTTPS / REST" --> A["🟢 Express.js API<br/>Authentication · Business Logic · Request Processing"]
    A --> D[("🍃 MongoDB Atlas<br/>Farm records · Production · Workers & Branches · Orders & Expenses")]
```

**Design highlights**

- **Separation of concerns:** independent React and Express applications.
- **Modular design:** each agricultural domain is its own functional module.
- **Stateless API:** token-based auth keeps the backend easy to scale and deploy.
- **Managed cloud data:** MongoDB Atlas handles persistence and availability.

---

## 🚀 Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) (LTS recommended) and npm
- [Git](https://git-scm.com/)
- A [MongoDB Atlas](https://www.mongodb.com/atlas) account or any compatible MongoDB instance

### 1. Clone the repository

```bash
git clone https://github.com/AhsanCS64/KhamarBari_v2.git
cd KhamarBari_v2
```

### 2. Install dependencies

Run this in **each** application directory (frontend and backend):

```bash
npm install
```

### 3. Configure environment variables

**Backend** (`.env`)

```env
MONGODB_URI=your_mongodb_connection_string
JWT_SECRET=your_secure_random_secret
PORT=5000
```

**Frontend** (`.env`)

```env
VITE_API_URL=http://localhost:5000/api
```

> ⚠️ Never commit `.env` files. Use a long, random value for `JWT_SECRET`.

### 4. Run the development servers

In two terminals:

```bash
# Terminal 1: backend
cd <backend-directory>
npm run dev
```

```bash
# Terminal 2: frontend
cd <frontend-directory>
npm run dev
```

If the backend has no `dev` script, use the start command in its `package.json`.

### 5. Open the app

Visit **http://localhost:5173** (the default Vite URL).

---

## 🔌 API Overview

All backend routes are served under the `/api` prefix.

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/health` | Check the API's JSON response without signing in |
| `POST` | `/api/auth/login` | Authenticate with a contact number and password |
| `GET` | `/api/orders/deliveries` | List ready orders and the last 50 completed trips for the selected branch scope |
| `PUT` | `/api/orders/:id/delivery` | Save a plan, dispatch, check in, arrive or return |
| `POST` | `/api/orders/:id/actions` | Confirm delivery through the existing fulfillment transaction |

Example against the deployed API:

```bash
curl https://khamarbari-backend.vercel.app/api/health
```

<!-- Add the remaining module endpoints (livestock, poultry, fisheries, production, workers, orders, branches) here as the API stabilizes. -->

---

## ☁️ Deployment

| Service | Platform | Link |
|---|---|---|
| Frontend | Vercel | [khamar-bari-v2-rho.vercel.app](https://khamar-bari-v2-rho.vercel.app/) |
| Backend | Vercel | [khamarbari-backend.vercel.app/api/health](https://khamarbari-backend.vercel.app/api/health) |
| Database | MongoDB Atlas | Managed cloud database |

For the split deployment, the frontend proxies `/api/*` to the backend before its SPA fallback. You can also set `VITE_API_URL=https://khamarbari-backend.vercel.app/api` to call the backend directly. Set database and JWT secrets only on the backend. If the API host changes, update the rewrite in `frontend/vercel.json` and the frontend environment variable.

Run `npm run check:deployment` after a release to verify the homepage, a direct SPA link, both JSON health endpoints and the authentication boundary through the frontend proxy. For a different deployment, set `SITE_URL` and `VITE_API_URL` when running the check.

### Financial reporting

The dashboard, Chashi and Reports calculate operational net income from invoiced sales less expense entries, utilities and worker payments (salary, advance, bonus). Deductions stay separate. Collected and outstanding amounts track payments against those sales. Avoid entering a worker payment or utility a second time as a general expense.

Dates follow Asia/Dhaka. Utility bills use their paid date, otherwise their creation day, with the first day of the billing month as a fallback for legacy records. The last 30 days include today.

---

## 🗺 Roadmap

- [x] Livestock, poultry, and fisheries management
- [x] Daily production tracking
- [x] Workforce, orders, and expense management
- [x] Multi-branch support
- [x] Production forecasting foundation
- [ ] AI-powered forecasting using historical farm data
- [ ] Automated inventory alerts and resource monitoring
- [ ] IoT integration (temperature, humidity, water-quality sensors)
- [ ] Advanced financial reporting and profitability analysis
- [ ] Predictive livestock health monitoring
- [ ] Interactive analytics dashboards
- [ ] Automated reporting and data export
- [ ] Mobile application

---

## 🤝 Contributing

Contributions, issues, and feature requests are welcome.

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/your-feature`
3. Commit your changes: `git commit -m "Add your feature"`
4. Push the branch: `git push origin feature/your-feature`
5. Open a Pull Request

---

## 👥 Development Team

| Developer | Role | Profiles |
| --- | --- | --- |
| H. M. Ahsan Habib Kushal | AI and System Engineer | [LinkedIn](https://www.linkedin.com/in/h-m-ahsan-habib-kushal-0263731a1/) · [GitHub](https://github.com/AhsanCS64) |
| Adnan Hassan | Backend and Database Engineer | [LinkedIn](https://www.linkedin.com/in/adnan-hasanncs/) · [GitHub](https://github.com/AdnanCS58) |
| Homayra Binte Harun Heme | UI/UX and Frontend Developer | [LinkedIn](https://www.linkedin.com/in/homayra-heme/) · [GitHub](https://github.com/HomayraHeme) |

### H. M. Ahsan Habib Kushal

Kushal is the sole creator of Chashi, KhamarBari’s chatbot.

Computer Science and Engineering, National Institute of Textile Engineering and Research (NITER), University of Dhaka

[![GitHub](https://img.shields.io/badge/GitHub-AhsanCS64-181717?style=flat-square&logo=github)](https://github.com/AhsanCS64)
[![Portfolio](https://img.shields.io/badge/Portfolio-ahsanhabibkushal-4CAF50?style=flat-square&logo=vercel&logoColor=white)](https://ahsanhabibkushal.vercel.app/)

---

<div align="center">

**KhamarBari: Bringing Agriculture and Technology Together** 🌱

</div>
