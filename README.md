# Daily Electricity Consumption Tracking System (Frontend)

A pure static frontend web application for monitoring daily household electricity consumption and estimating electricity costs without smart-meter hardware. Ready to deploy directly to **Vercel** with zero backend configuration.

## Features

- **Client-Side Auth & Isolation**: Register, login, logout, and pre-seeded Demo Account (`demo@example.com` / `demo1234`) persisted in browser `localStorage`.
- **Dual Entry Modes**:
  - **Meter Reading**: `kWh = current_reading - previous_reading` (auto-fills previous reading from your latest meter entry).
  - **Appliance Usage**: `kWh = (watts * quantity * hours) / 1000`.
- **Interactive Dashboard**: Summary cards (Today, This Week, This Month), daily/monthly threshold warning banner, daily kWh bar chart (days over threshold in red + dashed limit line), weekly trend line chart, and monthly total + estimated cost chart.
- **History, Appliances & Reports**: Filterable/searchable/paginated history with edit & delete, saved appliances manager with Quick Add & doughnut chart, monthly comparison reports, CSV export, and print support.
- **Configurable Settings**: Tariff rate (default `Rs. 6/kWh`), daily limit (`10 kWh/day`), monthly limit (`300 kWh/month`), profile name, and password update.

> **Disclaimer**: All costs displayed are estimates and may differ from the actual electricity bill (taxes, slabs, and fixed charges are not included).

## Project Structure

```text
minor/
├── index.html       # Single-page application shell
├── css/
│   └── style.css    # Responsive light-theme stylesheet
├── js/
│   ├── calc.js      # Pure calculation & validation helpers
│   ├── storage.js   # localStorage store & 35-day demo seed
│   └── app.js       # Client-side router, views & Chart.js charts
├── vercel.json      # Vercel static rewrite configuration
└── README.md
```

## Deploy to Vercel

1. Push this folder to a GitHub repository and import it in [Vercel](https://vercel.com) (Framework Preset: **Other**, Build Command: *empty*, Output Directory: `.`).
2. Or deploy directly via Vercel CLI:
   ```bash
   npx vercel
   ```

## Run Locally

Serve the root folder with any static HTTP server, for example:
```bash
npx serve .
```
Then open the printed URL and click **Demo Login (`demo@example.com`)** or create a new account.
