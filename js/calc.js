/**
 * Pure calculation and validation helpers for Daily Electricity Consumption Tracking System.
 */
(function (globalScope) {
    "use strict";

    function toFiniteNumber(value, fieldName) {
        if (value === null || value === undefined || typeof value === "boolean") {
            throw new Error(`${fieldName} must be a valid number.`);
        }
        const trimmed = typeof value === "string" ? value.trim() : value;
        if (trimmed === "") {
            throw new Error(`${fieldName} is required.`);
        }
        const num = Number(trimmed);
        if (!Number.isFinite(num)) {
            throw new Error(`${fieldName} must be a finite number.`);
        }
        return num;
    }

    function parseIsoDate(rawDate) {
        const val = String(rawDate || "").trim();
        if (!val) {
            throw new Error("Date is required.");
        }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(val)) {
            throw new Error("Please enter a valid date in YYYY-MM-DD format.");
        }
        const [y, m, d] = val.split("-").map(Number);
        const dt = new Date(Date.UTC(y, m - 1, d));
        if (
            dt.getUTCFullYear() !== y ||
            dt.getUTCMonth() + 1 !== m ||
            dt.getUTCDate() !== d
        ) {
            throw new Error("Please enter a valid calendar date.");
        }
        return val;
    }

    function meterConsumption(previousReading, currentReading) {
        const prevVal = toFiniteNumber(previousReading, "Previous reading");
        const currVal = toFiniteNumber(currentReading, "Current reading");
        if (prevVal < 0 || currVal < 0) {
            throw new Error("Meter readings cannot be negative.");
        }
        if (currVal < prevVal) {
            throw new Error("Current reading cannot be less than previous reading.");
        }
        return Math.round((currVal - prevVal) * 10000) / 10000;
    }

    function applianceConsumption(powerWatt, quantity, hours) {
        const watts = toFiniteNumber(powerWatt, "Power (watts)");
        const qty = toFiniteNumber(quantity, "Quantity");
        const hrs = toFiniteNumber(hours, "Hours");
        if (watts < 0) throw new Error("Power (watts) cannot be negative.");
        if (qty < 0) throw new Error("Quantity cannot be negative.");
        if (hrs < 0) throw new Error("Hours cannot be negative.");
        return Math.round(((watts * qty * hrs) / 1000) * 10000) / 10000;
    }

    function estimateCost(kwh, tariffRate = 6.0) {
        const units = toFiniteNumber(kwh, "Consumption (kWh)");
        const rate = toFiniteNumber(tariffRate, "Tariff rate");
        if (units < 0) throw new Error("Consumption (kWh) cannot be negative.");
        if (rate < 0) throw new Error("Tariff rate cannot be negative.");
        return Math.round(units * rate * 100) / 100;
    }

    const VoltCalc = {
        toFiniteNumber,
        parseIsoDate,
        meterConsumption,
        applianceConsumption,
        estimateCost,
    };

    if (typeof module !== "undefined" && module.exports) {
        module.exports = VoltCalc;
    } else {
        globalScope.VoltCalc = VoltCalc;
    }
})(typeof window !== "undefined" ? window : globalThis);
