/**
 * Demo data for trying the mobile app: one company with an admin, a supervisor and an employee,
 * a branch + office hotspot, a 9-6 policy (Fri/Sat weekend), holidays and leave types.
 *
 *   npm run seed:demo                 (server must be running: npm run dev)
 *   API_URL=http://localhost:5000/api/v1 npm run seed:demo
 *
 * Logs in as the SUPER_ADMIN from .env. Safe to re-run: stops if the demo company already exists.
 * Set the hotspot to your real office later (PATCH /hotspots/:id) so in-zone punches auto-approve.
 */
import "dotenv/config";

const API = (
  process.env.API_URL ?? `http://localhost:${process.env.PORT ?? 5000}/api/v1`
).replace(/\/+$/, "");
const SUB_DOMAIN = "roottop-demo";

const DEMO = {
  admin: { email: "admin@roottop-demo.com", password: "Admin#123" },
  supervisor: { email: "supervisor@roottop-demo.com", password: "Super#123" },
  employee: { email: "employee@roottop-demo.com", password: "Emp#1234" },
};

const call = async (tokens, method, path, body) => {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(tokens && {
        Authorization: `Bearer ${tokens.accessToken}`,
        "x-session-token": tokens.token,
      }),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!json.success)
    throw new Error(`${method} ${path} -> ${res.status} ${json.message ?? ""}`);
  return json.data;
};

const login = (email, password) =>
  call(null, "POST", "/auth/login", { email, password });

const main = async () => {
  if (!process.env.SUPER_ADMIN_EMAIL || !process.env.SUPER_ADMIN_PASSWORD) {
    throw new Error("Set SUPER_ADMIN_EMAIL and SUPER_ADMIN_PASSWORD in .env");
  }

  const sa = await login(
    process.env.SUPER_ADMIN_EMAIL,
    process.env.SUPER_ADMIN_PASSWORD,
  );

  const existing = await call(sa, "GET", "/companies");
  const list = Array.isArray(existing) ? existing : (existing?.data ?? []);
  if (list.some((c) => c.subDomain === SUB_DOMAIN)) {
    console.log(`Demo company "${SUB_DOMAIN}" already exists - nothing to do.`);
    return;
  }

  const company = await call(sa, "POST", "/companies", {
    name: "RootTOP Demo Ltd",
    subDomain: SUB_DOMAIN,
    address: "Dhaka, Bangladesh",
    timeZone: "Asia/Dhaka",
  });
  await call(sa, "POST", "/users/create-admin", {
    password: DEMO.admin.password,
    role: "ADMIN",
    companyId: company.id,
    admin: { name: "Demo Admin", email: DEMO.admin.email },
  });

  const admin = await login(DEMO.admin.email, DEMO.admin.password);
  const A = (method, path, body) => call(admin, method, path, body);

  // remote punches allowed (with approval) so the app works from anywhere while testing
  const branch = await A("POST", "/branches", {
    name: "Head Office",
    isHeadOffice: true,
    allowRemoteAttendance: true,
    requiredRemoteAttendanceApproval: true,
    address: "Gulshan-1, Dhaka",
  });
  const dept = await A("POST", "/departments", {
    code: "IT",
    name: "Information Technology",
  });
  const desig = await A("POST", "/designations", {
    code: "SE",
    name: "Software Engineer",
    position: 5,
  });
  await A("POST", "/hotspots", {
    branchId: branch.id,
    name: "Head Office",
    latitude: 23.7808,
    longitude: 90.4152,
    approvalRadius: 100,
    remoteAttendanceAllowed: true,
    address: "Gulshan-1, Dhaka",
  });

  const policy = await A("POST", "/attendance-policies", {
    name: "General Office 9-6",
    effectiveFrom: "2026-01-01",
    schedule: {
      inTime: "09:00",
      workingHours: 9,
      delayBufferMinutes: 15,
      extremeDelayBufferMinutes: 60,
      earlyOutTime: "17:30",
      weekendDays: [5, 6],
    },
  });
  await A("POST", "/attendance-policy-mappings", {
    policyId: policy.id,
    effectiveDate: "2026-01-01",
  });

  for (const h of [
    {
      description: "Victory Day",
      fromDate: "2026-12-16",
      toDate: "2026-12-16",
    },
    {
      description: "Christmas Day",
      fromDate: "2026-12-25",
      toDate: "2026-12-25",
    },
    {
      description: "International Mother Language Day",
      fromDate: "2027-02-21",
      toDate: "2027-02-21",
    },
  ])
    await A("POST", "/holidays", h);

  for (const t of [
    { name: "Casual leave", code: "CL", yearlyDays: 10 },
    { name: "Sick leave", code: "SL", yearlyDays: 14 },
    {
      name: "Unpaid leave",
      code: "UL",
      isUnpaid: true,
      isHalfDayAllowed: false,
    },
  ])
    await A("POST", "/leave-types", t);

  const base = {
    gender: "MALE",
    joinDate: "2026-01-01",
    dateOfBirth: "1990-01-01",
    bloodGroup: "O_POSITIVE",
    jobStatus: "ACTIVE",
    branchId: branch.id,
    departmentId: dept.id,
    designationId: desig.id,
  };
  const supervisor = await A("POST", "/users/create-employee", {
    password: DEMO.supervisor.password,
    employee: {
      ...base,
      employeeCode: "RT-0001",
      firstName: "Sadia",
      lastName: "Rahman",
      gender: "FEMALE",
      email: DEMO.supervisor.email,
      mobileNumber: "01711000001",
    },
  });
  const supervisorId = supervisor.employee?.id ?? supervisor.id;
  await A("POST", "/users/create-employee", {
    password: DEMO.employee.password,
    employee: {
      ...base,
      employeeCode: "RT-0002",
      firstName: "Abdur",
      lastName: "Karim",
      email: DEMO.employee.email,
      mobileNumber: "01711000002",
      supervisorId,
    },
  });

  console.log("\nDemo data created. Log in to the app with:\n");
  console.table([
    {
      role: "Employee (punch, leave)",
      email: DEMO.employee.email,
      password: DEMO.employee.password,
    },
    {
      role: "Supervisor (also approves)",
      email: DEMO.supervisor.email,
      password: DEMO.supervisor.password,
    },
    {
      role: "Company admin (admin tabs)",
      email: DEMO.admin.email,
      password: DEMO.admin.password,
    },
  ]);
  console.log("The admin is asked to set a new password on first login.\n");
};

main().catch((e) => {
  console.error(`Seed failed: ${e.message}`);
  process.exit(1);
});
