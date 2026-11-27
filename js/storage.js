/**
 * Browser localStorage persistence layer with automatic 35-day demo seed.
 */
(function (globalScope) {
    "use strict";

    const KEYS = {
        INIT: "volttrack_initialized_v1",
        USERS: "volttrack_users_v1",
        SETTINGS: "volttrack_settings_v1",
        CONSUMPTION: "volttrack_consumption_v1",
        APPLIANCES: "volttrack_appliances_v1",
        SESSION: "volttrack_session_v1",
    };

    const DEMO_EMAIL = "demo@example.com";
    const DEMO_PASS = "demo1234";

    function readJson(key, fallback) {
        try {
            const raw = localStorage.getItem(key);
            return raw ? JSON.parse(raw) : fallback;
        } catch {
            return fallback;
        }
    }

    function writeJson(key, value) {
        localStorage.setItem(key, JSON.stringify(value));
    }

    function formatIsoDate(dt) {
        const y = dt.getFullYear();
        const m = String(dt.getMonth() + 1).padStart(2, "0");
        const d = String(dt.getDate()).padStart(2, "0");
        return `${y}-${m}-${d}`;
    }

    function addDays(baseDate, delta) {
        const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
        d.setDate(d.getDate() + delta);
        return d;
    }

    // Lightweight deterministic hash (Web Crypto SHA-256 when available, FNV/salted fallback for file://)
    async function hashPassword(password) {
        const input = `volttrack:${password}`;
        if (typeof crypto !== "undefined" && crypto.subtle) {
            const data = new TextEncoder().encode(input);
            const digest = await crypto.subtle.digest("SHA-256", data);
            return Array.from(new Uint8Array(digest))
                .map((b) => b.toString(16).padStart(2, "0"))
                .join("");
        }
        let h1 = 0x811c9dc5;
        for (let i = 0; i < input.length; i += 1) {
            h1 ^= input.charCodeAt(i);
            h1 = Math.imul(h1, 0x01000193);
        }
        return `fnv_${(h1 >>> 0).toString(16)}`;
    }

    async function seedDemoData(forceReset = false) {
        if (!forceReset && localStorage.getItem(KEYS.INIT)) {
            return;
        }

        const demoPasswordHash = await hashPassword(DEMO_PASS);
        const demoUser = {
            id: 1,
            name: "Demo Student",
            email: DEMO_EMAIL,
            passwordHash: demoPasswordHash,
        };

        const tariff = 6.0;
        const defaultSettings = {
            1: {
                userId: 1,
                tariffRate: tariff,
                dailyLimit: 10.0,
                monthlyLimit: 300.0,
            },
        };

        const sampleAppliances = [
            { id: 1, userId: 1, name: "Air Conditioner (1.5 Ton)", powerWatt: 1500, quantity: 1, dailyHours: 4 },
            { id: 2, userId: 1, name: "Refrigerator", powerWatt: 180, quantity: 1, dailyHours: 24 },
            { id: 3, userId: 1, name: "Ceiling Fans", powerWatt: 75, quantity: 3, dailyHours: 8 },
            { id: 4, userId: 1, name: "LED Lights", powerWatt: 12, quantity: 6, dailyHours: 6 },
            { id: 5, userId: 1, name: "Laptop & Router", powerWatt: 65, quantity: 2, dailyHours: 7 },
            { id: 6, userId: 1, name: "Water Heater (Geyser)", powerWatt: 2000, quantity: 1, dailyHours: 0.75 },
        ];

        const dailyPattern = [
            7.4, 8.2, 11.5, 9.1, 6.8, 12.3, 8.5,
            7.9, 9.4, 10.8, 8.1, 7.2, 13.0, 9.6,
            8.4, 7.7, 11.2, 9.0, 8.3, 6.9, 10.4,
            8.8, 9.5, 12.1, 7.6, 8.9, 11.0, 9.2,
            7.8, 8.6, 10.6, 9.3, 8.0, 9.7, 11.4,
        ];

        const today = new Date();
        const records = [];
        let reading = 1200.0;
        let nextId = 1;

        dailyPattern.forEach((delta, idx) => {
            const entryDate = formatIsoDate(addDays(today, -(dailyPattern.length - 1 - idx)));
            const prevR = Math.round(reading * 100) / 100;
            const currR = Math.round((reading + delta) * 100) / 100;
            const kwh = globalScope.VoltCalc.meterConsumption(prevR, currR);
            const cost = globalScope.VoltCalc.estimateCost(kwh, tariff);
            records.push({
                id: nextId++,
                userId: 1,
                date: entryDate,
                sourceType: "meter",
                applianceName: null,
                powerWatt: null,
                quantity: null,
                hours: null,
                previousReading: prevR,
                currentReading: currR,
                kwh,
                cost,
                createdAt: new Date().toISOString(),
            });
            reading = currR;
        });

        const applianceLogs = [
            [-4, "Water Heater (Geyser)", 2000, 1, 1],
            [-2, "Air Conditioner (1.5 Ton)", 1500, 1, 2],
            [0, "Laptop & Router", 65, 2, 6],
        ];
        applianceLogs.forEach(([offset, name, watts, qty, hours]) => {
            const kwh = globalScope.VoltCalc.applianceConsumption(watts, qty, hours);
            const cost = globalScope.VoltCalc.estimateCost(kwh, tariff);
            records.push({
                id: nextId++,
                userId: 1,
                date: formatIsoDate(addDays(today, offset)),
                sourceType: "appliance",
                applianceName: name,
                powerWatt: watts,
                quantity: qty,
                hours,
                previousReading: null,
                currentReading: null,
                kwh,
                cost,
                createdAt: new Date().toISOString(),
            });
        });

        writeJson(KEYS.USERS, [demoUser]);
        writeJson(KEYS.SETTINGS, defaultSettings);
        writeJson(KEYS.APPLIANCES, sampleAppliances);
        writeJson(KEYS.CONSUMPTION, records);
        localStorage.setItem(KEYS.INIT, "1");
    }

    function getCurrentUser() {
        const session = readJson(KEYS.SESSION, null);
        if (!session || !session.userId) return null;
        const users = readJson(KEYS.USERS, []);
        return users.find((u) => u.id === session.userId) || null;
    }

    async function registerUser(name, email, password) {
        const normalizedEmail = email.trim().toLowerCase();
        const users = readJson(KEYS.USERS, []);
        if (users.some((u) => u.email === normalizedEmail)) {
            throw new Error("An account with that email already exists.");
        }
        const nextId = users.reduce((max, u) => Math.max(max, u.id), 0) + 1;
        const passwordHash = await hashPassword(password);
        const newUser = { id: nextId, name: name.trim(), email: normalizedEmail, passwordHash };
        users.push(newUser);
        writeJson(KEYS.USERS, users);

        const settingsMap = readJson(KEYS.SETTINGS, {});
        settingsMap[nextId] = { userId: nextId, tariffRate: 6.0, dailyLimit: 10.0, monthlyLimit: 300.0 };
        writeJson(KEYS.SETTINGS, settingsMap);
        writeJson(KEYS.SESSION, { userId: nextId });
        return newUser;
    }

    async function loginUser(email, password) {
        const normalizedEmail = email.trim().toLowerCase();
        const users = readJson(KEYS.USERS, []);
        const user = users.find((u) => u.email === normalizedEmail);
        const passwordHash = await hashPassword(password);
        if (!user || user.passwordHash !== passwordHash) {
            throw new Error("Invalid email or password.");
        }
        writeJson(KEYS.SESSION, { userId: user.id });
        return user;
    }

    function logoutUser() {
        localStorage.removeItem(KEYS.SESSION);
    }

    function getUserSettings(userId) {
        const settingsMap = readJson(KEYS.SETTINGS, {});
        if (!settingsMap[userId]) {
            settingsMap[userId] = { userId, tariffRate: 6.0, dailyLimit: 10.0, monthlyLimit: 300.0 };
            writeJson(KEYS.SETTINGS, settingsMap);
        }
        return settingsMap[userId];
    }

    function updateUserSettings(userId, tariffRate, dailyLimit, monthlyLimit) {
        const settingsMap = readJson(KEYS.SETTINGS, {});
        settingsMap[userId] = {
            userId,
            tariffRate: Math.round(tariffRate * 100) / 100,
            dailyLimit: Math.round(dailyLimit * 100) / 100,
            monthlyLimit: Math.round(monthlyLimit * 100) / 100,
        };
        writeJson(KEYS.SETTINGS, settingsMap);
    }

    function updateUserProfile(userId, name) {
        const users = readJson(KEYS.USERS, []);
        const user = users.find((u) => u.id === userId);
        if (!user) throw new Error("User not found.");
        user.name = name.trim();
        writeJson(KEYS.USERS, users);
    }

    async function changeUserPassword(userId, currentPassword, newPassword) {
        const users = readJson(KEYS.USERS, []);
        const user = users.find((u) => u.id === userId);
        if (!user) throw new Error("User not found.");
        const currentHash = await hashPassword(currentPassword);
        if (user.passwordHash !== currentHash) {
            throw new Error("Current password is incorrect.");
        }
        user.passwordHash = await hashPassword(newPassword);
        writeJson(KEYS.USERS, users);
    }

    function getUserEntries(userId) {
        return readJson(KEYS.CONSUMPTION, [])
            .filter((r) => r.userId === userId)
            .sort((a, b) => (b.date !== a.date ? b.date.localeCompare(a.date) : b.id - a.id));
    }

    function getLastMeterReading(userId) {
        const meterEntries = getUserEntries(userId).filter(
            (r) => r.sourceType === "meter" && r.currentReading !== null && r.currentReading !== undefined
        );
        return meterEntries.length ? meterEntries[0].currentReading : null;
    }

    function addEntry(userId, entry) {
        const all = readJson(KEYS.CONSUMPTION, []);
        const nextId = all.reduce((max, r) => Math.max(max, r.id), 0) + 1;
        const created = {
            id: nextId,
            userId,
            ...entry,
            createdAt: new Date().toISOString(),
        };
        all.push(created);
        writeJson(KEYS.CONSUMPTION, all);
        return created;
    }

    function updateEntry(userId, entryId, updatedFields) {
        const all = readJson(KEYS.CONSUMPTION, []);
        const idx = all.findIndex((r) => r.id === entryId && r.userId === userId);
        if (idx === -1) throw new Error("Record not found.");
        all[idx] = { ...all[idx], ...updatedFields };
        writeJson(KEYS.CONSUMPTION, all);
        return all[idx];
    }

    function deleteEntry(userId, entryId) {
        const all = readJson(KEYS.CONSUMPTION, []);
        const filtered = all.filter((r) => !(r.id === entryId && r.userId === userId));
        writeJson(KEYS.CONSUMPTION, filtered);
    }

    function getUserAppliances(userId) {
        return readJson(KEYS.APPLIANCES, [])
            .filter((a) => a.userId === userId)
            .sort((a, b) => a.name.localeCompare(b.name));
    }

    function addAppliance(userId, appliance) {
        const all = readJson(KEYS.APPLIANCES, []);
        const nextId = all.reduce((max, a) => Math.max(max, a.id), 0) + 1;
        const created = { id: nextId, userId, ...appliance };
        all.push(created);
        writeJson(KEYS.APPLIANCES, all);
        return created;
    }

    function deleteAppliance(userId, applianceId) {
        const all = readJson(KEYS.APPLIANCES, []);
        const filtered = all.filter((a) => !(a.id === applianceId && a.userId === userId));
        writeJson(KEYS.APPLIANCES, filtered);
    }

    globalScope.VoltStore = {
        DEMO_EMAIL,
        DEMO_PASS,
        formatIsoDate,
        addDays,
        seedDemoData,
        getCurrentUser,
        registerUser,
        loginUser,
        logoutUser,
        getUserSettings,
        updateUserSettings,
        updateUserProfile,
        changeUserPassword,
        getUserEntries,
        getLastMeterReading,
        addEntry,
        updateEntry,
        deleteEntry,
        getUserAppliances,
        addAppliance,
        deleteAppliance,
    };
})(window);
