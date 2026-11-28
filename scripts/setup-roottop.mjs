/**
 * One-time setup of the "roottop" company so its employees can check in:
 * company admin, Head Office branch + office zone (Mohakhali DOHS), 9-6 policy with Friday off,
 * leave types, and every employee without a branch is placed in Head Office.
 *
 *   npm run setup:roottop          (server must be running: npm run dev)
 *
 * Safe to re-run: each step is skipped when it already exists. Logs in as the SUPER_ADMIN from .env.
 * The admin gets a random temporary password (printed once) and must change it at first login.
 */
import crypto from "node:crypto";
import "dotenv/config";

const API = (process.env.API_URL ?? `http://localhost:${process.env.PORT ?? 5000}/api/v1`).replace(/\/+$/, "");

const COMPANY = "roottop";
const ADMIN = { name: "RootTOP Admin", email: "admin@roottop.com" };
const OFFICE = {
    name: "Head Office",
    address: "Mohakhali DOHS, Dhaka",
    latitude: 23.784278,
    longitude: 90.393703,
    radius: 100,
};
const POLICY = {
    name: "General Office 9-6",
    effectiveFrom: "2026-01-01",
    // weekday numbers: 0 = Sunday ... 5 = Friday
    schedule: { inTime: "09:00", workingHours: 9, delayBufferMinutes: 15, extremeDelayBufferMinutes: 60, earlyOutTime: "17:30", weekendDays: [5] },
};
const LEAVE_TYPES = [
    { name: "Casual leave", code: "CL", yearlyDays: 10 },
    { name: "Sick leave", code: "SL", yearlyDays: 14 },
    { name: "Unpaid leave", code: "UL", isUnpaid: true, isHalfDayAllowed: false },
];

const call = async (tokens, method, path, body) => {
    const res = await fetch(`${API}${path}`, {
        method,
        headers: {
            "Content-Type": "application/json",
            ...(tokens && { Authorization: `Bearer ${tokens.accessToken}`, "x-session-token": tokens.token }),
        },
        body: body ? JSON.stringify(body) : undefined,
    });
    const json = await res.json().catch(() => ({}));
    if (!json.success) throw new Error(`${method} ${path} -> ${res.status} ${json.message ?? ""}`);
    return json.data;
};
const list = (d) => (Array.isArray(d) ? d : d?.data ?? []);
const login = (email, password) => call(null, "POST", "/auth/login", { email, password });

const tempPassword = () => `Rt#${crypto.randomBytes(6).toString("base64url").slice(0, 8)}9`;

const main = async () => {
    if (!process.env.SUPER_ADMIN_EMAIL || !process.env.SUPER_ADMIN_PASSWORD) {
        throw new Error("Set SUPER_ADMIN_EMAIL and SUPER_ADMIN_PASSWORD in .env");
    }
    const sa = await login(process.env.SUPER_ADMIN_EMAIL, process.env.SUPER_ADMIN_PASSWORD);
    const S = (method, path, body) => call(sa, method, path, body);

    const company = list(await S("GET", "/companies")).find((c) => c.subDomain === COMPANY);
    if (!company) throw new Error(`Company "${COMPANY}" not found`);
    const q = `companyId=${company.id}`;

    // 1. company admin
    const admins = list(await S("GET", `/admins?${q}`).catch(() => []));
    let password = null;
    if (!admins.some((a) => a.email === ADMIN.email)) {
        password = tempPassword();
        await S("POST", "/users/create-admin", { role: "ADMIN", companyId: company.id, password, admin: ADMIN });
        console.log(`✔ admin ${ADMIN.email} created`);
    } else {
        console.log(`• admin ${ADMIN.email} already exists`);
    }

    // 2. Head Office branch (outside-office check-ins allowed, but wait for approval)
    let branch = list(await S("GET", `/branches?${q}`)).find((b) => b.name === OFFICE.name);
    if (!branch) {
        branch = await S("POST", "/branches", {
            companyId: company.id,
            name: OFFICE.name,
            isHeadOffice: true,
            allowRemoteAttendance: true,
            requiredRemoteAttendanceApproval: true,
            address: OFFICE.address,
        });
        console.log("✔ branch Head Office created");
    } else {
        console.log("• branch Head Office already exists");
    }

    // 3. office zone
    const zones = list(await S("GET", `/hotspots?${q}`));
    if (!zones.some((z) => z.name === OFFICE.name)) {
        await S("POST", "/hotspots", {
            companyId: company.id,
            branchId: branch.id,
            name: OFFICE.name,
            latitude: OFFICE.latitude,
            longitude: OFFICE.longitude,
            address: OFFICE.address,
            approvalRadius: OFFICE.radius,
        });
        console.log(`✔ office zone ${OFFICE.name} (${OFFICE.latitude}, ${OFFICE.longitude}, ${OFFICE.radius} m) created`);
    } else {
        console.log("• office zone already exists");
    }

    // 4. attendance policy for the whole company
    let policy = list(await S("GET", `/attendance-policies?${q}`)).find((p) => p.name === POLICY.name);
    if (!policy) {
        policy = await S("POST", "/attendance-policies", { companyId: company.id, ...POLICY });
        console.log("✔ policy 09:00-18:00, Friday off created");
    } else {
        console.log("• policy already exists");
    }
    const mappings = list(await S("GET", `/attendance-policy-mappings?${q}`));
    if (!mappings.some((m) => m.policyId === policy.id)) {
        await S("POST", "/attendance-policy-mappings", { companyId: company.id, policyId: policy.id, effectiveDate: POLICY.effectiveFrom });
        console.log("✔ policy applied to the whole company");
    }

    // 5. leave types
    const types = list(await S("GET", `/leave-types?${q}`));
    for (const t of LEAVE_TYPES) {
        if (types.some((x) => x.code === t.code)) continue;
        await S("POST", "/leave-types", { companyId: company.id, ...t });
        console.log(`✔ leave type ${t.name}`);
    }

    // 6. employees without a branch -> Head Office
    const employees = list(await S("GET", `/employees?${q}&limit=500`));
    for (const e of employees.filter((x) => !x.branchId)) {
        await S("PATCH", `/employees/${e.id}`, { employee: { branchId: branch.id } });
        console.log(`✔ ${e.firstName} ${e.lastName ?? ""} -> Head Office`);
    }

    if (password) {
        console.log(`\nAdmin login (shown once, must be changed at first login):\n  ${ADMIN.email}\n  ${password}\n`);
    }
    console.log("Done.");
};

main().catch((e) => {
    console.error(`Setup failed: ${e.message}`);
    process.exit(1);
});
