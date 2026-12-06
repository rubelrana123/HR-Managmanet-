# RootTOP HR Management — API Guide

This file explains what the backend can do. For each feature it lists the endpoints, who can call them, and example requests.
It is updated every time a feature is added or changed. The newest changes are listed under [Changelog](#changelog).

- **Stack:** Express 5, Prisma 7 (PostgreSQL), better-auth, Zod 4
- **Base URL (local):** `http://localhost:5000/api/v1`
- **Health check:** `GET http://localhost:5000/` returns HTTP `201` with `{ "success": true, "message": "API is working" }`.

---

## Contents

1. [Changelog](#changelog)
2. [Getting started](#getting-started)
3. [How the API works](#how-the-api-works)
4. [Auth](#1-auth)
5. [Users (create accounts)](#2-users-create-accounts)
6. [Companies](#3-companies)
7. [Admins](#4-admins)
8. [Branches](#5-branches)
9. [Departments](#6-departments)
10. [Designations](#7-designations)
11. [Employees](#8-employees)
12. [Attendance policies & mappings](#9-attendance-policies--mappings)
13. [Holidays](#10-holidays)
14. [Hotspots (geofence)](#11-hotspots-geofence)
15. [Attendance](#12-attendance)
16. [Attendance reconciliation](#13-attendance-reconciliation)
17. [Leave types](#14-leave-types)
18. [Leave applications & balances](#15-leave-applications--balances)
19. [Employee tracking](#16-employee-tracking)
20. [Field visits](#17-field-visits)
21. [Visit applications](#18-visit-applications)
22. [Reports](#19-reports)
23. [Leave policies](#20-leave-policies)
24. [Demo: full walkthrough](#demo-full-walkthrough)
25. [Not built yet](#not-built-yet)

---

## Changelog

| Date | What changed |
|---|---|
| 2026-11-30 | **Leave policies** (spec LV-4–LV-7): leave years with close + carry-forward, leave groups, leave process policy, leave encashment policy and encashments — see [section 20](#20-leave-policies). Balance `year` is now the **leave-year key** (the year a leave year ends in; = calendar year when none is configured). Leave / visit rules (half day, overlap, longest application, back-dating, notice, negative balance, auto-approve HR entries, longest visit, same-day visits) now come from the process policy; defaults equal the previous fixed rules. Balances gain `encashed`; `leaveType.isHalfDayAllowed` in balances is AND-ed with the policy. Migration `20261130120000_leave_policies` (adds tables + `employees.leaveGroupId`). **Company:** `GET /companies/:id/logo` (logo bytes for PDF letterheads); `PATCH /companies/:id` accepts `null` to clear `logoUrl`, `faviconUrl`, `address`, `contactEmail`, `contactNumber`, `footerContactInfo`. **Attendance policy:** `excludeFromAttendanceReport` now hides that policy's days from the attendance reports. |
| 2026-11-30 | **Reports** (spec ATT-14, LV-8): read-only, unpaginated `/reports/*` endpoints for the web dashboard. See [section 19](#19-reports). No migration. |
| 2026-11-29 | **Apply on behalf:** `POST /leaves`, `GET /leaves/my/preview` and `POST /visit-applications` accept an optional `employeeId`. Company Admins and Employees with the relevant apply-on-behalf permission use it to apply for an employee of their company (anyone else gets `403`); without it you apply for yourself, as before. All the usual checks (in service, balance, overlap, working days) run against that employee. The web dashboard uses this. |
| 2026-11-28 | **Punch rule:** inside an office zone → `APPROVED` automatically; outside every zone (or no zone) → always `PENDING` for approval. Out-of-range punches are no longer refused, and branch remote-attendance settings no longer auto-approve them. |
| 2026-11-28 | `PATCH /leaves/my/:id`: employees edit their own pending leave application; `GET /leaves/my/preview` accepts `excludeId`. |
| 2026-11-26 | **Visit applications** (reference LV-2): `/visit-applications` (apply, my, cancel, approver queue, approve / reject). Approved days get attendance flag **V** (spec 5.1 rule 3); approving recomputes past days. `GET /attendance/my/today` returns `visitApplication`. Migration `*_visit_applications`. See [section 18](#18-visit-applications). |
| 2026-11-26 | **Field visits:** `POST /visits/start`, `POST /visits/end`, `GET /visits/my`, `GET /visits` (see [section 17](#17-field-visits)). Checking out ends a visit still running. `/tracking/live` returns each employee's `visit` in progress; timeline stops carry the `visit` that happened there. Migration `*_field_visits`. `npm run setup:roottop` sets up the roottop company (admin, Head Office zone at Mohakhali DOHS, 9-6 policy with Friday off, leave types). |
| 2026-11-26 | **Office time zone:** `companies.timeZone` (default `Asia/Dhaka`) is the company default; `branches.timeZone` is now optional (null = follow the company) and is validated as an IANA name. Migration `*_office_time_zone` (existing `Asia/Dhaka` branches now follow the company). `GET /auth/me` returns `officeTimeZone`. Dashboard "today", default date ranges and the leave year use the company zone instead of a fixed one. |
| 2026-11-26 | **Timeline** (Google-Timeline style): `GET /tracking/timeline/:employeeId` and `GET /tracking/my/timeline` turn a day of points into stops and trips (walking / rickshaw-cycle / vehicle), name stops from office zones, check-in addresses or OpenStreetMap, and total distance and time per travel type. New table `place_cache` (migration `*_timeline_place_cache`). `npm run seed:demo-route` writes a demo day of points. |
| 2026-11-26 | **Employee tracking** (Reference/Tracking.docx): the app sends GPS points while the employee is checked in; admins and supervisors see the last location of everyone and one employee's route for a day; tracking can be turned off per employee. New table `location_pings`, new column `employees.isTrackingEnabled` (default on). Migration `*_employee_tracking`. CORS now also allows `http://localhost:8081` (Expo web). See [section 16](#16-employee-tracking). |
| 2026-11-24 | `GET /auth/me`: `employee._count.subordinates` (direct reports that aren't deleted). The app shows the supervisor approvals inbox when it is above 0. |
| 2026-11-24 | **Leave module:** leave types, per-year balances (entitlement, carry-forward, adjustment), apply with working-day count and preview, cancel, approval queue for HR and supervisors. Approved leave now sets the attendance flags `L` / `LFH` / `LSH`. Migration `20261124120000_leave_module`. `GET /attendance/my/today` now also returns `leave`. |
| 2026-11-24 | Created this guide, covering every feature built so far (listed below). |
| 2026-11-24 | **Attendance module:** policies + weekday rules + mappings, holidays, hotspots, mobile punch with geofence, out-of-zone approvals, daily attendance engine, manual entry/edit/delete, reconciliation requests, configuration, today/summary/missed dashboards. |
| 2026-11-24 | **Core HR:** login (cookies for web, headers for mobile), admin/HR-created accounts (no public sign-up), admin password reset, companies (multi-tenant), admins, branches, departments, designations, employees. |
| 2026-11-24 | **Removed:** Google login and all email sending (OTP, forgot password). |

> When something new is built, add a row at the top of this table and document its endpoints in a section below.

---

## Getting started

```bash
# 1. .env must have a working DATABASE_URL, for example:
#    DATABASE_URL="postgresql://postgres:<password>@localhost:5433/hr_management?schema=public"
# 2. create the tables
bunx prisma migrate dev
# 3. run the server (http://localhost:5000)
pnpm dev        # or: bun run dev
```

If `SUPER_ADMIN_EMAIL` and `SUPER_ADMIN_PASSWORD` are set in `.env`, the platform **SUPER_ADMIN** account is created on first start. Log in with that account to begin. Anyone can log in, but nobody can sign up: Super admins, Admins and HR create all other accounts.

---

## How the API works

### Roles

| Role | Who | Main powers |
|---|---|---|
| `SUPER_ADMIN` | Platform owner | Manages companies and company admins. Has **no company**, so passes `companyId` when acting inside one. |
| `ADMIN` | Company admin | Full control inside their own company. |
| `EMPLOYEE` | Staff (mobile app) | Punches in and out, views own attendance, requests reconciliation. |

**Supervisor** is not a role. An employee becomes a supervisor when other employees have `supervisorId` set to them. Supervisors (role `EMPLOYEE`) can see and approve attendance for their **direct subordinates only**.

### Multi-tenancy (`companyId`)

- Company-owned records are scoped to a tenant. Platform accounts such as `SUPER_ADMIN` can exist without a company.
- Company-wide operations for `ADMIN` and `EMPLOYEE` use their assigned company. Where an endpoint accepts `companyId` as a scope filter, their assigned company takes precedence.
- `SUPER_ADMIN` supplies `companyId` in the body when the endpoint needs a target company. Operations using an existing company, employee or record ID can derive the company from that record. Lists that support company filtering take `?companyId=`.
- In this guide, **managers** means `SUPER_ADMIN` and `ADMIN`, plus Employees holding the specified permission.

### Authentication

After login, every protected request needs **two tokens**:

| Client | How to send them |
|---|---|
| **Web** (browser) | Login sets cookies automatically: `accessToken`, `refreshToken`, `better-auth.session_token`. Send requests with `credentials: "include"`. |
| **Mobile** | Send headers: `Authorization: Bearer <accessToken>` and `x-session-token: <token>`. For `/auth/refresh-token`, send `{ "refreshToken": "..." }` in the body. |

When a session is close to expiring (less than 20% of its time left), responses include `X-Session-Refresh: true`, `X-Session-Expires-At` and `X-Time-Remaining`. Call `/auth/refresh-token` when you see them.

### Response format

Success:
```json
{
  "success": true,
  "message": "Branch created successfully",
  "meta": { "page": 1, "limit": 10, "total": 42, "totalPages": 5 },
  "data": { }
}
```
`meta` only appears on paginated lists.

Error (validation, auth, not found, duplicates, and so on):
```json
{
  "success": false,
  "message": "Branch name must be at least 2 characters",
  "errorSources": [{ "path": "name", "message": "Branch name must be at least 2 characters" }]
}
```

Common status codes: `400` bad input, `401` not logged in or session expired, `403` wrong role or wrong company, `404` not found, `409` duplicate or conflict.

### Formats

| Thing | Format | Example |
|---|---|---|
| Date | `YYYY-MM-DD` | `2026-11-24` |
| Time | `HH:mm` (24h) | `09:00`, `18:30` |
| Weekday | `0`–`6`, where `0` = Sunday | Friday = `5`, Saturday = `6` |
| IDs | UUID | `3f1c...` |
| Pagination | `?page=1&limit=10` (max 100) | |
| Time zone | IANA name. Employee operations use the branch zone, then the company zone, then `Asia/Dhaka`. | `Asia/Dhaka` |

---

## 1. Auth

Path: `/auth`

| Method | Path | Who | What it does |
|---|---|---|---|
| POST | `/auth/login` | Public | Log in with email and password |
| GET | `/auth/me` | Any logged-in user | Own profile (with employee/admin details) |
| POST | `/auth/refresh-token` | Has a refresh token | Get new tokens |
| POST | `/auth/change-password` | Any logged-in user | Change own password |
| POST | `/auth/logout` | Any logged-in user | End the session and clear cookies |

There is no public register route. The better-auth routes under `/api/auth/*` are blocked, except `get-session` and `sign-out`.

**Login**
```http
POST /api/v1/auth/login
Content-Type: application/json

{ "email": "superadmin@roottop.com", "password": "change-me-123" }
```
```json
{
  "success": true,
  "message": "User logged in successfully",
  "data": {
    "token": "<session token → x-session-token>",
    "accessToken": "<jwt → Authorization: Bearer>",
    "refreshToken": "<jwt>",
    "user": { "id": "...", "email": "superadmin@roottop.com", "role": "SUPER_ADMIN" }
  }
}
```

**Change password**
```json
POST /api/v1/auth/change-password
{ "currentPassword": "change-me-123", "newPassword": "NewPass#2026" }
```
Passwords must be 6–20 characters.

**Refresh (mobile)**
```json
POST /api/v1/auth/refresh-token
x-session-token: <token>

{ "refreshToken": "<refreshToken>" }
```

---

### User access management

The account roles are Super Admin, Admin and Employee. Company Admins manage Employee access in their company. Super Admin manages company Admins and can manage Employees across companies.

- `GET /users/access/catalog` returns permission keys and whether direct-report scope is supported.
- `GET /users/access?companyId=&search=&page=` returns accounts and pagination. Super Admin supplies a company ID.
- `GET /users/access/:id` returns the account, explicit grants and `accessVersion`.
- `PUT /users/access/:id/grants` replaces Employee grants with `{ version, grants }`. Each grant has a `permission` and a `scope` of `COMPANY` or `DIRECT_REPORTS`.
- `PATCH /users/access/:id/status` accepts `{ version, status }`. Use `BLOCKED` to suspend and revoke sessions, or `ACTIVE` to reactivate.
- `PATCH /users/access/:id` accepts `{ version, grants?, status? }` and saves both changes atomically.

A stale access version returns `409`. Access changes are audited. Supervisor assignment uses the Employee PATCH endpoint and requires an Admin. Supervisors gain direct-report visibility. Approvals require separate grants. `GET /auth/me` includes effective `permissions` and `isSupervisor`.

## 2. Users (create accounts)

Path: `/users`

| Method | Path | Who | What it does |
|---|---|---|---|
| POST | `/users/create-admin` | SUPER_ADMIN | Create a company `ADMIN` or another `SUPER_ADMIN` |
| POST | `/users/create-employee` | Super Admin, Admin or an Employee with permission | Create an Employee and an employee profile |
| PATCH | `/users/:userId/reset-password` | Super Admin, Admin or an Employee with permission | Set a user's password and log them out everywhere |

Accounts created this way are marked email-verified. No email is sent.

**Create a company admin**
```json
POST /api/v1/users/create-admin
{
  "password": "Admin#123",
  "role": "ADMIN",
  "companyId": "<companyId>",
  "admin": {
    "name": "Rahim Uddin",
    "email": "admin@roottop.com",
    "contactNumber": "01711000000"
  }
}
```
`companyId` is required when `role` is `ADMIN`.

**Create an employee**
```json
POST /api/v1/users/create-employee
{
  "password": "Emp#1234",
  "role": "EMPLOYEE",
  "employee": {
    "employeeCode": "RT-0001",
    "firstName": "Karim",
    "lastName": "Hossain",
    "email": "karim@roottop.com",
    "contactEmail": "karim.personal@example.com",
    "mobileNumber": "01811000000",
    "gender": "MALE",
    "bloodGroup": "O_POSITIVE",
    "dateOfBirth": "1990-05-12",
    "joinDate": "2026-01-01",
    "jobStatus": "ACTIVE",
    "branchId": "<branchId>",
    "departmentId": "<departmentId>",
    "designationId": "<designationId>",
    "supervisorId": "<employeeId of supervisor>"
  }
}
```
Creation requires `password`, `employeeCode`, `firstName`, `lastName`, `email` (sign-in), `gender`, `joinDate`, `dateOfBirth`, `bloodGroup` and `mobileNumber`. SUPER_ADMIN also supplies `companyId`. Contact email, profile photo and organization assignments are optional.

Allowed values: `gender` = `MALE | FEMALE | OTHER`. `jobStatus` = `ACTIVE | CONFIRMED | NON_CONFIRM | RELEASED | RETIREMENT | TERMINATION | DISMISSED | EXPIRED | NOT_IN_SERVICE`. `bloodGroup` = `A_POSITIVE … O_NEGATIVE`. `maritalStatus` = `SINGLE | MARRIED | DIVORCED | WIDOWED`.

**Reset a password**
```json
PATCH /api/v1/users/<userId>/reset-password
{ "newPassword": "Temp#5678" }
```

---

## 3. Companies

Path: `/companies`. Each company is one tenant.

| Method | Path | Who |
|---|---|---|
| POST | `/companies` | SUPER_ADMIN |
| GET | `/companies` | SUPER_ADMIN |
| GET | `/companies/:id` | Super Admin, Admin or an Employee with permission (own company only) |
| PATCH | `/companies/:id` | SUPER_ADMIN, ADMIN (own company only) |
| DELETE | `/companies/:id` | SUPER_ADMIN |
| GET | `/companies/:id/logo` | anyone in that company (SUPER_ADMIN: any) |

```json
POST /api/v1/companies
{
  "name": "RootTOP Ltd",
  "subDomain": "roottop",
  "address": "Dhaka, Bangladesh",
  "contactEmail": "info@roottop.com",
  "contactNumber": "01700000000",
  "dateFormat": "DD/MM/YYYY",
  "timeZone": "Asia/Dhaka",
  "employeeCodeAutoGenerate": false
}
```
`subDomain` may only contain lowercase letters, numbers and `-`. Other optional fields: `logoUrl`, `faviconUrl`, `footerContactInfo`, `serviceExpiryDate`, `paymentReminderStartDate`.

`PATCH` accepts `null` for `logoUrl`, `faviconUrl`, `address`, `contactEmail`, `contactNumber` and `footerContactInfo` to clear them.

**Logo for letterheads:** `GET /companies/:id/logo` returns the logo **image bytes** (not JSON). The server downloads `logoUrl` itself, asking for PNG/JPEG (so image CDNs such as Next.js `/_next/image` don't answer with WebP/AVIF), with a 5 s timeout and a 2 MB limit. `404` when there is no logo, `502` when it can't be downloaded or isn't PNG/JPEG. The web dashboard uses it for PDF letterheads (no CORS problems).

`timeZone` is the **default office time zone** (IANA name, default `Asia/Dhaka`). An unknown name is rejected with 400. A company ADMIN changes it with `PATCH /companies/:id { "timeZone": "Asia/Dhaka" }`.

---

## 4. Admins

Path: `/admins`. To create an admin, use `POST /users/create-admin`.

| Method | Path | Who |
|---|---|---|
| GET | `/admins` (`?companyId=` for SUPER_ADMIN) | ADMIN (own company), SUPER_ADMIN (all) |
| GET | `/admins/:id` | ADMIN, SUPER_ADMIN |
| PATCH | `/admins/:id` | SUPER_ADMIN |
| DELETE | `/admins/:id` | SUPER_ADMIN |

```json
PATCH /api/v1/admins/<id>
{ "admin": { "name": "Rahim U.", "contactNumber": "01711000001" } }
```

---

## 5. Branches

Path: `/branches`

| Method | Path | Who |
|---|---|---|
| POST | `/branches` | Super Admin, Admin or an Employee with permission |
| GET | `/branches` (`?companyId=`) | managers + EMPLOYEE |
| GET | `/branches/:id` | managers + EMPLOYEE |
| PATCH | `/branches/:id` | Super Admin, Admin or an Employee with permission |
| DELETE | `/branches/:id` | SUPER_ADMIN, ADMIN |

In this guide, **managers** means Super Admin, Admin and Employees holding the required permission.

```json
POST /api/v1/branches
{
  "name": "Head Office",
  "isHeadOffice": true,
  "allowRemoteAttendance": true,
  "requiredRemoteAttendanceApproval": true,
  "allowRadius": 100,
  "address": "Gulshan-1, Dhaka"
}
```
- `allowRemoteAttendance`: whether employees can punch from outside a hotspot.
- `requiredRemoteAttendanceApproval`: if true, those outside punches wait for approval.
- `timeZone` (optional): only for a branch in another time zone, e.g. `"Asia/Dubai"`. Leave it out or send `null` to follow the company time zone.

**Office time zone rule:** an employee's office clock is their branch's `timeZone`, else the company's, else `Asia/Dhaka`. It decides the attendance day, policy in/out times, late marks, "today", the leave year and the tracking timeline day. `GET /auth/me` returns it as `officeTimeZone`, and the app shows every time in it.

---

## 6. Departments

Path: `/departments`.

| Method | Path | Who |
|---|---|---|
| POST | `/departments` | managers |
| GET | `/departments` | managers + EMPLOYEE |
| GET | `/departments/:id` | managers + EMPLOYEE |
| PATCH | `/departments/:id` | managers |
| DELETE | `/departments/:id` | SUPER_ADMIN, ADMIN |

```json
POST /api/v1/departments
{ "code": "IT", "name": "Information Technology", "description": "Software & infra", "isActive": true }
```

---

## 7. Designations

Path: `/designations`.

| Method | Path | Who |
|---|---|---|
| POST | `/designations` | managers |
| GET | `/designations` | managers + EMPLOYEE |
| GET | `/designations/:id` | managers + EMPLOYEE |
| PATCH | `/designations/:id` | managers |
| DELETE | `/designations/:id` | SUPER_ADMIN, ADMIN |

```json
POST /api/v1/designations
{ "code": "SE", "name": "Software Engineer", "shortName": "SE", "position": 5, "isActive": true }
```
`position` sets the rank used for sorting.

---

## 8. Employees

Path: `/employees`. To create an employee, use `POST /users/create-employee`. For your own profile, use `GET /auth/me`.

| Method | Path | Who |
|---|---|---|
| GET | `/employees` | managers |
| GET | `/employees/:id` | managers |
| PATCH | `/employees/:id` | managers |
| DELETE | `/employees/:id` | SUPER_ADMIN, ADMIN |

**Search, filter and sort**
```http
GET /api/v1/employees?searchTerm=karim&departmentId=<id>&jobStatus=ACTIVE&page=1&limit=10&sortBy=joinDate&sortOrder=asc
```
- `searchTerm` matches `employeeCode`, `firstName`, `lastName`, `email` and `mobileNumber`.
- Filters: `companyId`, `branchId`, `departmentId`, `designationId`, `supervisorId`, `jobStatus`, `gender`.
- `sortBy`: `createdAt`, `joinDate`, `employeeCode` or `firstName`.

**Update**
```json
PATCH /api/v1/employees/<id>
{ "employee": { "designationId": "<id>", "supervisorId": null, "jobStatus": "CONFIRMED" } }
```

Send `null` to clear an optional profile field or remove an organization or supervisor assignment. Omit a field to keep its current value. Supervisor updates reject assignments that would create or join a reporting cycle.

---

### Optional employee records and employment changes

All routes below require Super Admin, Admin or the applicable employee read/write permission. The employee's company scopes reads and writes. `GET /employees/:id` includes `familyMembers`, `educationRecords` and `employmentChanges`. Existing employees start with empty lists. Onboarding does not require any of these records.

| Method | Path | Body or result |
| --- | --- | --- |
| GET, POST | `/employees/:id/family` | List or add. Required strings `name`, `relationship`. Optional `phone`, `occupation`, `birthDate` (YYYY-MM-DD), `nomineePercent` (0–100). |
| PATCH, DELETE | `/employees/:id/family/:recordId` | Edit individual fields or remove a single record. |
| GET, POST | `/employees/:id/education` | List or add. Required strings `qualification`, `institution`. Optional `studyGroup`, `result`, numeric `graduationYear`. |
| PATCH, DELETE | `/employees/:id/education/:recordId` | Edit individual fields or remove a single record. |
| POST | `/employees/:id/changes` | `{ effectiveDate, changes, reason? }`. Supply one or more of `jobStatus`, `branchId`, `departmentId`, `designationId` in `changes`. A null organization ID clears that assignment. |
| DELETE | `/employees/:id/changes/:recordId` | Cancel a pending change and retain the history row. |

Choose today or a future date in the company's time zone. Today's change is applied in the request. The backend checks for due changes at startup and every minute. History records the old and new labels, effective date, actor, and application outcome. An unavailable transfer destination marks the change failed. Immediate placement and job-status edits through the existing profile PATCH are recorded too.

`GET /employees?view=lookup&page=2&limit=100` returns paginated identity fields for pickers. The mobile directory uses server-side search and department filters. The dashboard CSV import uses the standard employee creation API per row and reports duplicates and validation errors by CSV record number.

## 9. Attendance policies & mappings

A **policy** sets the office hours: when work starts, how many hours the day is, how much lateness is allowed, and which days are weekends.
A **mapping** says who a policy applies to, starting on which date.

### Policies — `/attendance-policies`

| Method | Path | Who |
|---|---|---|
| POST | `/attendance-policies` | managers |
| GET | `/attendance-policies` (`?companyId=`) | managers |
| GET | `/attendance-policies/:id` | managers |
| PATCH | `/attendance-policies/:id` | managers |
| DELETE | `/attendance-policies/:id` | SUPER_ADMIN, ADMIN |

```json
POST /api/v1/attendance-policies
{
  "name": "General Office 9-6",
  "effectiveFrom": "2026-01-01",
  "hasDifferentInTimes": false,
  "discardWeekendAttendance": false,
  "schedule": {
    "inTime": "09:00",
    "workingHours": 9,
    "delayBufferMinutes": 15,
    "extremeDelayBufferMinutes": 60,
    "earlyOutTime": "17:30",
    "breakTimeMinutes": 60,
    "weekendDays": [5, 6],
    "days": [
      { "weekday": 4, "inTime": "09:00", "workingHours": 7 }
    ]
  }
}
```
- `schedule` is applied to all 7 weekdays. `weekendDays` (here Friday and Saturday) become `WEEKEND`.
- `days` overrides specific weekdays. In this example, Thursday is a 7-hour day.
- `extremeDelayBufferMinutes` must be greater than or equal to `delayBufferMinutes`.
- Night shifts work. For example, `inTime: "22:00"` with `workingHours: 8` ends at 06:00 the next day.

### Mappings — `/attendance-policy-mappings`

| Method | Path | Who |
|---|---|---|
| POST | `/attendance-policy-mappings` | managers |
| GET | `/attendance-policy-mappings` (`?policyId=&employeeId=&companyId=`) | managers |
| DELETE | `/attendance-policy-mappings/:id` | managers |

```json
POST /api/v1/attendance-policy-mappings
{ "policyId": "<policyId>", "effectiveDate": "2026-01-01" }
```
- With no `branchId`, `departmentId` or `employeeId`, the policy applies to the **whole company**.
- Add `branchId`, `departmentId` and/or `employeeId` to narrow it down.
- When several mappings match, the most specific one wins: employee, then department, then branch, then company. If they are equally specific, the one with the latest `effectiveDate` wins.

---

## 10. Holidays

Path: `/holidays`

| Method | Path | Who |
|---|---|---|
| POST | `/holidays` | managers |
| GET | `/holidays?year=2026` or `?fromDate=&toDate=` | managers + EMPLOYEE |
| GET | `/holidays/:id` | managers + EMPLOYEE |
| PATCH | `/holidays/:id` | managers |
| DELETE | `/holidays/:id` | managers |

```json
POST /api/v1/holidays
{ "description": "Victory Day", "fromDate": "2026-12-16", "toDate": "2026-12-16" }
```
A holiday with no `scopes` applies to everyone. To limit it, add scopes:
```json
{
  "description": "Branch annual day",
  "fromDate": "2026-12-20",
  "toDate": "2026-12-21",
  "scopes": [{ "branchId": "<branchId>" }, { "departmentId": "<departmentId>" }]
}
```

---

## 11. Hotspots (geofence)

A hotspot is a GPS point with a radius. A mobile punch made inside the radius is approved automatically.

Path: `/hotspots`

| Method | Path | Who |
|---|---|---|
| POST | `/hotspots` | managers |
| GET | `/hotspots` (`?branchId=&companyId=`) | managers + EMPLOYEE (so the app can show inside/outside) |
| GET | `/hotspots/:id` | managers + EMPLOYEE |
| PATCH | `/hotspots/:id` | managers |
| DELETE | `/hotspots/:id` | managers |

```json
POST /api/v1/hotspots
{
  "branchId": "<branchId>",
  "name": "Gulshan Office Gate",
  "latitude": 23.7808,
  "longitude": 90.4152,
  "approvalRadius": 100,
  "remoteAttendanceAllowed": true,
  "approvalRequiredForOtherBranchEmployees": true,
  "address": "Gulshan-1, Dhaka"
}
```
`approvalRadius` is in metres. It must be between 1 and 50,000, so a radius of `0` is rejected.

---

## 12. Attendance

Path: `/attendance`

### How a punch is judged

When an employee punches, the app sends their GPS location. The server finds the **nearest** active hotspot in the company:

| Situation | Result |
|---|---|
| Inside the radius of a hotspot in their own branch | `APPROVED` |
| Inside the radius of another branch's hotspot that has `approvalRequiredForOtherBranchEmployees` | `PENDING` (waits for approval) |
| Outside every radius, or no hotspot set up | `PENDING`: never refused; a supervisor / HR approves it in Remote Att. Approval (`/attendance/approvals`) |

Other rules:
- Only employees with job status `ACTIVE`, `CONFIRMED` or `NON_CONFIRM` can punch.
- Punching the same type twice within one minute returns `409`.
- If the configuration has `isPhotoMandatory`, `photoUrl` is required.

### How the day's flag is decided

The engine turns **approved** punches into one row per employee per day, called daily attendance. It checks these rules in order and uses the first that matches:

| Flag | Meaning | Rule |
|---|---|---|
| `H` | Holiday | A holiday applies to the employee's branch or department |
| `W` | Weekend | The policy day is a weekend |
| `L / LFH / LSH` | Leave | An approved leave covers the date: full day `L`, first half `LFH`, second half `LSH` |
| `HL / V` | Hourly leave / visit | *Not built yet* |
| `A` | Absent | No IN punch |
| `P` | Present | IN at or before policy in-time + delay buffer |
| `D` | Delay | IN at or before policy in-time + extreme delay buffer |
| `E` | Extreme delay | IN later than that |

The row also records `isEarlyOut` (left before the early-out time) and `isMissedOut` (no OUT punch on a past day), plus `lateMinutes`, `earlyOutMinutes` and `workingMinutes`.

The day is recalculated after every approved punch, approval decision, manual edit or approved reconciliation. Manual edits never overwrite punches in place: they add `MANUAL` punches and mark the old ones `DISCARDED`.

### Endpoints

| Method | Path | Who | What it does |
|---|---|---|---|
| POST | `/attendance/punch` | ADMIN and EMPLOYEE (anyone with an employee profile) | Mobile punch IN or OUT |
| GET | `/attendance/my/today` | same | App home card: `nextPunchType` (IN/OUT), today's policy, holiday, leave, punches so far |
| GET | `/attendance/my?month=YYYY-MM` or `?fromDate=&toDate=` | same | Own daily attendance, one entry per day up to today |
| GET | `/attendance/my/:date` | same | One day: record, every punch, reconciliation requests |
| GET | `/attendance/today` (`?branchId=&departmentId=`) | managers + supervisors | Today's live board |
| GET | `/attendance/summary?fromDate=&toDate=` | managers + supervisors | Counts per flag |
| GET | `/attendance/missed?fromDate=&toDate=` | managers + supervisors | Absent and missed-out list |
| GET | `/attendance/approvals?status=PENDING` | managers + supervisors | Out-of-zone punches waiting for a decision |
| PATCH | `/attendance/approvals/:id` | managers + supervisors | Approve or reject a punch |
| POST | `/attendance/process` | managers | Recalculate a date range (at most 31 days) |
| GET | `/attendance/configuration` | managers | Company attendance settings |
| PATCH | `/attendance/configuration` | SUPER_ADMIN, ADMIN | Change settings |
| GET | `/attendance/deletions` | managers | Log of deleted daily records |
| GET | `/attendance/daily` | managers + supervisors | List daily records |
| POST | `/attendance/daily` | managers | Manual entry for an employee and date |
| GET | `/attendance/daily/:id` | managers + supervisors | One record with its punches |
| PATCH | `/attendance/daily/:id` | managers | Edit in/out time |
| DELETE | `/attendance/daily/:id` | managers | Delete a record (reason required, logged) |

Supervisors (role `EMPLOYEE`) only see their direct subordinates. Report date ranges can be at most 92 days.

**Punch (mobile)**
```json
POST /api/v1/attendance/punch
Authorization: Bearer <accessToken>
x-session-token: <token>

{
  "punchType": "IN",
  "latitude": 23.7809,
  "longitude": 90.4151,
  "address": "Gulshan-1, Dhaka",
  "deviceId": "android-a1b2c3",
  "photoUrl": "https://res.cloudinary.com/.../selfie.jpg"
}
```
```json
{
  "success": true,
  "data": {
    "punch": { "id": "...", "punchType": "IN", "status": "APPROVED", "distanceMeters": 12, "hotspot": { "name": "Gulshan Office Gate" } },
    "needsApproval": false,
    "dailyAttendance": { "flag": "P", "inTime": "2026-11-24T03:05:00.000Z", "lateMinutes": 5 }
  }
}
```
If the punch is `PENDING`, `needsApproval` is `true` and `dailyAttendance` is `null` until someone approves it.

**Approve an out-of-zone punch**
```json
PATCH /api/v1/attendance/approvals/<punchId>
{ "status": "APPROVED", "remarks": "Client visit at Banani" }
```

**List daily records**
```http
GET /api/v1/attendance/daily?fromDate=2026-11-01&toDate=2026-11-30&departmentId=<id>&flag=D&page=1&limit=20
```

**Manual entry** (for example, a forgotten punch)
```json
POST /api/v1/attendance/daily
{ "employeeId": "<employeeId>", "attendanceDate": "2026-11-23", "inTime": "09:10", "outTime": "18:05", "remarks": "Forgot to punch" }
```
The date can't be in the future, before the employee's join date or after their separation date.

**Edit or delete**
```json
PATCH  /api/v1/attendance/daily/<id>   { "outTime": "18:30" }
DELETE /api/v1/attendance/daily/<id>   { "reason": "Duplicate record" }
```

**Recalculate a month** (for example, after changing a policy or holiday)
```json
POST /api/v1/attendance/process
{ "fromDate": "2026-11-01", "toDate": "2026-11-30", "departmentId": "<optional>" }
```

**Configuration**
```json
PATCH /api/v1/attendance/configuration
{
  "reconciliationDaysBack": 7,
  "reconciliationMaxPerMonth": 3,
  "maxHoursCheckInToOut": 16,
  "isPhotoMandatory": true
}
```

---

## 13. Attendance reconciliation

Employees use this to ask for a correction to their in/out time, for example "I forgot to punch out at 18:00".

Path: `/attendance-reconciliations`

| Method | Path | Who | What it does |
|---|---|---|---|
| POST | `/attendance-reconciliations` | ADMIN and EMPLOYEE with an employee profile | Submit a request |
| GET | `/attendance-reconciliations/my/eligibility?date=YYYY-MM-DD` | same | Allowed date range, monthly usage and pending dates |
| GET | `/attendance-reconciliations/my` | same | Own requests |
| PATCH | `/attendance-reconciliations/:id/cancel` | same | Cancel own pending request |
| GET | `/attendance-reconciliations?status=PENDING` | managers + supervisor | Approval queue (shows `PENDING` by default) |
| GET | `/attendance-reconciliations/:id` | managers + supervisor | One request |
| PATCH | `/attendance-reconciliations/:id` | managers + supervisor | Approve or reject |

```json
POST /api/v1/attendance-reconciliations
{ "attendanceDate": "2026-11-23", "requestedOutTime": "18:00", "reason": "Forgot to punch out" }
```
```json
PATCH /api/v1/attendance-reconciliations/<id>
{ "status": "APPROVED", "remarks": "Verified with team lead" }
```

Rules:
- The date can't be in the future, and must be within `reconciliationDaysBack` days.
- An employee can submit at most `reconciliationMaxPerMonth` requests per month.
- Only one pending request is allowed per date.

Eligibility defaults to the employee's local date. The date sets the month used to calculate the quota. The response data contains `earliestDate`, `latestDate`, `reconciliationDaysBack`, `month`, `maxPerMonth`, `usedThisMonth`, `remainingThisMonth` and `pendingDates`.

When a request is approved, MANUAL punches are created and the day is recalculated.

Status values: `PENDING | APPROVED | REJECTED | CANCELLED`.

---

## 14. Leave types

Path: `/leave-types`

| Method | Path | Who |
|---|---|---|
| POST | `/leave-types` | managers |
| GET | `/leave-types` (`?includeInactive=true` for managers, `?companyId=`) | managers + EMPLOYEE (active types only) |
| GET | `/leave-types/:id` | managers + EMPLOYEE |
| PATCH | `/leave-types/:id` | managers |
| DELETE | `/leave-types/:id` | SUPER_ADMIN, ADMIN (blocked while applications are pending) |

```json
POST /api/v1/leave-types
{ "name": "Casual leave", "code": "CL", "yearlyDays": 10, "isUnpaid": false, "isHalfDayAllowed": true }
```
- `code` is upper-cased and must be unique in the company (letters, numbers, `_`, max 10).
- `yearlyDays` is the default entitlement per calendar year. Override it per employee with a balance (below).
- `isUnpaid: true` means no balance limit.

---

## 15. Leave applications & balances

Path: `/leaves`

### Rules

- **Day count** skips holidays and policy weekends. A half day counts 0.5. If every day in the range is a weekend or holiday, the request is rejected.
- **Half day** (`dayType: FIRST_HALF | SECOND_HALF`) only for a single day, and only if the process policy allows half days **and** the type has `isHalfDayAllowed`. Two different halves of the same day can both be taken.
- One application covers at most `maxDaysPerApplication` calendar days (process policy, default 90) and must stay inside one **leave year**. The employee's leave group may cap a type further (`maxDaysPerApplication`, working days).
- No overlap with another pending or approved application (`409`), unless the process policy has `allowMultipleApplications`.
- **Balance** (per leave year of `fromDate`): `remaining = (entitled ?? leave-group days ?? yearlyDays) + carried + adjusted - taken - pending - encashed`. Asking for more than `remaining` returns `400`, unless the policy has `allowNegativeBalance`. Unpaid types return `remaining: null`.
- Only in-service employees can apply. Back-dating is limited by `maxBackdatedDays` (default: no limit) and employees need `minNoticeDays` notice (default 0; HR entries are exempt). These two are checked when applying / editing, not again on approval.
- A **closed** leave year accepts no new applications, approvals, balance changes or encashments.
- With `autoApproveAdminApplications`, an application HR / admin enters for someone else is approved immediately.
- `year` in `/leaves/my`, `/leaves/my/balances` and `/leaves/balances` is the [leave-year key](#20-leave-policies). Omitting it returns applications from all years on `/leaves/my` and selects the running leave year on both balance endpoints.
- **Approval:** managers, or the employee's direct supervisor. Nobody approves their own leave. Balance and overlap are checked again on approval.
- **On approval** the past and current days of the leave are recalculated, so their flags become `L` / `LFH` / `LSH`. Future days get the flag when they are processed, and the app already shows them as leave.
- The requester can cancel only while the application is `PENDING`.

### Endpoints

| Method | Path | Who | What it does |
|---|---|---|---|
| GET | `/leaves/my/preview?leaveTypeId=&fromDate=&toDate=&dayType=&excludeId=&employeeId=` | managers + EMPLOYEE | Day count, per-day breakdown and balance. Use `excludeId` for the pending application being edited so its days are credited back and it cannot overlap with itself. |
| POST | `/leaves` | managers + EMPLOYEE | Apply. Managers may specify `employeeId` to apply on someone else's behalf. |
| GET | `/leaves/my` (`?status=&year=`) | ADMIN and EMPLOYEE with an employee profile | Own applications, newest first |
| GET | `/leaves/my/balances` (`?year=`) | same | Own balance per leave type |
| PATCH | `/leaves/:id/cancel` | same | Cancel own pending application |
| PATCH | `/leaves/my/:id` | same | Edit own **pending** application: `{ leaveTypeId, fromDate, toDate, dayType?, reason }`, same checks as applying. Approved / rejected / cancelled → 400 |
| GET | `/leaves` (`?status=PENDING&employeeId=&leaveTypeId=&fromDate=&toDate=&page=&limit=`) | managers + supervisor | Approval queue (`PENDING` by default), paginated |
| GET | `/leaves/:id` | managers + supervisor, or the requester | One application |
| PATCH | `/leaves/:id` | managers + supervisor | Approve or reject |
| GET | `/leaves/balances?employeeId=&year=` | managers | An employee's balances |
| PUT | `/leaves/balances` | managers | Set entitlement override, carry-forward, adjustment |

For preview and apply, omitting `employeeId` uses the caller's linked employee profile. Company Admins and Employees with `leave.applyFor` may specify an employee in their own company, and `SUPER_ADMIN` may specify an employee in any company.

**Preview / apply**
```json
POST /api/v1/leaves
{ "leaveTypeId": "<id>", "fromDate": "2026-11-19", "toDate": "2026-11-22", "reason": "Family event" }
```
```json
{
  "success": true,
  "data": { "id": "...", "status": "PENDING", "dayCount": 2, "dayType": "FULL", "leaveType": { "name": "Casual leave", "code": "CL" } }
}
```
Here Friday and Saturday are weekends, so Thursday to Sunday is 2 days. Half day:
```json
{ "leaveTypeId": "<id>", "fromDate": "2026-11-23", "toDate": "2026-11-23", "dayType": "FIRST_HALF", "reason": "Doctor visit" }
```

**Balance row** (from `/leaves/my/balances`)
```json
{ "leaveType": { "name": "Casual leave", "code": "CL", "isUnpaid": false }, "year": 2026,
  "entitled": 10, "carried": 2, "adjusted": -1, "total": 11, "taken": 3, "pending": 1, "encashed": 0, "remaining": 7 }
```

**Approve / reject**
```json
PATCH /api/v1/leaves/<id>
{ "status": "APPROVED", "remarks": "Enjoy" }
```
The response has `leave` and `recomputedDays` (how many daily attendance rows were recalculated).

**Adjust a balance** (`entitled: null` restores the leave-group entitlement or, when the group has no entry for that type, the type's `yearlyDays`)
```json
PUT /api/v1/leaves/balances
{ "employeeId": "<id>", "leaveTypeId": "<id>", "year": 2026, "carried": 2, "adjusted": -1, "remarks": "Carry forward from 2025" }
```

Status values: `PENDING | APPROVED | REJECTED | CANCELLED`.

---

## 16. Employee tracking

Follows `Reference/Tracking.docx` (Last Location, Tracking History, Tracking Enabled Employee).

**Privacy rule:** the server stores a point only while the employee is on duty, meaning their latest approved or pending punch in the last 20 hours is an `IN`. It also requires `isTrackingEnabled` to be true for that employee. Points sent before check-in or after check-out are dropped (`accepted: 0`).

Path: `/tracking`

| Method | Path | Who | What |
|---|---|---|---|
| GET | `/tracking/my` | ADMIN and EMPLOYEE (with an employee profile) | `{ isTrackingEnabled, active, intervalSeconds }`: whether the app should send points now |
| POST | `/tracking/ping` | same | store 1–100 points (the app batches points it couldn't send while offline) |
| GET | `/tracking/live` (`?branchId=&departmentId=&companyId=`) | managers + EMPLOYEE (supervisor: direct reports only) | last position of every in-service employee, office zones, counts |
| GET | `/tracking/history/:employeeId` (`?date=YYYY-MM-DD` or `?from=&to=` ISO, max 7 days) | managers + supervisor | route points, punches, zones, distance |
| PATCH | `/tracking/employees/:employeeId` | managers | `{ "isTrackingEnabled": false }` |

```json
POST /api/v1/tracking/ping
{ "points": [ { "latitude": 23.7808, "longitude": 90.4152, "accuracy": 12, "recordedAt": "2026-11-26T04:05:00Z" } ] }
→ { "accepted": 1, "isTrackingEnabled": true, "active": true, "intervalSeconds": 30 }
```

- Points with `accuracy` over 1000 m, older than 20 h, or more than 2 min in the future are dropped.
- `/tracking/live`: `position` is the newer of the last ping and the last punch location (`source: PING | CHECK_IN | CHECK_OUT`). `isLive` means on duty with a position less than 10 minutes old. `zone` is the nearest active hotspot, with `inside` true when within its radius.
- `/tracking/history`: `date` is the employee's local day (branch time zone, default today). `summary.distanceMeters` sums the steps between points and ignores steps smaller than the fixes' accuracy (GPS jitter).

### Timeline (Google-Timeline style)

| Method | Path | Who |
|---|---|---|
| GET | `/tracking/timeline/:employeeId?date=YYYY-MM-DD` | managers + supervisor (direct reports) |
| GET | `/tracking/my/timeline?date=YYYY-MM-DD` | the employee themself |

Returns `{ employee, date, timeZone, summary, segments[], hotspots }`. `segments` is in time order:

- `STOP`: `{ latitude, longitude, arrivedAt, leftAt, durationMinutes, place: { name, address, source, hotspotId }, punches[] }`. `source` is `ZONE` (inside an office zone), `PUNCH` (a check-in address within 150 m), `MAP` (OpenStreetMap) or `NONE`.
- `TRIP`: `{ mode, startAt, endAt, durationMinutes, distanceMeters, avgSpeedKmh, path: [[lat, lng], ...], punches[] }`. `mode` is `WALKING`, `SLOW_VEHICLE` (rickshaw / cycle) or `VEHICLE`.
- `summary.byMode`: distance, minutes and trips per mode. `summary.zoneMinutes`: time spent at office zones.

How it is built (`tracking.timeline.ts`):
1. Points with accuracy over 150 m and jumps faster than 180 km/h are dropped. Check-in and check-out locations count as points.
2. **Stop:** points staying within 100 m for at least 5 minutes.
3. **Trip:** the points between two stops, split where the speed band changes (smoothed over 5 steps). The bands are under 7.2 km/h walking, under 21.6 km/h rickshaw / cycle, and anything faster vehicle. Legs under 2 minutes join a neighbour.
4. Trips under 150 m or 2 minutes are noise: the stops on both sides merge.

Place names come from OpenStreetMap Nominatim (1 request per second, at most 8 new lookups per request). They are cached in `place_cache` by ~11 m cell, so a first load can be slow and later loads are fast. Set `GEOCODER_USER_AGENT` in `.env` to identify your deployment to OpenStreetMap.

## 17. Field visits

The employee checks in at the office first. When they go out to a client or site, they **start a visit** there and **end it** when they leave. The app records GPS both times.

| Method | Path | Who | Body / query |
|---|---|---|---|
| POST | `/visits/start` | ADMIN and EMPLOYEE (with an employee profile) | `{ clientName, purpose?, latitude, longitude, address? }` |
| POST | `/visits/end` | same | `{ notes?, latitude, longitude, address? }` |
| GET | `/visits/my` | same | `?date=YYYY-MM-DD` (default today) → `{ date, ongoing, visits[] }` |
| GET | `/visits` | managers + supervisor (direct reports) | `?date=&employeeId=` → `{ date, counts, visits[] }` with `employee` |

Rules:
- Starting needs the employee to be checked in (400 otherwise), and only one visit can be open at a time (409).
- `startDistanceMeters` is the distance from the nearest office zone when the visit started.
- `POST /attendance/punch` with `OUT` ends a visit still open at the check-out time and place (`endedByCheckout: true`).
- `visitDate` is the office-time-zone date the visit started.

## 18. Visit applications

Whole days away at a client or site, applied for in advance and approved like leave. Approved days count as **V** instead of Absent. For a few hours at a client during a normal work day, use [field visits](#17-field-visits) instead.

| Method | Path | Who | Body / query |
|---|---|---|---|
| POST | `/visit-applications` | managers + EMPLOYEE | `{ fromDate, toDate, clientName, purpose, employeeId? }`. Managers can specify an employee using the same scope as for leave applications. |
| GET | `/visit-applications/my` | ADMIN and EMPLOYEE with an employee profile | `?status=&year=`, where `year` filters the start date by calendar year |
| PATCH | `/visit-applications/:id/cancel` | same | pending only |
| GET | `/visit-applications` | managers + supervisor (direct reports) | `?status=PENDING` (default) `&employeeId=` (paginated) |
| PATCH | `/visit-applications/:id` | managers + supervisor | `{ status: "APPROVED" | "REJECTED", remarks? }` |

Rules:
- The process policy sets the maximum calendar days per application through `maxVisitDays` (default 31).
- `dayCount` counts working days only: weekends and holidays are skipped, and a range with none is refused.
- An overlap with pending or approved leave returns `409`. Pending or approved visits also block overlapping visits unless `allowMultipleVisitsSameDate` is enabled.
- Visits are submitted as pending, including entries made by managers. The leave-year close preview counts pending visits alongside pending leave. Visit submission and approval do not check the leave year's closed status.
- `serialNo` is numbered per company and shown as VA-0001.
- Nobody can decide their own application.
- Approval re-checks the dates, then recomputes past and current days, which become `V`. The flag order follows spec 5.1: holiday, weekend, leave, **visit**, then absent or punch flags.

---

## 19. Reports

Path: `/reports`. Read-only and **not paginated**: each returns the whole result for a bounded range so the client can pivot, total and export it. Scope works like the list endpoints: managers see their company (super admin: all, or `?companyId=`), supervisors (role `EMPLOYEE`) see their direct reports. Every endpoint takes `branchId`, `departmentId` and `employeeId` filters.

| Method | Path | Who | Query | Returns |
|---|---|---|---|---|
| GET | `/reports/attendance/daily` | managers + supervisors | `fromDate, toDate` (≤ 92 days), `flag` | `{ fromDate, toDate, data }`: daily records with `employee`, `attendancePolicy` and `overtimeMinutes` |
| GET | `/reports/attendance/summary` | managers + supervisors | `fromDate, toDate` (≤ 92 days) | per employee: `flagCounts`, `presentDays`, `lateDays`, `leaveDays`, `lateMinutes`, `earlyOutDays`, `missedOutDays`, `workingMinutes`, `overtimeMinutes`, `attendancePercent`, `avgInTime`, … |
| GET | `/reports/attendance/punches` | managers + supervisors | `fromDate, toDate` (≤ 31 days) | every punch (any status / source) with `employee`, `hotspot` |
| GET | `/reports/attendance/policy-assignment` | managers | `date` (default today) | each in-service employee with the policy that applies that day (resolved like the engine) |
| GET | `/reports/leave/balances` | managers + supervisors | `year` | every employee with a balance row per leave type (same formula as `/leaves/balances`) |
| GET | `/reports/leave/applications` | managers + supervisors | `fromDate, toDate` (≤ 366 days, overlap), `status`, `leaveTypeId`, `decidedOnly=true` | applications with `employee`, `leaveType`, `actionByName` |
| GET | `/reports/leave/visits` | managers + supervisors | `fromDate, toDate` (≤ 366 days, overlap), `status` | visit applications with `employee`, `actionByName` |
| GET | `/reports/leave/adjustments` | managers | `year` | stored balance overrides (entitled / carried / adjusted / remarks) |

- Date ranges are inclusive. The end date defaults to today in the scoped company's time zone. The start date defaults to 30 days before the end date.
- Reports return their result object inside the standard response's `data` field. For example, daily rows are at `data.data`, with `data.fromDate` and `data.toDate`.
- Daily and summary reports omit days whose assigned policy has `excludeFromAttendanceReport` enabled.
- `overtimeMinutes` is an estimate for `P`, `D` and `E` records with a scheduled start and end. It is the positive difference between worked minutes and scheduled minutes. On `W` and `H` records, all worked minutes count.
- `attendancePercent` uses the stored daily records. The numerator counts `P`, `D`, `E` and `V`. The denominator subtracts one day for each `W`, `H`, `L` or `HL` record and half a day for each `LFH` or `LSH` record. The result is rounded to one decimal place and is `null` when there are no expected days.
- Leave balances default to the running leave year per company. Leave adjustments default to the current calendar year. Pass the leave-year key to the adjustments report when those years differ.
- For leave applications, omit `decidedOnly` to use `status`. Any nonempty `decidedOnly` value, including `false`, currently selects approved and rejected applications and overrides `status`.

---

## 20. Leave policies

Company-wide leave settings (spec LV-4 – LV-7). The API uses company defaults until a custom policy is saved. For `SUPER_ADMIN`, pass `companyId` in the body when creating a leave year or group or saving either policy. Pass `?companyId=` when reading either policy.

### Leave years — `/leave-years`

| Method | Path | Who |
|---|---|---|
| GET | `/leave-years` | managers → `{ current, data[] }`. `current` describes the running year and is `null` for an unfiltered platform-wide request. A calendar-year fallback has `id: null`. |
| POST | `/leave-years` | managers — `{ name, startDate, endDate }` |
| PATCH | `/leave-years/:id` | managers (not when closed) |
| DELETE | `/leave-years/:id` | SUPER_ADMIN, ADMIN (not when closed) |
| GET | `/leave-years/:id/close-preview` | SUPER_ADMIN, ADMIN → pending leave / visit counts, next leave year |
| POST | `/leave-years/:id/close` | SUPER_ADMIN, ADMIN |

- Leave years can't overlap; each is keyed by the **year it ends in** (`key`; Jul 2026 – Jun 2027 → 2027), and only one may end in a given year. Balances (`LeaveBalance.year`), encashments and the `year` query parameters use this key.
- A date no leave year covers uses its **calendar year** (cut short where a configured year begins). If that calendar year's key is already used by a configured year, the request is rejected: add a leave year for it.
- **Close:** refused while any leave or visit application in the year is pending. Unused paid leave is carried into the next leave year (created automatically with the same length when missing) up to the employee's leave-group `maxCarryForward` per type (no group → nothing carried), written as `carried` on the next year's balance. Then the year is locked. Returns `{ leaveYear, nextLeaveYear, carriedBalances, carriedDays }`. Can't be undone.

### Leave groups — `/leave-groups`

| Method | Path | Who |
|---|---|---|
| GET / POST | `/leave-groups` | managers |
| PATCH | `/leave-groups/:id` | managers (`types` replaces the whole list) |
| DELETE | `/leave-groups/:id` | SUPER_ADMIN, ADMIN (members fall back to type defaults) |
| GET | `/leave-groups/members?leaveGroupId=&branchId=&departmentId=` | managers (`leaveGroupId=none` = employees without a group) |
| PUT | `/leave-groups/assign` | managers — `{ leaveGroupId \| null, employeeIds[] }` |

```json
POST /api/v1/leave-groups
{ "name": "Permanent", "types": [ { "leaveTypeId": "<CL>", "days": 14, "maxCarryForward": 5, "maxDaysPerApplication": 3 } ] }
```
A member's entitlement for a type = the group's `days` (an individual `entitled` override on the balance still wins). Types not in the group use the type's `yearlyDays`.

### Process policy — `/leave-process-policy`

`GET` (managers), `PUT` (SUPER_ADMIN, ADMIN) with every field:

| Field | Default | Meaning |
|---|---|---|
| `allowHalfDay` | true | half days allowed at all (AND-ed with the type flag) |
| `allowMultipleApplications` | false | overlapping leave applications accepted |
| `allowNegativeBalance` | false | applying beyond the remaining balance |
| `maxDaysPerApplication` | 90 | calendar days per application |
| `maxBackdatedDays` | null | how far in the past leave may start (null = no limit) |
| `minNoticeDays` | 0 | days of notice for employees (HR entries exempt) |
| `autoApproveAdminApplications` | false | HR / admin entries for others are approved at once |
| `allowMultipleVisitsSameDate` | false | overlapping visit applications accepted |
| `maxVisitDays` | 31 | calendar days per visit application |

### Encashment policy — `/leave-encashment-policy`

`GET` (managers), `PUT` (SUPER_ADMIN, ADMIN): `{ isEnabled, leaveTypeIds[], basis: FIXED | GROSS | BASIC, fixedAmountPerDay, perDayDivisor, maxDaysPerYear, minBalanceToKeep }`. Only paid types can be eligible. `fixedAmountPerDay` is required for an enabled FIXED policy.

### Encashments — `/leave-encashments`

| Method | Path | Who |
|---|---|---|
| GET | `/leave-encashments?year=&employeeId=&companyId=` | managers. Omitting `year` lists all years. |
| GET | `/leave-encashments/encashable?employeeId=&year=` | managers → `{ policy, leaveYear, types[] }`, with `leaveType`, `remaining`, `encashed` and `encashable` per type |
| POST | `/leave-encashments` | managers — `{ employeeId, leaveTypeId, days, year?, salaryMonth?, remarks? }` |
| DELETE | `/leave-encashments/:id` | SUPER_ADMIN, ADMIN (only while the leave year is open) |

Preview and create default to the employee's running leave year. For each eligible type, `encashable` is the remaining balance above `minBalanceToKeep`, capped by the unused part of `maxDaysPerYear` when set, floored at zero and rounded down to a half-day step. Encashed days are subtracted from that leave year's balance. For FIXED, `amount` is days × `fixedAmountPerDay`, rounded to two decimal places. For GROSS or BASIC, it stays `null`.

---

## Demo: full walkthrough

This sets up a company from nothing and runs one attendance day. Run the steps in order and copy each returned `id` into the next step.

| # | Who logs in | Request | Body (short) |
|---|---|---|---|
| 1 | — | `POST /auth/login` | `{ email: superadmin@roottop.com, password }` |
| 2 | SUPER_ADMIN | `POST /companies` | `{ name: "RootTOP Ltd", subDomain: "roottop" }` → **companyId** |
| 3 | SUPER_ADMIN | `POST /users/create-admin` | `{ role: "ADMIN", companyId, password, admin: { name, email } }` |
| 4 | — | `POST /auth/login` | as the new ADMIN |
| 5 | ADMIN | `POST /branches` | `{ name: "Head Office", allowRemoteAttendance: true, requiredRemoteAttendanceApproval: true }` → **branchId** |
| 6 | ADMIN | `POST /departments` | `{ code: "IT", name: "Information Technology" }` → **departmentId** |
| 7 | ADMIN | `POST /designations` | `{ code: "SE", name: "Software Engineer" }` → **designationId** |
| 8 | ADMIN | `POST /hotspots` | `{ branchId, name, latitude, longitude, approvalRadius: 100 }` |
| 9 | ADMIN | `POST /attendance-policies` | 09:00, 9 h, buffers 15/60, weekend `[5,6]` → **policyId** |
| 10 | ADMIN | `POST /attendance-policy-mappings` | `{ policyId, effectiveDate: "2026-01-01" }` (whole company) |
| 11 | ADMIN | `POST /holidays` | `{ description: "Victory Day", fromDate/toDate: "2026-12-16" }` |
| 12 | ADMIN | `POST /users/create-employee` | supervisor first, then staff with `supervisorId` |
| 13 | — | `POST /auth/login` | as the staff EMPLOYEE (mobile headers) |
| 14 | EMPLOYEE | `POST /attendance/punch` | IN, inside the hotspot → `APPROVED`, flag `P` |
| 15 | EMPLOYEE | `POST /attendance/punch` | OUT, 2 km away → `PENDING`, `needsApproval: true` |
| 16 | Supervisor | `GET /attendance/approvals` → `PATCH /attendance/approvals/:id` | `{ status: "APPROVED" }` |
| 17 | EMPLOYEE | `GET /attendance/my` | the day shows in/out time, flag, `workingMinutes` |
| 18 | EMPLOYEE | `POST /attendance-reconciliations` | for yesterday's missed OUT |
| 19 | ADMIN | `PATCH /attendance-reconciliations/:id` | `{ status: "APPROVED" }` → yesterday is recalculated |
| 20 | ADMIN | `GET /attendance/today`, `/summary`, `/missed` | dashboard numbers |
| 21 | ADMIN | `POST /leave-types` | `{ name: "Casual leave", code: "CL", yearlyDays: 10 }` |
| 22 | EMPLOYEE | `GET /leaves/my/preview`, then `POST /leaves` | dates + reason → `PENDING`, `dayCount` without weekends / holidays |
| 23 | Supervisor | `GET /leaves`, then `PATCH /leaves/:id` | `{ status: "APPROVED" }` → past days become `L` |
| 24 | EMPLOYEE | `GET /leaves/my/balances` | `taken` went up, `remaining` went down |

**Quick test with curl (web-style cookies)**
```bash
# log in and save the cookies
curl -c cookies.txt -X POST http://localhost:5000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"superadmin@roottop.com","password":"change-me-123"}'

# use the saved cookies
curl -b cookies.txt http://localhost:5000/api/v1/auth/me
```

---

## Not built yet

These come next, roughly in this order:

- **Leave, remaining parts**: hourly leave (`HL`), multi-level approver setup, eligibility rules, earn leave, compensated extra time, encashment amounts from salary (needs payroll). Approved leave cannot be revoked yet.
- Rostering and shifts, overtime, deduction policy
- Attendance devices (RFID) and Excel upload of punches
- A nightly automatic job. For now, call `POST /attendance/process` by hand.
- Payroll, provident fund, approval-workflow engine
