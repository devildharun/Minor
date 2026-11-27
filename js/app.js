/**
 * Main client-side router, view renderers, charts, validation, and CSV export.
 */
(function () {
    "use strict";

    const ROUTES = ["login", "register", "dashboard", "add", "history", "appliances", "reports", "settings"];
    const activeCharts = {};
    let quickAddDraft = null;
    let historyState = { startDate: "", endDate: "", sourceType: "all", q: "", page: 1 };

    function escapeHtml(str) {
        return String(str ?? "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    function destroyCharts() {
        Object.keys(activeCharts).forEach((key) => {
            if (activeCharts[key]) {
                activeCharts[key].destroy();
                delete activeCharts[key];
            }
        });
    }

    function showFlash(message, category = "info") {
        const stack = document.getElementById("flash-stack");
        if (!stack) return;
        stack.innerHTML = `<div class="alert alert-${escapeHtml(category)}" role="alert">${escapeHtml(message)}</div>`;
        setTimeout(() => {
            if (stack.firstElementChild) stack.firstElementChild.remove();
        }, 5000);
    }

    function clearFlash() {
        const stack = document.getElementById("flash-stack");
        if (stack) stack.innerHTML = "";
    }

    function getRouteFromLocation() {
        const hash = window.location.hash.replace(/^#\/?/, "").split("?")[0].trim().toLowerCase();
        if (ROUTES.includes(hash)) return hash;
        const path = window.location.pathname.replace(/^\/+|\/+$/g, "").toLowerCase();
        if (ROUTES.includes(path)) return path;
        return null;
    }

    function navigate(route) {
        window.location.hash = `#${route}`;
    }

    function renderNavbar(activeRoute, user) {
        const navbar = document.getElementById("navbar");
        if (!navbar) return;

        if (!user) {
            navbar.innerHTML = `
                <div class="container navbar-inner">
                    <a href="#login" class="brand">
                        <span class="brand-icon" aria-hidden="true">&#9889;</span>
                        <span>VoltTrack</span>
                    </a>
                    <nav class="nav-links nav-auth">
                        <a href="#login" class="nav-link ${activeRoute === "login" ? "active" : ""}">Login</a>
                        <a href="#register" class="nav-link ${activeRoute === "register" ? "active" : ""}">Register</a>
                    </nav>
                </div>`;
            return;
        }

        const navItems = [
            ["dashboard", "Dashboard"],
            ["add", "Add Entry"],
            ["history", "History"],
            ["appliances", "Appliances"],
            ["reports", "Reports"],
            ["settings", "Settings"],
        ];

        navbar.innerHTML = `
            <div class="container navbar-inner">
                <a href="#dashboard" class="brand">
                    <span class="brand-icon" aria-hidden="true">&#9889;</span>
                    <span>VoltTrack</span>
                </a>
                <button type="button" class="nav-toggle" id="nav-toggle" aria-label="Toggle navigation" aria-expanded="false">
                    <span></span><span></span><span></span>
                </button>
                <nav class="nav-links" id="nav-links">
                    ${navItems
                        .map(
                            ([route, label]) =>
                                `<a href="#${route}" class="nav-link ${activeRoute === route ? "active" : ""}">${label}</a>`
                        )
                        .join("")}
                    <button type="button" id="logout-btn" class="nav-link nav-logout">Logout</button>
                </nav>
            </div>`;

        const toggle = document.getElementById("nav-toggle");
        const links = document.getElementById("nav-links");
        if (toggle && links) {
            toggle.addEventListener("click", () => {
                const open = links.classList.toggle("open");
                toggle.setAttribute("aria-expanded", String(open));
            });
            links.querySelectorAll("a").forEach((a) => {
                a.addEventListener("click", () => links.classList.remove("open"));
            });
        }

        document.getElementById("logout-btn")?.addEventListener("click", () => {
            VoltStore.logoutUser();
            showFlash("You have been logged out.", "info");
            navigate("login");
        });
    }

    function renderLogin(container) {
        container.innerHTML = `
            <section class="auth-wrapper">
                <div class="card auth-card">
                    <div class="auth-header">
                        <h1>Welcome Back</h1>
                        <p class="muted">Sign in to track your daily electricity consumption and costs.</p>
                    </div>
                    <div id="auth-error" class="alert alert-error hidden" role="alert"></div>
                    <form id="login-form" class="form-stack" novalidate>
                        <div class="form-group">
                            <label for="login-email">Email Address</label>
                            <input type="email" id="login-email" required placeholder="you@example.com" autocomplete="email">
                        </div>
                        <div class="form-group">
                            <label for="login-password">Password</label>
                            <input type="password" id="login-password" required placeholder="Enter your password" autocomplete="current-password">
                        </div>
                        <button type="submit" class="btn btn-primary btn-block">Login</button>
                    </form>
                    <div class="auth-divider"><span>or</span></div>
                    <button type="button" id="demo-login-btn" class="btn btn-outline btn-block">
                        Demo Login (${VoltStore.DEMO_EMAIL})
                    </button>
                    <p class="auth-footer-text">
                        Don't have an account? <a href="#register">Create one</a>
                    </p>
                </div>
            </section>`;

        const errEl = document.getElementById("auth-error");
        document.getElementById("login-form").addEventListener("submit", async (e) => {
            e.preventDefault();
            errEl.classList.add("hidden");
            const email = document.getElementById("login-email").value.trim();
            const pw = document.getElementById("login-password").value;
            if (!email || !pw) {
                errEl.textContent = "Email and password are required.";
                errEl.classList.remove("hidden");
                return;
            }
            try {
                const user = await VoltStore.loginUser(email, pw);
                showFlash(`Welcome back, ${user.name}!`, "success");
                navigate("dashboard");
            } catch (err) {
                errEl.textContent = err.message;
                errEl.classList.remove("hidden");
            }
        });

        document.getElementById("demo-login-btn").addEventListener("click", async () => {
            try {
                const user = await VoltStore.loginUser(VoltStore.DEMO_EMAIL, VoltStore.DEMO_PASS);
                showFlash(`Signed in as ${user.name}.`, "success");
                navigate("dashboard");
            } catch (err) {
                errEl.textContent = err.message;
                errEl.classList.remove("hidden");
            }
        });
    }

    function renderRegister(container) {
        container.innerHTML = `
            <section class="auth-wrapper">
                <div class="card auth-card">
                    <div class="auth-header">
                        <h1>Create Account</h1>
                        <p class="muted">Start monitoring your household electricity usage in minutes.</p>
                    </div>
                    <div id="auth-error" class="alert alert-error hidden" role="alert"></div>
                    <form id="register-form" class="form-stack" novalidate>
                        <div class="form-group">
                            <label for="reg-name">Full Name</label>
                            <input type="text" id="reg-name" required placeholder="Aarav Sharma" autocomplete="name">
                        </div>
                        <div class="form-group">
                            <label for="reg-email">Email Address</label>
                            <input type="email" id="reg-email" required placeholder="you@example.com" autocomplete="email">
                        </div>
                        <div class="form-group">
                            <label for="reg-password">Password (min 6 characters)</label>
                            <input type="password" id="reg-password" minlength="6" required placeholder="Create a password" autocomplete="new-password">
                        </div>
                        <div class="form-group">
                            <label for="reg-confirm">Confirm Password</label>
                            <input type="password" id="reg-confirm" minlength="6" required placeholder="Re-enter password" autocomplete="new-password">
                        </div>
                        <button type="submit" class="btn btn-primary btn-block">Create Account</button>
                    </form>
                    <p class="auth-footer-text">
                        Already registered? <a href="#login">Login here</a>
                    </p>
                </div>
            </section>`;

        const errEl = document.getElementById("auth-error");
        document.getElementById("register-form").addEventListener("submit", async (e) => {
            e.preventDefault();
            errEl.classList.add("hidden");
            const name = document.getElementById("reg-name").value.trim();
            const email = document.getElementById("reg-email").value.trim().toLowerCase();
            const pw = document.getElementById("reg-password").value;
            const confirm = document.getElementById("reg-confirm").value;

            let msg = "";
            if (!name) msg = "Full name is required.";
            else if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) msg = "Please enter a valid email address.";
            else if (pw.length < 6) msg = "Password must be at least 6 characters long.";
            else if (pw !== confirm) msg = "Passwords do not match.";

            if (msg) {
                errEl.textContent = msg;
                errEl.classList.remove("hidden");
                return;
            }
            try {
                await VoltStore.registerUser(name, email, pw);
                showFlash("Account created successfully! Welcome.", "success");
                navigate("dashboard");
            } catch (err) {
                errEl.textContent = err.message;
                errEl.classList.remove("hidden");
            }
        });
    }

    function shiftMonthFirst(refDate, monthsBack) {
        let year = refDate.getFullYear();
        let month = refDate.getMonth() - monthsBack;
        while (month < 0) {
            month += 12;
            year -= 1;
        }
        return new Date(year, month, 1);
    }

    function formatMonthPrefix(dt) {
        return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
    }

    function renderDashboard(container, user) {
        const settings = VoltStore.getUserSettings(user.id);
        const entries = VoltStore.getUserEntries(user.id);
        const today = new Date();
        const todayStr = VoltStore.formatIsoDate(today);
        const weekStartStr = VoltStore.formatIsoDate(VoltStore.addDays(today, -6));
        const monthPrefix = formatMonthPrefix(today);

        const sumStats = (list) => ({
            kwh: Math.round(list.reduce((s, r) => s + r.kwh, 0) * 100) / 100,
            cost: Math.round(list.reduce((s, r) => s + r.cost, 0) * 100) / 100,
        });

        const todayStats = sumStats(entries.filter((r) => r.date === todayStr));
        const weekStats = sumStats(entries.filter((r) => r.date >= weekStartStr && r.date <= todayStr));
        const monthStats = sumStats(entries.filter((r) => r.date.startsWith(monthPrefix)));

        const dailyExceeded = todayStats.kwh > settings.dailyLimit;
        const monthlyExceeded = monthStats.kwh > settings.monthlyLimit;

        const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

        // Daily chart (last 30 days)
        const dailyMap = {};
        entries.forEach((r) => {
            dailyMap[r.date] = (dailyMap[r.date] || 0) + r.kwh;
        });
        const dailyLabels = [];
        const dailyValues = [];
        for (let i = 29; i >= 0; i -= 1) {
            const d = VoltStore.addDays(today, -i);
            const dStr = VoltStore.formatIsoDate(d);
            dailyLabels.push(`${String(d.getDate()).padStart(2, "0")} ${monthNames[d.getMonth()]}`);
            dailyValues.push(Math.round((dailyMap[dStr] || 0) * 100) / 100);
        }

        // Weekly trend (last 6 Mon-Sun weeks)
        const dayOfWeek = (today.getDay() + 6) % 7; // Mon=0..Sun=6
        const currentMonday = VoltStore.addDays(today, -dayOfWeek);
        const weeklyLabels = [];
        const weeklyValues = [];
        for (let w = 5; w >= 0; w -= 1) {
            const wStart = VoltStore.addDays(currentMonday, -7 * w);
            const wEnd = VoltStore.addDays(wStart, 6);
            const sStr = VoltStore.formatIsoDate(wStart);
            const eStr = VoltStore.formatIsoDate(wEnd > today ? today : wEnd);
            const total = entries
                .filter((r) => r.date >= sStr && r.date <= eStr)
                .reduce((sum, r) => sum + r.kwh, 0);
            weeklyLabels.push(`${String(wStart.getDate()).padStart(2, "0")} ${monthNames[wStart.getMonth()]}`);
            weeklyValues.push(Math.round(total * 100) / 100);
        }

        // Monthly comparison + estimated cost line (last 6 months)
        const monthlyLabels = [];
        const monthlyValues = [];
        const monthlyCosts = [];
        for (let m = 5; m >= 0; m -= 1) {
            const mFirst = shiftMonthFirst(today, m);
            const prefix = formatMonthPrefix(mFirst);
            const mStats = sumStats(entries.filter((r) => r.date.startsWith(prefix)));
            monthlyLabels.push(`${monthNames[mFirst.getMonth()]} ${mFirst.getFullYear()}`);
            monthlyValues.push(mStats.kwh);
            monthlyCosts.push(mStats.cost);
        }

        const recent = entries.slice(0, 5);

        container.innerHTML = `
            <section class="page-header">
                <div>
                    <h1>Electricity Consumption Dashboard</h1>
                    <p class="muted">Hello, ${escapeHtml(user.name)}. Tariff: Rs. ${settings.tariffRate.toFixed(2)}/kWh &middot; Daily limit: ${settings.dailyLimit.toFixed(1)} kWh</p>
                </div>
                <div class="page-actions">
                    <a href="#add" class="btn btn-primary">+ Add Entry</a>
                    <a href="#reports" class="btn btn-outline">View Reports</a>
                </div>
            </section>

            ${
                dailyExceeded || monthlyExceeded
                    ? `<div class="warning-banner" role="alert">
                        <strong>Consumption Limit Exceeded!</strong>
                        ${dailyExceeded ? `<span>Today's usage (${todayStats.kwh.toFixed(2)} kWh) has exceeded your daily limit of ${settings.dailyLimit.toFixed(1)} kWh.</span>` : ""}
                        ${monthlyExceeded ? `<span>This month's usage (${monthStats.kwh.toFixed(2)} kWh) has exceeded your monthly limit of ${settings.monthlyLimit.toFixed(1)} kWh.</span>` : ""}
                    </div>`
                    : ""
            }

            <section class="stats-grid">
                <article class="card stat-card ${dailyExceeded ? "stat-danger" : ""}">
                    <div class="stat-label">Today</div>
                    <div class="stat-value">${todayStats.kwh.toFixed(2)} <span class="unit">kWh</span></div>
                    <div class="stat-sub">Est. Rs. ${todayStats.cost.toFixed(2)} &middot; Limit ${settings.dailyLimit.toFixed(1)} kWh</div>
                </article>
                <article class="card stat-card">
                    <div class="stat-label">This Week (Last 7 Days)</div>
                    <div class="stat-value">${weekStats.kwh.toFixed(2)} <span class="unit">kWh</span></div>
                    <div class="stat-sub">Est. Rs. ${weekStats.cost.toFixed(2)}</div>
                </article>
                <article class="card stat-card ${monthlyExceeded ? "stat-danger" : ""}">
                    <div class="stat-label">This Month</div>
                    <div class="stat-value">${monthStats.kwh.toFixed(2)} <span class="unit">kWh</span></div>
                    <div class="stat-sub">Est. Rs. ${monthStats.cost.toFixed(2)} &middot; Limit ${settings.monthlyLimit.toFixed(1)} kWh</div>
                </article>
            </section>

            <section class="charts-grid">
                <article class="card chart-card chart-wide">
                    <div class="card-header">
                        <h2>Daily Consumption (Last 30 Days)</h2>
                        <span class="badge-legend">
                            <span class="dot dot-blue"></span> Normal
                            <span class="dot dot-red"></span> Above ${settings.dailyLimit.toFixed(0)} kWh
                        </span>
                    </div>
                    <div class="chart-container"><canvas id="dailyChart"></canvas></div>
                </article>
                <article class="card chart-card">
                    <div class="card-header"><h2>Weekly Trend (kWh)</h2></div>
                    <div class="chart-container"><canvas id="weeklyChart"></canvas></div>
                </article>
                <article class="card chart-card">
                    <div class="card-header"><h2>Monthly Total &amp; Estimated Cost</h2></div>
                    <div class="chart-container"><canvas id="monthlyChart"></canvas></div>
                </article>
            </section>

            <section class="card">
                <div class="card-header">
                    <h2>Recent Entries</h2>
                    <a href="#history" class="link-subtle">View all &rarr;</a>
                </div>
                ${
                    recent.length
                        ? `<div class="table-responsive">
                            <table class="data-table">
                                <thead>
                                    <tr>
                                        <th>Date</th>
                                        <th>Mode</th>
                                        <th>Details</th>
                                        <th class="text-right">kWh</th>
                                        <th class="text-right">Est. Cost</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${recent
                                        .map(
                                            (r) => `<tr>
                                                <td>${escapeHtml(r.date)}</td>
                                                <td><span class="pill pill-${r.sourceType}">${r.sourceType === "meter" ? "Meter" : "Appliance"}</span></td>
                                                <td>${
                                                    r.sourceType === "meter"
                                                        ? `Meter: ${Number(r.previousReading).toFixed(1)} &rarr; ${Number(r.currentReading).toFixed(1)}`
                                                        : escapeHtml(r.applianceName)
                                                }</td>
                                                <td class="text-right">${r.kwh.toFixed(2)}</td>
                                                <td class="text-right">Rs. ${r.cost.toFixed(2)}</td>
                                            </tr>`
                                        )
                                        .join("")}
                                </tbody>
                            </table>
                        </div>`
                        : `<p class="empty-state">No entries recorded yet. <a href="#add">Add your first reading</a>.</p>`
                }
            </section>`;

        if (typeof Chart !== "undefined") {
            activeCharts.daily = new Chart(document.getElementById("dailyChart"), {
                data: {
                    labels: dailyLabels,
                    datasets: [
                        {
                            type: "bar",
                            label: "Daily Usage (kWh)",
                            data: dailyValues,
                            backgroundColor: dailyValues.map((v) =>
                                v > settings.dailyLimit ? "rgba(239, 68, 68, 0.85)" : "rgba(37, 99, 235, 0.82)"
                            ),
                            borderRadius: 4,
                            order: 2,
                        },
                        {
                            type: "line",
                            label: `Daily Limit (${settings.dailyLimit} kWh)`,
                            data: dailyLabels.map(() => settings.dailyLimit),
                            borderColor: "#dc2626",
                            borderWidth: 2,
                            borderDash: [6, 6],
                            pointRadius: 0,
                            fill: false,
                            order: 1,
                        },
                    ],
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    scales: { y: { beginAtZero: true, title: { display: true, text: "kWh" } } },
                },
            });

            activeCharts.weekly = new Chart(document.getElementById("weeklyChart"), {
                type: "line",
                data: {
                    labels: weeklyLabels,
                    datasets: [
                        {
                            label: "Weekly Total (kWh)",
                            data: weeklyValues,
                            borderColor: "#0284c7",
                            backgroundColor: "rgba(2, 132, 199, 0.14)",
                            fill: true,
                            tension: 0.3,
                            pointRadius: 4,
                        },
                    ],
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    scales: { y: { beginAtZero: true, title: { display: true, text: "kWh" } } },
                },
            });

            activeCharts.monthly = new Chart(document.getElementById("monthlyChart"), {
                data: {
                    labels: monthlyLabels,
                    datasets: [
                        {
                            type: "bar",
                            label: "Monthly kWh",
                            data: monthlyValues,
                            backgroundColor: "rgba(37, 99, 235, 0.78)",
                            borderRadius: 5,
                            yAxisID: "y",
                            order: 2,
                        },
                        {
                            type: "line",
                            label: "Estimated Cost (Rs.)",
                            data: monthlyCosts,
                            borderColor: "#f59e0b",
                            backgroundColor: "#f59e0b",
                            borderWidth: 2.5,
                            tension: 0.25,
                            pointRadius: 4,
                            yAxisID: "y1",
                            order: 1,
                        },
                    ],
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    scales: {
                        y: { beginAtZero: true, position: "left", title: { display: true, text: "kWh" } },
                        y1: {
                            beginAtZero: true,
                            position: "right",
                            grid: { drawOnChartArea: false },
                            title: { display: true, text: "Rs." },
                        },
                    },
                },
            });
        }
    }

    function renderAddEntry(container, user) {
        const settings = VoltStore.getUserSettings(user.id);
        const lastReading = VoltStore.getLastMeterReading(user.id);
        const savedAppliances = VoltStore.getUserAppliances(user.id);
        const todayStr = VoltStore.formatIsoDate(new Date());

        const draft = quickAddDraft;
        quickAddDraft = null;
        const activeTab = draft ? "appliance" : "meter";

        container.innerHTML = `
            <section class="page-header">
                <div>
                    <h1>Add Daily Consumption Entry</h1>
                    <p class="muted">Choose Meter Reading or Appliance Usage. Current tariff: Rs. ${settings.tariffRate.toFixed(2)}/kWh.</p>
                </div>
            </section>
            <div class="entry-layout">
                <section class="card">
                    <div class="tabs" role="tablist" aria-label="Entry Mode">
                        <button type="button" class="tab-btn ${activeTab === "meter" ? "active" : ""}" data-tab="meter" role="tab">Meter Reading</button>
                        <button type="button" class="tab-btn ${activeTab === "appliance" ? "active" : ""}" data-tab="appliance" role="tab">Appliance Usage</button>
                    </div>
                    <div id="entry-error" class="alert alert-error hidden" role="alert"></div>

                    <form id="meter-form" class="form-stack ${activeTab !== "meter" ? "hidden" : ""}" novalidate>
                        <div class="form-group">
                            <label for="meter-date">Date</label>
                            <input type="date" id="meter-date" value="${todayStr}" required>
                        </div>
                        <div class="form-row">
                            <div class="form-group">
                                <label for="previous_reading">
                                    Previous Reading (kWh)
                                    ${lastReading !== null ? '<span class="hint-inline">(Auto-filled from last entry)</span>' : ""}
                                </label>
                                <input type="number" step="any" min="0" id="previous_reading" value="${lastReading !== null ? lastReading : ""}" required placeholder="e.g. 1250">
                            </div>
                            <div class="form-group">
                                <label for="current_reading">Current Reading (kWh)</label>
                                <input type="number" step="any" min="0" id="current_reading" required placeholder="e.g. 1262">
                            </div>
                        </div>
                        <button type="submit" class="btn btn-primary">Save Meter Entry</button>
                    </form>

                    <form id="appliance-form" class="form-stack ${activeTab !== "appliance" ? "hidden" : ""}" novalidate>
                        ${
                            savedAppliances.length
                                ? `<div class="form-group">
                                    <label for="saved-appliance-picker">Quick Pick Saved Appliance (optional)</label>
                                    <select id="saved-appliance-picker">
                                        <option value="">-- Select a saved appliance --</option>
                                        ${savedAppliances
                                            .map(
                                                (a) =>
                                                    `<option value="${escapeHtml(a.name)}" data-watts="${a.powerWatt}" data-qty="${a.quantity}" data-hours="${a.dailyHours}">${escapeHtml(a.name)} (${a.powerWatt} W &times; ${a.quantity})</option>`
                                            )
                                            .join("")}
                                    </select>
                                </div>`
                                : ""
                        }
                        <div class="form-row">
                            <div class="form-group">
                                <label for="appliance-date">Date</label>
                                <input type="date" id="appliance-date" value="${todayStr}" required>
                            </div>
                            <div class="form-group">
                                <label for="appliance_name">Appliance Name</label>
                                <input type="text" id="appliance_name" value="${escapeHtml(draft?.name || "")}" required placeholder="e.g. Air Conditioner">
                            </div>
                        </div>
                        <div class="form-row three-col">
                            <div class="form-group">
                                <label for="power_watt">Power (Watts)</label>
                                <input type="number" step="any" min="0" id="power_watt" value="${draft?.powerWatt ?? ""}" required placeholder="e.g. 1500">
                            </div>
                            <div class="form-group">
                                <label for="quantity">Quantity</label>
                                <input type="number" step="any" min="0" id="quantity" value="${draft?.quantity ?? 1}" required placeholder="e.g. 1">
                            </div>
                            <div class="form-group">
                                <label for="hours">Hours Used</label>
                                <input type="number" step="any" min="0" id="hours" value="${draft?.dailyHours ?? ""}" required placeholder="e.g. 5">
                            </div>
                        </div>
                        <button type="submit" class="btn btn-primary">Save Appliance Entry</button>
                    </form>
                </section>

                <aside class="card preview-card">
                    <h2>Live Preview</h2>
                    <p class="muted">Estimated consumption and cost before saving.</p>
                    <div class="preview-metrics">
                        <div class="preview-box">
                            <span class="preview-label">Calculated Energy</span>
                            <span class="preview-val" id="preview-kwh">0.00 kWh</span>
                        </div>
                        <div class="preview-box">
                            <span class="preview-label">Estimated Cost (@ Rs. ${settings.tariffRate.toFixed(2)})</span>
                            <span class="preview-val" id="preview-cost">Rs. 0.00</span>
                        </div>
                    </div>
                    <p class="preview-note muted" id="preview-status">Enter values to see live calculation.</p>
                </aside>
            </div>`;

        const errEl = document.getElementById("entry-error");
        const meterForm = document.getElementById("meter-form");
        const appForm = document.getElementById("appliance-form");
        const previewKwh = document.getElementById("preview-kwh");
        const previewCost = document.getElementById("preview-cost");
        const previewStatus = document.getElementById("preview-status");

        const setPreview = (kwh, msg) => {
            if (kwh === null) {
                previewKwh.textContent = "0.00 kWh";
                previewCost.textContent = "Rs. 0.00";
                previewStatus.textContent = msg;
                return;
            }
            const cost = VoltCalc.estimateCost(kwh, settings.tariffRate);
            previewKwh.textContent = `${kwh.toFixed(2)} kWh`;
            previewCost.textContent = `Rs. ${cost.toFixed(2)}`;
            previewStatus.textContent = msg;
        };

        const updateMeterPreview = () => {
            try {
                const kwh = VoltCalc.meterConsumption(
                    document.getElementById("previous_reading").value,
                    document.getElementById("current_reading").value
                );
                setPreview(kwh, "Live meter calculation ready.");
            } catch (err) {
                setPreview(null, err.message);
            }
        };

        const updateAppPreview = () => {
            try {
                const kwh = VoltCalc.applianceConsumption(
                    document.getElementById("power_watt").value,
                    document.getElementById("quantity").value,
                    document.getElementById("hours").value
                );
                setPreview(kwh, "Live appliance calculation ready.");
            } catch (err) {
                setPreview(null, err.message);
            }
        };

        document.querySelectorAll(".tab-btn").forEach((btn) => {
            btn.addEventListener("click", () => {
                errEl.classList.add("hidden");
                const mode = btn.dataset.tab;
                document.querySelectorAll(".tab-btn").forEach((b) => b.classList.toggle("active", b === btn));
                meterForm.classList.toggle("hidden", mode !== "meter");
                appForm.classList.toggle("hidden", mode !== "appliance");
                if (mode === "meter") updateMeterPreview();
                else updateAppPreview();
            });
        });

        document.getElementById("saved-appliance-picker")?.addEventListener("change", (e) => {
            const opt = e.target.options[e.target.selectedIndex];
            if (!opt || !opt.value) return;
            document.getElementById("appliance_name").value = opt.value;
            document.getElementById("power_watt").value = opt.dataset.watts || "";
            document.getElementById("quantity").value = opt.dataset.qty || "1";
            document.getElementById("hours").value = opt.dataset.hours || "";
            updateAppPreview();
        });

        ["previous_reading", "current_reading"].forEach((id) =>
            document.getElementById(id).addEventListener("input", updateMeterPreview)
        );
        ["power_watt", "quantity", "hours"].forEach((id) =>
            document.getElementById(id).addEventListener("input", updateAppPreview)
        );

        if (activeTab === "appliance") updateAppPreview();
        else updateMeterPreview();

        meterForm.addEventListener("submit", (e) => {
            e.preventDefault();
            errEl.classList.add("hidden");
            try {
                const entryDate = VoltCalc.parseIsoDate(document.getElementById("meter-date").value);
                const prev = VoltCalc.toFiniteNumber(document.getElementById("previous_reading").value, "Previous reading");
                const curr = VoltCalc.toFiniteNumber(document.getElementById("current_reading").value, "Current reading");
                const kwh = VoltCalc.meterConsumption(prev, curr);
                const cost = VoltCalc.estimateCost(kwh, settings.tariffRate);
                VoltStore.addEntry(user.id, {
                    date: entryDate,
                    sourceType: "meter",
                    applianceName: null,
                    powerWatt: null,
                    quantity: null,
                    hours: null,
                    previousReading: prev,
                    currentReading: curr,
                    kwh,
                    cost,
                });
                showFlash(`Entry saved: ${kwh.toFixed(2)} kWh (Estimated Rs. ${cost.toFixed(2)}).`, "success");
                navigate("dashboard");
            } catch (err) {
                errEl.textContent = err.message;
                errEl.classList.remove("hidden");
            }
        });

        appForm.addEventListener("submit", (e) => {
            e.preventDefault();
            errEl.classList.add("hidden");
            try {
                const entryDate = VoltCalc.parseIsoDate(document.getElementById("appliance-date").value);
                const name = document.getElementById("appliance_name").value.trim();
                if (!name) throw new Error("Appliance name is required.");
                const watts = VoltCalc.toFiniteNumber(document.getElementById("power_watt").value, "Power (watts)");
                const qty = VoltCalc.toFiniteNumber(document.getElementById("quantity").value, "Quantity");
                const hrs = VoltCalc.toFiniteNumber(document.getElementById("hours").value, "Hours");
                const kwh = VoltCalc.applianceConsumption(watts, qty, hrs);
                const cost = VoltCalc.estimateCost(kwh, settings.tariffRate);
                VoltStore.addEntry(user.id, {
                    date: entryDate,
                    sourceType: "appliance",
                    applianceName: name,
                    powerWatt: watts,
                    quantity: qty,
                    hours: hrs,
                    previousReading: null,
                    currentReading: null,
                    kwh,
                    cost,
                });
                showFlash(`Entry saved: ${kwh.toFixed(2)} kWh (Estimated Rs. ${cost.toFixed(2)}).`, "success");
                navigate("dashboard");
            } catch (err) {
                errEl.textContent = err.message;
                errEl.classList.remove("hidden");
            }
        });
    }

    function openEditModal(entry, user, onSaved) {
        const modal = document.getElementById("edit-modal");
        const form = document.getElementById("edit-modal-form");
        const errEl = document.getElementById("edit-modal-error");
        const settings = VoltStore.getUserSettings(user.id);
        errEl.classList.add("hidden");

        form.innerHTML = `
            <div class="form-group">
                <label for="edit-date">Date</label>
                <input type="date" id="edit-date" value="${escapeHtml(entry.date)}" required>
            </div>
            ${
                entry.sourceType === "meter"
                    ? `<div class="form-row">
                        <div class="form-group">
                            <label for="edit-prev">Previous Reading (kWh)</label>
                            <input type="number" step="any" min="0" id="edit-prev" value="${entry.previousReading}" required>
                        </div>
                        <div class="form-group">
                            <label for="edit-curr">Current Reading (kWh)</label>
                            <input type="number" step="any" min="0" id="edit-curr" value="${entry.currentReading}" required>
                        </div>
                    </div>`
                    : `<div class="form-group">
                        <label for="edit-app-name">Appliance Name</label>
                        <input type="text" id="edit-app-name" value="${escapeHtml(entry.applianceName)}" required>
                    </div>
                    <div class="form-row three-col">
                        <div class="form-group">
                            <label for="edit-watts">Watts</label>
                            <input type="number" step="any" min="0" id="edit-watts" value="${entry.powerWatt}" required>
                        </div>
                        <div class="form-group">
                            <label for="edit-qty">Quantity</label>
                            <input type="number" step="any" min="0" id="edit-qty" value="${entry.quantity}" required>
                        </div>
                        <div class="form-group">
                            <label for="edit-hrs">Hours</label>
                            <input type="number" step="any" min="0" id="edit-hrs" value="${entry.hours}" required>
                        </div>
                    </div>`
            }
            <div class="form-actions">
                <button type="submit" class="btn btn-primary">Save Changes</button>
                <button type="button" class="btn btn-outline" id="cancel-edit-btn">Cancel</button>
            </div>`;

        const close = () => modal.classList.add("hidden");
        document.getElementById("close-edit-modal").onclick = close;
        document.getElementById("cancel-edit-btn").onclick = close;

        form.onsubmit = (e) => {
            e.preventDefault();
            errEl.classList.add("hidden");
            try {
                const entryDate = VoltCalc.parseIsoDate(document.getElementById("edit-date").value);
                if (entry.sourceType === "meter") {
                    const prev = VoltCalc.toFiniteNumber(document.getElementById("edit-prev").value, "Previous reading");
                    const curr = VoltCalc.toFiniteNumber(document.getElementById("edit-curr").value, "Current reading");
                    const kwh = VoltCalc.meterConsumption(prev, curr);
                    const cost = VoltCalc.estimateCost(kwh, settings.tariffRate);
                    VoltStore.updateEntry(user.id, entry.id, {
                        date: entryDate,
                        previousReading: prev,
                        currentReading: curr,
                        kwh,
                        cost,
                    });
                } else {
                    const name = document.getElementById("edit-app-name").value.trim();
                    if (!name) throw new Error("Appliance name is required.");
                    const watts = VoltCalc.toFiniteNumber(document.getElementById("edit-watts").value, "Power (watts)");
                    const qty = VoltCalc.toFiniteNumber(document.getElementById("edit-qty").value, "Quantity");
                    const hrs = VoltCalc.toFiniteNumber(document.getElementById("edit-hrs").value, "Hours");
                    const kwh = VoltCalc.applianceConsumption(watts, qty, hrs);
                    const cost = VoltCalc.estimateCost(kwh, settings.tariffRate);
                    VoltStore.updateEntry(user.id, entry.id, {
                        date: entryDate,
                        applianceName: name,
                        powerWatt: watts,
                        quantity: qty,
                        hours: hrs,
                        kwh,
                        cost,
                    });
                }
                close();
                showFlash("Consumption record updated.", "success");
                onSaved();
            } catch (err) {
                errEl.textContent = err.message;
                errEl.classList.remove("hidden");
            }
        };

        modal.classList.remove("hidden");
    }

    function renderHistory(container, user) {
        const allEntries = VoltStore.getUserEntries(user.id);
        const filtered = allEntries.filter((r) => {
            if (historyState.startDate && r.date < historyState.startDate) return false;
            if (historyState.endDate && r.date > historyState.endDate) return false;
            if (historyState.sourceType !== "all" && r.sourceType !== historyState.sourceType) return false;
            if (historyState.q) {
                const needle = historyState.q.toLowerCase();
                const hay = `${r.date} ${r.sourceType} ${r.applianceName || ""}`.toLowerCase();
                if (!hay.includes(needle)) return false;
            }
            return true;
        });

        const perPage = 12;
        const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
        if (historyState.page > totalPages) historyState.page = totalPages;
        const pageItems = filtered.slice((historyState.page - 1) * perPage, historyState.page * perPage);
        const totalKwh = filtered.reduce((s, r) => s + r.kwh, 0);
        const totalCost = filtered.reduce((s, r) => s + r.cost, 0);

        container.innerHTML = `
            <section class="page-header">
                <div>
                    <h1>Consumption History</h1>
                    <p class="muted">Filter, search, edit, or delete your recorded electricity entries.</p>
                </div>
                <div class="page-actions">
                    <a href="#add" class="btn btn-primary">+ Add Entry</a>
                </div>
            </section>

            <section class="card">
                <form id="history-filter-form" class="filter-bar">
                    <div class="form-group">
                        <label for="f-start">From Date</label>
                        <input type="date" id="f-start" value="${escapeHtml(historyState.startDate)}">
                    </div>
                    <div class="form-group">
                        <label for="f-end">To Date</label>
                        <input type="date" id="f-end" value="${escapeHtml(historyState.endDate)}">
                    </div>
                    <div class="form-group">
                        <label for="f-mode">Mode</label>
                        <select id="f-mode">
                            <option value="all" ${historyState.sourceType === "all" ? "selected" : ""}>All Modes</option>
                            <option value="meter" ${historyState.sourceType === "meter" ? "selected" : ""}>Meter</option>
                            <option value="appliance" ${historyState.sourceType === "appliance" ? "selected" : ""}>Appliance</option>
                        </select>
                    </div>
                    <div class="form-group filter-search">
                        <label for="f-q">Search</label>
                        <input type="text" id="f-q" value="${escapeHtml(historyState.q)}" placeholder="Appliance name, date...">
                    </div>
                    <div class="filter-actions">
                        <button type="submit" class="btn btn-primary">Filter</button>
                        <button type="button" id="f-reset" class="btn btn-outline">Reset</button>
                    </div>
                </form>

                <div class="summary-strip">
                    <span><strong>${filtered.length}</strong> matching record(s)</span>
                    <span>Total: <strong>${totalKwh.toFixed(2)} kWh</strong></span>
                    <span>Estimated Cost: <strong>Rs. ${totalCost.toFixed(2)}</strong></span>
                </div>

                ${
                    pageItems.length
                        ? `<div class="table-responsive">
                            <table class="data-table">
                                <thead>
                                    <tr>
                                        <th>Date</th>
                                        <th>Mode</th>
                                        <th>Details</th>
                                        <th class="text-right">kWh</th>
                                        <th class="text-right">Est. Cost</th>
                                        <th class="text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${pageItems
                                        .map(
                                            (r) => `<tr>
                                                <td>${escapeHtml(r.date)}</td>
                                                <td><span class="pill pill-${r.sourceType}">${r.sourceType === "meter" ? "Meter" : "Appliance"}</span></td>
                                                <td>${
                                                    r.sourceType === "meter"
                                                        ? `Meter: ${Number(r.previousReading).toFixed(1)} &rarr; ${Number(r.currentReading).toFixed(1)}`
                                                        : `${escapeHtml(r.applianceName)} (${r.powerWatt} W &times; ${r.quantity} &times; ${r.hours} h)`
                                                }</td>
                                                <td class="text-right">${r.kwh.toFixed(2)}</td>
                                                <td class="text-right">Rs. ${r.cost.toFixed(2)}</td>
                                                <td class="text-right actions-cell">
                                                    <button type="button" class="btn btn-sm btn-outline edit-row-btn" data-id="${r.id}">Edit</button>
                                                    <button type="button" class="btn btn-sm btn-danger delete-row-btn" data-id="${r.id}">Delete</button>
                                                </td>
                                            </tr>`
                                        )
                                        .join("")}
                                </tbody>
                            </table>
                        </div>
                        ${
                            totalPages > 1
                                ? `<nav class="pagination" aria-label="History pages">
                                    ${historyState.page > 1 ? `<button type="button" id="prev-page" class="btn btn-sm btn-outline">&laquo; Previous</button>` : ""}
                                    <span class="page-info">Page ${historyState.page} of ${totalPages}</span>
                                    ${historyState.page < totalPages ? `<button type="button" id="next-page" class="btn btn-sm btn-outline">Next &raquo;</button>` : ""}
                                </nav>`
                                : ""
                        }`
                        : `<p class="empty-state">No records found matching your filters. <a href="#add">Add an entry</a>.</p>`
                }
            </section>`;

        document.getElementById("history-filter-form").addEventListener("submit", (e) => {
            e.preventDefault();
            historyState = {
                startDate: document.getElementById("f-start").value,
                endDate: document.getElementById("f-end").value,
                sourceType: document.getElementById("f-mode").value,
                q: document.getElementById("f-q").value.trim(),
                page: 1,
            };
            renderHistory(container, user);
        });

        document.getElementById("f-reset").addEventListener("click", () => {
            historyState = { startDate: "", endDate: "", sourceType: "all", q: "", page: 1 };
            renderHistory(container, user);
        });

        document.getElementById("prev-page")?.addEventListener("click", () => {
            historyState.page -= 1;
            renderHistory(container, user);
        });
        document.getElementById("next-page")?.addEventListener("click", () => {
            historyState.page += 1;
            renderHistory(container, user);
        });

        container.querySelectorAll(".edit-row-btn").forEach((btn) => {
            btn.addEventListener("click", () => {
                const entry = allEntries.find((r) => r.id === Number(btn.dataset.id));
                if (entry) openEditModal(entry, user, () => renderHistory(container, user));
            });
        });

        container.querySelectorAll(".delete-row-btn").forEach((btn) => {
            btn.addEventListener("click", () => {
                if (!window.confirm("Delete this entry?")) return;
                VoltStore.deleteEntry(user.id, Number(btn.dataset.id));
                showFlash("Record deleted.", "info");
                renderHistory(container, user);
            });
        });
    }

    function renderAppliances(container, user) {
        const settings = VoltStore.getUserSettings(user.id);
        const list = VoltStore.getUserAppliances(user.id).map((a) => {
            const dailyKwh = VoltCalc.applianceConsumption(a.powerWatt, a.quantity, a.dailyHours);
            const dailyCost = VoltCalc.estimateCost(dailyKwh, settings.tariffRate);
            const monthlyKwh = Math.round(dailyKwh * 30 * 100) / 100;
            const monthlyCost = VoltCalc.estimateCost(monthlyKwh, settings.tariffRate);
            return { ...a, dailyKwh, dailyCost, monthlyKwh, monthlyCost };
        });

        container.innerHTML = `
            <section class="page-header">
                <div>
                    <h1>Saved Appliances</h1>
                    <p class="muted">Manage your household appliances, view estimated daily &amp; monthly usage, and quick-add entries.</p>
                </div>
            </section>

            <div class="two-col-grid">
                <section class="card">
                    <h2>Add Appliance</h2>
                    <div id="app-form-error" class="alert alert-error hidden" role="alert"></div>
                    <form id="add-appliance-form" class="form-stack" novalidate>
                        <div class="form-group">
                            <label for="app-name">Appliance Name</label>
                            <input type="text" id="app-name" required placeholder="e.g. Ceiling Fan">
                        </div>
                        <div class="form-row three-col">
                            <div class="form-group">
                                <label for="app-watts">Watts</label>
                                <input type="number" step="any" min="1" id="app-watts" required placeholder="75">
                            </div>
                            <div class="form-group">
                                <label for="app-qty">Quantity</label>
                                <input type="number" min="1" id="app-qty" value="1" required>
                            </div>
                            <div class="form-group">
                                <label for="app-hours">Est. Hours/Day</label>
                                <input type="number" step="any" min="0" max="24" id="app-hours" value="4" required>
                            </div>
                        </div>
                        <button type="submit" class="btn btn-primary">Save Appliance</button>
                    </form>
                </section>

                <section class="card">
                    <div class="card-header">
                        <h2>Electricity Share by Appliance (Monthly Est.)</h2>
                    </div>
                    ${
                        list.length
                            ? `<div class="chart-container chart-sm"><canvas id="applianceChart"></canvas></div>`
                            : `<p class="empty-state">Add appliances to visualize their share of electricity consumption.</p>`
                    }
                </section>
            </div>

            <section class="card">
                <div class="card-header">
                    <h2>Appliance Estimates (@ Rs. ${settings.tariffRate.toFixed(2)}/kWh)</h2>
                </div>
                ${
                    list.length
                        ? `<div class="table-responsive">
                            <table class="data-table">
                                <thead>
                                    <tr>
                                        <th>Appliance</th>
                                        <th class="text-right">Watts</th>
                                        <th class="text-right">Qty</th>
                                        <th class="text-right">Hrs/Day</th>
                                        <th class="text-right">Daily kWh</th>
                                        <th class="text-right">Daily Cost</th>
                                        <th class="text-right">Monthly kWh</th>
                                        <th class="text-right">Monthly Cost</th>
                                        <th class="text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${list
                                        .map(
                                            (a) => `<tr>
                                                <td><strong>${escapeHtml(a.name)}</strong></td>
                                                <td class="text-right">${a.powerWatt} W</td>
                                                <td class="text-right">${a.quantity}</td>
                                                <td class="text-right">${a.dailyHours} h</td>
                                                <td class="text-right">${a.dailyKwh.toFixed(2)}</td>
                                                <td class="text-right">Rs. ${a.dailyCost.toFixed(2)}</td>
                                                <td class="text-right">${a.monthlyKwh.toFixed(2)}</td>
                                                <td class="text-right">Rs. ${a.monthlyCost.toFixed(2)}</td>
                                                <td class="text-right actions-cell">
                                                    <button type="button" class="btn btn-sm btn-primary quick-add-btn" data-id="${a.id}">Quick add usage</button>
                                                    <button type="button" class="btn btn-sm btn-danger delete-app-btn" data-id="${a.id}">Delete</button>
                                                </td>
                                            </tr>`
                                        )
                                        .join("")}
                                </tbody>
                            </table>
                        </div>`
                        : `<p class="empty-state">No saved appliances yet.</p>`
                }
            </section>`;

        const errEl = document.getElementById("app-form-error");
        document.getElementById("add-appliance-form").addEventListener("submit", (e) => {
            e.preventDefault();
            errEl.classList.add("hidden");
            try {
                const name = document.getElementById("app-name").value.trim();
                if (!name) throw new Error("Appliance name is required.");
                const watts = VoltCalc.toFiniteNumber(document.getElementById("app-watts").value, "Watts");
                const qty = VoltCalc.toFiniteNumber(document.getElementById("app-qty").value, "Quantity");
                const dailyHours = VoltCalc.toFiniteNumber(document.getElementById("app-hours").value, "Daily hours");
                if (watts <= 0 || qty <= 0 || dailyHours < 0) {
                    throw new Error("Power and quantity must be positive, and daily hours cannot be negative.");
                }
                if (dailyHours > 24) throw new Error("Daily hours cannot exceed 24 hours.");
                VoltStore.addAppliance(user.id, {
                    name,
                    powerWatt: watts,
                    quantity: Math.round(qty),
                    dailyHours,
                });
                showFlash(`Added appliance '${name}'.`, "success");
                renderAppliances(container, user);
            } catch (err) {
                errEl.textContent = err.message;
                errEl.classList.remove("hidden");
            }
        });

        container.querySelectorAll(".quick-add-btn").forEach((btn) => {
            btn.addEventListener("click", () => {
                const found = list.find((a) => a.id === Number(btn.dataset.id));
                if (found) {
                    quickAddDraft = found;
                    navigate("add");
                }
            });
        });

        container.querySelectorAll(".delete-app-btn").forEach((btn) => {
            btn.addEventListener("click", () => {
                if (!window.confirm("Remove this appliance?")) return;
                VoltStore.deleteAppliance(user.id, Number(btn.dataset.id));
                showFlash("Appliance removed.", "info");
                renderAppliances(container, user);
            });
        });

        if (list.length && typeof Chart !== "undefined") {
            const palette = ["#2563eb", "#0ea5e9", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899", "#14b8a6"];
            activeCharts.appliance = new Chart(document.getElementById("applianceChart"), {
                type: "doughnut",
                data: {
                    labels: list.map((a) => a.name),
                    datasets: [
                        {
                            label: "Est. Monthly kWh",
                            data: list.map((a) => a.monthlyKwh),
                            backgroundColor: list.map((_, idx) => palette[idx % palette.length]),
                            borderWidth: 1,
                        },
                    ],
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: { legend: { position: "right" } },
                },
            });
        }
    }

    function exportRecordsCsv(entries) {
        const header = [
            "Date",
            "Source Type",
            "Appliance Name",
            "Power (W)",
            "Quantity",
            "Hours",
            "Previous Reading",
            "Current Reading",
            "kWh",
            "Estimated Cost (Rs.)",
        ];
        const escapeCsv = (val) => {
            const str = String(val ?? "");
            return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
        };
        const rows = entries.map((r) =>
            [
                r.date,
                r.sourceType,
                r.applianceName ?? "",
                r.powerWatt ?? "",
                r.quantity ?? "",
                r.hours ?? "",
                r.previousReading ?? "",
                r.currentReading ?? "",
                r.kwh.toFixed(2),
                r.cost.toFixed(2),
            ]
                .map(escapeCsv)
                .join(",")
        );
        const csv = [header.join(","), ...rows].join("\n");
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "electricity_consumption_report.csv";
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
    }

    function renderReports(container, user) {
        const settings = VoltStore.getUserSettings(user.id);
        const entries = VoltStore.getUserEntries(user.id);

        // Daily aggregation
        const dailyBuckets = {};
        entries.forEach((r) => {
            if (!dailyBuckets[r.date]) dailyBuckets[r.date] = { date: r.date, entries: 0, kwh: 0, cost: 0 };
            dailyBuckets[r.date].entries += 1;
            dailyBuckets[r.date].kwh += r.kwh;
            dailyBuckets[r.date].cost += r.cost;
        });
        const dailySummary = Object.values(dailyBuckets)
            .map((d) => ({
                ...d,
                kwh: Math.round(d.kwh * 100) / 100,
                cost: Math.round(d.cost * 100) / 100,
                exceeded: d.kwh > settings.dailyLimit,
            }))
            .sort((a, b) => b.date.localeCompare(a.date));

        // Weekly aggregation (Mon-Sun)
        const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
        const fmtShort = (dt) => `${String(dt.getDate()).padStart(2, "0")} ${monthNames[dt.getMonth()]} ${dt.getFullYear()}`;
        const weeklyBuckets = {};
        dailySummary.forEach((d) => {
            const [y, m, day] = d.date.split("-").map(Number);
            const dt = new Date(y, m - 1, day);
            const dow = (dt.getDay() + 6) % 7;
            const monday = VoltStore.addDays(dt, -dow);
            const sunday = VoltStore.addDays(monday, 6);
            const key = VoltStore.formatIsoDate(monday);
            if (!weeklyBuckets[key]) {
                weeklyBuckets[key] = { sortKey: key, label: `${fmtShort(monday)} - ${fmtShort(sunday)}`, kwh: 0, cost: 0 };
            }
            weeklyBuckets[key].kwh += d.kwh;
            weeklyBuckets[key].cost += d.cost;
        });
        const weeklySummary = Object.values(weeklyBuckets)
            .map((w) => ({ ...w, kwh: Math.round(w.kwh * 100) / 100, cost: Math.round(w.cost * 100) / 100 }))
            .sort((a, b) => b.sortKey.localeCompare(a.sortKey));

        // Monthly aggregation
        const monthlyBuckets = {};
        entries.forEach((r) => {
            const m = r.date.slice(0, 7);
            if (!monthlyBuckets[m]) monthlyBuckets[m] = { month: m, entries: 0, kwh: 0, cost: 0 };
            monthlyBuckets[m].entries += 1;
            monthlyBuckets[m].kwh += r.kwh;
            monthlyBuckets[m].cost += r.cost;
        });
        const monthlySummary = Object.values(monthlyBuckets)
            .map((m) => ({
                ...m,
                kwh: Math.round(m.kwh * 100) / 100,
                cost: Math.round(m.cost * 100) / 100,
                exceeded: m.kwh > settings.monthlyLimit,
            }))
            .sort((a, b) => b.month.localeCompare(a.month));

        const highestDay = dailySummary.length ? dailySummary.reduce((a, b) => (b.kwh > a.kwh ? b : a)) : null;
        const lowestDay = dailySummary.length ? dailySummary.reduce((a, b) => (b.kwh < a.kwh ? b : a)) : null;
        const avgDailyKwh = dailySummary.length
            ? Math.round((dailySummary.reduce((s, d) => s + d.kwh, 0) / dailySummary.length) * 100) / 100
            : 0;

        const today = new Date();
        const thisMonthKey = formatMonthPrefix(today);
        const lastMonthKey = formatMonthPrefix(shiftMonthFirst(today, 1));
        const thisM = monthlyBuckets[thisMonthKey] || { kwh: 0, cost: 0 };
        const lastM = monthlyBuckets[lastMonthKey] || { kwh: 0, cost: 0 };

        container.innerHTML = `
            <section class="page-header">
                <div>
                    <h1>Usage &amp; Cost Reports</h1>
                    <p class="muted">Daily, weekly, and monthly summaries with export and print options.</p>
                </div>
                <div class="page-actions no-print">
                    <button type="button" id="export-csv-btn" class="btn btn-outline">Export CSV</button>
                    <button type="button" id="print-report-btn" class="btn btn-primary">Print Report</button>
                </div>
            </section>

            <section class="stats-grid">
                <article class="card stat-card">
                    <div class="stat-label">Average Daily Usage</div>
                    <div class="stat-value">${avgDailyKwh.toFixed(2)} <span class="unit">kWh/day</span></div>
                    <div class="stat-sub">Daily threshold: ${settings.dailyLimit.toFixed(1)} kWh</div>
                </article>
                <article class="card stat-card">
                    <div class="stat-label">Highest Usage Day</div>
                    ${
                        highestDay
                            ? `<div class="stat-value">${highestDay.kwh.toFixed(2)} <span class="unit">kWh</span></div>
                               <div class="stat-sub">${highestDay.date} &middot; Rs. ${highestDay.cost.toFixed(2)}</div>`
                            : `<div class="stat-value">--</div><div class="stat-sub">No records yet</div>`
                    }
                </article>
                <article class="card stat-card">
                    <div class="stat-label">Lowest Usage Day</div>
                    ${
                        lowestDay
                            ? `<div class="stat-value">${lowestDay.kwh.toFixed(2)} <span class="unit">kWh</span></div>
                               <div class="stat-sub">${lowestDay.date} &middot; Rs. ${lowestDay.cost.toFixed(2)}</div>`
                            : `<div class="stat-value">--</div><div class="stat-sub">No records yet</div>`
                    }
                </article>
            </section>

            <section class="card">
                <div class="card-header"><h2>Monthly Comparison (This Month vs Last Month)</h2></div>
                <div class="chart-container chart-sm"><canvas id="comparisonChart"></canvas></div>
            </section>

            <section class="card">
                <div class="card-header"><h2>Monthly Summary</h2></div>
                ${
                    monthlySummary.length
                        ? `<div class="table-responsive">
                            <table class="data-table">
                                <thead>
                                    <tr>
                                        <th>Month</th>
                                        <th class="text-right">Entries</th>
                                        <th class="text-right">Total kWh</th>
                                        <th class="text-right">Est. Cost</th>
                                        <th>Limit Status</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${monthlySummary
                                        .map(
                                            (m) => `<tr>
                                                <td>${m.month}</td>
                                                <td class="text-right">${m.entries}</td>
                                                <td class="text-right">${m.kwh.toFixed(2)}</td>
                                                <td class="text-right">Rs. ${m.cost.toFixed(2)}</td>
                                                <td>${
                                                    m.exceeded
                                                        ? `<span class="pill pill-danger">Above ${settings.monthlyLimit.toFixed(0)} kWh</span>`
                                                        : `<span class="pill pill-ok">Within Limit</span>`
                                                }</td>
                                            </tr>`
                                        )
                                        .join("")}
                                </tbody>
                            </table>
                        </div>`
                        : `<p class="empty-state">No monthly data available yet.</p>`
                }
            </section>

            <div class="two-col-grid">
                <section class="card">
                    <div class="card-header"><h2>Weekly Summary</h2></div>
                    ${
                        weeklySummary.length
                            ? `<div class="table-responsive">
                                <table class="data-table">
                                    <thead><tr><th>Week</th><th class="text-right">kWh</th><th class="text-right">Est. Cost</th></tr></thead>
                                    <tbody>
                                        ${weeklySummary
                                            .slice(0, 12)
                                            .map(
                                                (w) => `<tr>
                                                    <td>${w.label}</td>
                                                    <td class="text-right">${w.kwh.toFixed(2)}</td>
                                                    <td class="text-right">Rs. ${w.cost.toFixed(2)}</td>
                                                </tr>`
                                            )
                                            .join("")}
                                    </tbody>
                                </table>
                            </div>`
                            : `<p class="empty-state">No weekly data available yet.</p>`
                    }
                </section>
                <section class="card">
                    <div class="card-header"><h2>Daily Summary (Recent 31 Days)</h2></div>
                    ${
                        dailySummary.length
                            ? `<div class="table-responsive">
                                <table class="data-table">
                                    <thead><tr><th>Date</th><th class="text-right">kWh</th><th class="text-right">Est. Cost</th><th>Status</th></tr></thead>
                                    <tbody>
                                        ${dailySummary
                                            .slice(0, 31)
                                            .map(
                                                (d) => `<tr>
                                                    <td>${d.date}</td>
                                                    <td class="text-right">${d.kwh.toFixed(2)}</td>
                                                    <td class="text-right">Rs. ${d.cost.toFixed(2)}</td>
                                                    <td>${
                                                        d.exceeded
                                                            ? `<span class="pill pill-danger">Over Limit</span>`
                                                            : `<span class="pill pill-ok">Normal</span>`
                                                    }</td>
                                                </tr>`
                                            )
                                            .join("")}
                                    </tbody>
                                </table>
                            </div>`
                            : `<p class="empty-state">No daily data available yet.</p>`
                    }
                </section>
            </div>`;

        document.getElementById("export-csv-btn").addEventListener("click", () => exportRecordsCsv(entries));
        document.getElementById("print-report-btn").addEventListener("click", () => window.print());

        if (typeof Chart !== "undefined") {
            activeCharts.comparison = new Chart(document.getElementById("comparisonChart"), {
                data: {
                    labels: [`Last Month (${lastMonthKey})`, `This Month (${thisMonthKey})`],
                    datasets: [
                        {
                            type: "bar",
                            label: "Total kWh",
                            data: [Math.round(lastM.kwh * 100) / 100, Math.round(thisM.kwh * 100) / 100],
                            backgroundColor: ["rgba(100, 116, 139, 0.7)", "rgba(37, 99, 235, 0.85)"],
                            borderRadius: 6,
                            yAxisID: "y",
                        },
                        {
                            type: "line",
                            label: "Estimated Cost (Rs.)",
                            data: [Math.round(lastM.cost * 100) / 100, Math.round(thisM.cost * 100) / 100],
                            borderColor: "#f59e0b",
                            backgroundColor: "#f59e0b",
                            borderWidth: 2.5,
                            pointRadius: 5,
                            yAxisID: "y1",
                        },
                    ],
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    scales: {
                        y: { beginAtZero: true, position: "left", title: { display: true, text: "kWh" } },
                        y1: {
                            beginAtZero: true,
                            position: "right",
                            grid: { drawOnChartArea: false },
                            title: { display: true, text: "Rs." },
                        },
                    },
                },
            });
        }
    }

    function renderSettings(container, user) {
        const settings = VoltStore.getUserSettings(user.id);

        container.innerHTML = `
            <section class="page-header">
                <div>
                    <h1>Settings &amp; Profile</h1>
                    <p class="muted">Configure tariff rate, consumption limits, and account details.</p>
                </div>
            </section>
            <div id="settings-error" class="alert alert-error hidden" role="alert"></div>
            <div class="two-col-grid">
                <section class="card">
                    <h2>Tariff &amp; Consumption Thresholds</h2>
                    <form id="limits-form" class="form-stack" novalidate>
                        <div class="form-group">
                            <label for="s-tariff">Tariff Rate (Rs. per kWh)</label>
                            <input type="number" step="any" min="0" id="s-tariff" value="${settings.tariffRate}" required>
                        </div>
                        <div class="form-group">
                            <label for="s-daily">Daily Threshold Limit (kWh/day)</label>
                            <input type="number" step="any" min="0" id="s-daily" value="${settings.dailyLimit}" required>
                        </div>
                        <div class="form-group">
                            <label for="s-monthly">Monthly Threshold Limit (kWh/month)</label>
                            <input type="number" step="any" min="0" id="s-monthly" value="${settings.monthlyLimit}" required>
                        </div>
                        <button type="submit" class="btn btn-primary">Save Preferences</button>
                    </form>
                </section>

                <div class="stack-gap">
                    <section class="card">
                        <h2>Profile</h2>
                        <form id="profile-form" class="form-stack" novalidate>
                            <div class="form-group">
                                <label for="s-email">Email (Read-only)</label>
                                <input type="email" id="s-email" value="${escapeHtml(user.email)}" disabled>
                            </div>
                            <div class="form-group">
                                <label for="s-name">Full Name</label>
                                <input type="text" id="s-name" value="${escapeHtml(user.name)}" required>
                            </div>
                            <button type="submit" class="btn btn-primary">Update Profile</button>
                        </form>
                    </section>

                    <section class="card">
                        <h2>Change Password</h2>
                        <form id="password-form" class="form-stack" novalidate>
                            <div class="form-group">
                                <label for="s-curr-pw">Current Password</label>
                                <input type="password" id="s-curr-pw" required>
                            </div>
                            <div class="form-group">
                                <label for="s-new-pw">New Password (min 6 characters)</label>
                                <input type="password" id="s-new-pw" minlength="6" required>
                            </div>
                            <div class="form-group">
                                <label for="s-confirm-pw">Confirm New Password</label>
                                <input type="password" id="s-confirm-pw" minlength="6" required>
                            </div>
                            <button type="submit" class="btn btn-outline">Change Password</button>
                        </form>
                    </section>
                </div>
            </div>`;

        const errEl = document.getElementById("settings-error");
        const showErr = (msg) => {
            errEl.textContent = msg;
            errEl.classList.remove("hidden");
        };

        document.getElementById("limits-form").addEventListener("submit", (e) => {
            e.preventDefault();
            errEl.classList.add("hidden");
            try {
                const tariff = VoltCalc.toFiniteNumber(document.getElementById("s-tariff").value, "Tariff rate");
                const daily = VoltCalc.toFiniteNumber(document.getElementById("s-daily").value, "Daily limit");
                const monthly = VoltCalc.toFiniteNumber(document.getElementById("s-monthly").value, "Monthly limit");
                if (tariff < 0 || daily < 0 || monthly < 0) {
                    throw new Error("Settings values cannot be negative.");
                }
                VoltStore.updateUserSettings(user.id, tariff, daily, monthly);
                showFlash("Tariff and consumption limits updated.", "success");
                renderSettings(container, VoltStore.getCurrentUser());
            } catch (err) {
                showErr(err.message);
            }
        });

        document.getElementById("profile-form").addEventListener("submit", (e) => {
            e.preventDefault();
            errEl.classList.add("hidden");
            const name = document.getElementById("s-name").value.trim();
            if (!name) return showErr("Name cannot be empty.");
            VoltStore.updateUserProfile(user.id, name);
            showFlash("Profile updated.", "success");
            renderSettings(container, VoltStore.getCurrentUser());
        });

        document.getElementById("password-form").addEventListener("submit", async (e) => {
            e.preventDefault();
            errEl.classList.add("hidden");
            const curr = document.getElementById("s-curr-pw").value;
            const next = document.getElementById("s-new-pw").value;
            const conf = document.getElementById("s-confirm-pw").value;
            if (next.length < 6) return showErr("New password must be at least 6 characters long.");
            if (next !== conf) return showErr("New passwords do not match.");
            try {
                await VoltStore.changeUserPassword(user.id, curr, next);
                showFlash("Password changed successfully.", "success");
                renderSettings(container, VoltStore.getCurrentUser());
            } catch (err) {
                showErr(err.message);
            }
        });
    }

    function renderCurrentRoute() {
        destroyCharts();
        const user = VoltStore.getCurrentUser();
        let route = getRouteFromLocation();

        if (!user) {
            if (route !== "login" && route !== "register") {
                route = "login";
                window.history.replaceState(null, "", "#login");
            }
        } else if (!route || route === "login" || route === "register") {
            route = "dashboard";
            window.history.replaceState(null, "", "#dashboard");
        }

        renderNavbar(route, user);
        const container = document.getElementById("app-view");
        if (!container) return;

        switch (route) {
            case "login":
                renderLogin(container);
                break;
            case "register":
                renderRegister(container);
                break;
            case "dashboard":
                renderDashboard(container, user);
                break;
            case "add":
                renderAddEntry(container, user);
                break;
            case "history":
                renderHistory(container, user);
                break;
            case "appliances":
                renderAppliances(container, user);
                break;
            case "reports":
                renderReports(container, user);
                break;
            case "settings":
                renderSettings(container, user);
                break;
            default:
                renderDashboard(container, user);
        }
    }

    document.addEventListener("DOMContentLoaded", async () => {
        await VoltStore.seedDemoData(false);
        renderCurrentRoute();
        window.addEventListener("hashchange", () => {
            clearFlash();
            renderCurrentRoute();
        });
    });
})();
