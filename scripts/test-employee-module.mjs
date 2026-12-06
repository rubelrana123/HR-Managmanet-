// Run with bun scripts/test-employee-module.mjs against local Postgres.
// Creates a disposable sibling database and runs the actual migrations and authenticated HTTP routes.
import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { once } from "node:events";
import pg from "pg";

const source = new URL(process.env.DATABASE_URL);
assert(["localhost", "127.0.0.1", "[::1]"].includes(source.hostname), "Use a local PostgreSQL server");
const db = "employee_test_" + randomUUID().replaceAll("-", "");
const control = new pg.Client({ connectionString: source.href });
await control.connect();
await control.query('CREATE DATABASE "' + db + '"');
let prisma, server;
try {
    source.pathname = "/" + db;
    process.env.DATABASE_URL = source.href;
    const migration = execFileSync("node", ["node_modules/prisma/build/index.js", "migrate", "deploy"], {
        env: { ...process.env, DATABASE_URL: source.href }, encoding: "utf8",
    });
    assert.ok(migration.includes(db), "Migration did not select the disposable database");
    ({ prisma } = await import("../src/app/lib/prisma.ts"));
    const { default: app } = await import("../src/app.ts");
    const { UserService } = await import("../src/app/module/user/user.service.ts");
    const { processEmploymentChanges } = await import("../src/app/module/employee/employmentHistory.ts");
    const { dateTimeUtils } = await import("../src/app/utils/dateTime.ts");
    server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    const base = "http://127.0.0.1:" + server.address().port + "/api/v1";
    const password = "Demo-" + randomUUID().slice(0, 12);
    async function request(method, path, auth, body, expected = 200) {
        const res = await fetch(base + path, { method, headers: { "Content-Type": "application/json", ...auth }, body: body && JSON.stringify(body) });
        const result = await res.json();
        assert.equal(res.status, expected, method + " " + path + " " + result.message);
        return result;
    }
    async function tenant(name) {
        const company = await prisma.company.create({ data: { name, subDomain: name } });
        const email = name + "@example.test";
        await UserService.createAdmin({ companyId: company.id, role: "ADMIN", password, admin: { name: "Test Administrator", email } });
        const login = (await request("POST", "/auth/login", {}, { email, password })).data;
        return { company, auth: { Authorization: "Bearer " + login.accessToken, "x-session-token": login.token } };
    }
    const a = await tenant("records-a"), b = await tenant("records-b");
    const person = {
        employeeCode: "RT-101", firstName: "Directory", lastName: "Target", email: "employee101@example.test", gender: "OTHER",
        mobileNumber: "01234567890", joinDate: "2020-01-01", dateOfBirth: "1995-03-04", bloodGroup: "O_POSITIVE"
    };
    const created = (await request("POST", "/users/create-employee", a.auth, { password, employee: person }, 201)).data;
    const path = "/employees/" + created.id;
    const read = async () => (await request("GET", path, a.auth)).data;
    assert.deepEqual((await read()).educationRecords, []);
    assert.deepEqual((await read()).familyMembers, []);
    await request("POST", "/users/create-employee", a.auth, { password, employee: person }, 409);
    const family = (await request("POST", path + "/family", a.auth, { name: "Family One", relationship: "Parent" }, 201)).data;
    const one = (await request("POST", path + "/education", a.auth, { qualification: "BSc", institution: "College A" }, 201)).data;
    const two = (await request("POST", path + "/education", a.auth, { qualification: "MSc", institution: "College B" }, 201)).data;
    await request("PATCH", path + "/education/" + two.id, a.auth, { institution: "University B", graduationYear: 2021 });
    await request("PATCH", path + "/education/" + one.id, a.auth, { result: "Honours" });
    const reloaded = (await read()).educationRecords;
    assert.equal(reloaded.length, 2);
    assert.equal(reloaded.find(x => x.id === one.id).institution, "College A");
    assert.equal(reloaded.find(x => x.id === two.id).institution, "University B");
    for (const [section, record, body] of [["family", family, { name: "Other", relationship: "Parent" }], ["education", one, { qualification: "Other", institution: "Other" }]]) {
        await request("GET", path + "/" + section, b.auth, undefined, 404);
        await request("POST", path + "/" + section, b.auth, body, 404);
        await request("PATCH", path + "/" + section + "/" + record.id, b.auth, body, 404);
        await request("DELETE", path + "/" + section + "/" + record.id, b.auth, undefined, 404);
    }
    await request("PATCH", path + "/family/" + family.id, a.auth, { occupation: "Teacher" });
    await request("DELETE", path + "/family/" + family.id, a.auth);
    assert.equal((await read()).familyMembers.length, 0);

    const users = Array.from({ length: 100 }, (_, i) => ({ id: randomUUID(), email: "fixture" + i + "@example.test", name: "Other", companyId: a.company.id }));
    await prisma.user.createMany({ data: users });
    await prisma.employee.createMany({
        data: users.map((u, i) => ({
            companyId: a.company.id, userId: u.id,
            employeeCode: "RT-" + String(i + 1).padStart(3, "0"), firstName: "A", email: u.email, gender: "OTHER", joinDate: new Date("2020-01-01")
        }))
    });
    const lookup = "/employees?view=lookup&sortBy=employeeCode&sortOrder=asc&limit=100";
    assert.equal((await request("GET", lookup + "&page=1", a.auth)).data.length, 100);
    assert.equal((await request("GET", lookup + "&page=2", a.auth)).data[0].id, created.id);
    assert.equal((await request("GET", "/employees?searchTerm=RT-101&sortBy=firstName&limit=25&page=1", a.auth)).data[0].id, created.id);
    assert.equal((await request("GET", lookup + "&page=1", b.auth)).data.length, 0);

    const makeEmployee = async (employeeCode, email) => (await request("POST", "/users/create-employee", a.auth, {
        password, employee: { ...person, employeeCode, email },
    }, 201)).data;
    const supervisor = await makeEmployee("SUPERVISOR", "supervisor@example.test");
    const employeeLogin = (await request("POST", "/auth/login", {}, { email: supervisor.email, password })).data;
    const employeeAuth = { Authorization: "Bearer " + employeeLogin.accessToken, "x-session-token": employeeLogin.token };
    const accessPath = "/users/access/" + supervisor.userId;
    await request("GET", "/users/access/catalog", employeeAuth, undefined, 403);
    await request("GET", accessPath, b.auth, undefined, 404);
    await request("GET", "/reports/attendance/daily", employeeAuth, undefined, 403);
    await request("PATCH", path, a.auth, { employee: { supervisorId: supervisor.id } });
    const visibility = (await request("GET", "/auth/me", employeeAuth)).data;
    assert.equal(visibility.isSupervisor, true);
    assert.ok(visibility.permissions.some(grant => grant.permission === "attendance.read" && grant.scope === "DIRECT_REPORTS"));
    assert.ok(!visibility.permissions.some(grant => grant.permission === "leave.approve"));
    await request("GET", "/leaves", employeeAuth);
    const teamLookup = (await request("GET", "/employees?view=lookup", employeeAuth)).data;
    assert.deepEqual(teamLookup.map(row => row.id), [created.id]);
    const now = dateTimeUtils.todayIn(a.company.timeZone);
    const type = await prisma.leaveType.create({ data: { companyId: a.company.id, name: "Unpaid", code: "UP", isUnpaid: true } });
    const leave = await prisma.leaveApplication.create({ data: {
        companyId: a.company.id, employeeId: created.id, leaveTypeId: type.id,
        fromDate: new Date(now), toDate: new Date(now), dayCount: 1, reason: "Test request",
    } });
    await request("PATCH", "/leaves/" + leave.id, employeeAuth, { status: "REJECTED" }, 403);
    const grants = [
        { permission: "leave.approve", scope: "DIRECT_REPORTS" },
        { permission: "employees.read", scope: "COMPANY" },
        { permission: "employees.write", scope: "COMPANY" },
        { permission: "attendance.reports", scope: "COMPANY" },
    ];
    await request("PUT", accessPath + "/grants", a.auth, { version: 0, grants });
    await request("PUT", accessPath + "/grants", a.auth, { version: 0, grants: [] }, 409);
    await request("PATCH", path, employeeAuth, { employee: { supervisorId: null } }, 403);
    await request("PATCH", "/leaves/" + leave.id, employeeAuth, { status: "REJECTED" });
    await request("GET", "/employees", employeeAuth);
    await request("GET", "/reports/attendance/daily?fromDate=" + now + "&toDate=" + now, employeeAuth);
    await request("POST", "/attendance/process", employeeAuth, {}, 403);
    const adminId = (await prisma.user.findFirstOrThrow({ where: { companyId: a.company.id, role: "ADMIN" }, select: { id: true } })).id;
    await request("PATCH", "/users/access/" + adminId + "/status", a.auth, { version: 0, status: "BLOCKED" }, 404);
    await request("PUT", accessPath + "/grants", a.auth, { version: 1, grants: [] });
    await request("GET", "/employees", employeeAuth, undefined, 403);
    await request("PATCH", path, a.auth, { employee: { supervisorId: null } });
    await request("GET", "/leaves", employeeAuth, undefined, 403);
    await request("PATCH", accessPath + "/status", a.auth, { version: 2, status: "BLOCKED" });
    await request("GET", "/auth/me", employeeAuth, undefined, 401);
    await request("PATCH", accessPath + "/status", a.auth, { version: 3, status: "ACTIVE" });
    await request("POST", "/auth/login", {}, { email: supervisor.email, password });
    assert.equal(await prisma.userAccessAudit.count({ where: { targetUserId: supervisor.userId } }), 4);
    console.log("PASS: supervisor visibility, delegated approval, role isolation, revocation, suspension and access audit.");

    const today = dateTimeUtils.todayIn(a.company.timeZone);
    const branch = await prisma.branch.create({ data: { name: "North", companyId: a.company.id } });
    const otherBranch = await prisma.branch.create({ data: { name: "Elsewhere", companyId: b.company.id } });
    const schedule = (changes, date = today, status = 201) => request("POST", path + "/changes", a.auth, { changes, effectiveDate: date }, status);
    await schedule({ branchId: otherBranch.id }, today, 400);
    await request("POST", path + "/changes", b.auth, { effectiveDate: today, changes: { jobStatus: "CONFIRMED" } }, 404);
    const future = (await schedule({ jobStatus: "CONFIRMED", branchId: branch.id }, "2199-01-01")).data;
    assert.equal(future.state, "PENDING");
    assert.equal((await read()).jobStatus, "ACTIVE");
    const cancelled = (await schedule({ jobStatus: "RELEASED" }, "2199-02-01")).data;
    await request("DELETE", path + "/changes/" + cancelled.id, a.auth);
    // Advance only the fixture's due date, then run the production catch-up worker twice.
    await prisma.employeeEmploymentChange.update({ where: { id: future.id }, data: { effectiveDate: new Date(today) } });
    await Promise.all([processEmploymentChanges(), processEmploymentChanges()]);
    const applied = await read();
    assert.equal(applied.jobStatus, "CONFIRMED");
    assert.equal(applied.branch.id, branch.id);
    assert.equal(applied.employmentChanges.find(e => e.id === future.id).previousLabels.jobStatus, "ACTIVE");
    assert.equal(applied.employmentChanges.find(e => e.id === cancelled.id).state, "CANCELLED");
    await request("PATCH", path, a.auth, { employee: { branchId: null } });
    assert.equal((await read()).employmentChanges.find(e => e.previousLabels?.branchId === "North").targetLabels.branchId, null);
    await schedule({ jobStatus: "CONFIRMED" });
    console.log("PASS: optional onboarding, independent education edits, tenant isolation, employee 101, duplicate import, scheduled transfer/status, cancellation, concurrent catch-up and history.");
} finally {
    if (server) await new Promise(resolve => server.close(resolve));
    if (prisma) await prisma.$disconnect();
    await control.query('DROP DATABASE "' + db + '" WITH (FORCE)');
    await control.end();
}
