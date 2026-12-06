# RootTOP HR implementation handoff

Reviewed on 5 December 2026 across the backend, website dashboard and mobile app. The scope baseline is [the PiHR requirements](../Reference/PiHR%20HR%20System%20%E2%80%94%20Requirements%20%26%20Database%20Design.md). Use [api.md](../api.md) for the API contract and [erd.docs](../erd.docs) for the current database design.

## Employee delivery update

The Family and Education sections, CSV onboarding, paginated employee lookup, mobile directory search, and effective-dated job status and transfers are now implemented. Open an employee profile for record editing and scheduling. The Employee menu also offers Status To Be Effective and Transfer History by employee. Existing profiles can start with both optional sections empty.

A disposable two-company, 101-employee integration check is available with `bun scripts/test-employee-module.mjs` in the backend. It uses a local PostgreSQL account with database-creation permission, exercises authenticated HTTP routes, and removes its test database when finished. It covers cross-company rejection, independent education edits, duplicate email handling, pagination, scheduling, cancellation and worker catch-up.

Browser checks selected RT-101 in Apply Leave, found RT-101 through the Expo mobile directory search, and confirmed that editing one education record preserved the other after reload. The CSV check imported a valid employee, identified an invalid row and rejected a duplicate on retry. Mobile was exercised through Expo Web.

The inventory and backlog below describe the review **before** this delivery. Remaining Employee work includes the other optional profile sections, additional organization masters, benefits, warnings and further reports.

## What existed at the initial review

| Area | Implemented in the working tree | Work still open |
| --- | --- | --- |
| Platform | Express API with 25 mounted route prefixes and 140 HTTP handlers. PostgreSQL has 34 Prisma models. Company scoping, role checks, login, session refresh, HR password reset and company profile are present. | Granular screen permissions, device binding/change approval, IP whitelist, notices and settings administration. |
| Employee | Dashboard directory with search and filters, full-page onboarding, profile editing, account reset, soft deletion, branch/department/designation administration, supervisor links and organogram. Five report views cover position, profile, contact, religion/blood group and reporting lines. | Remaining profile sections, CSV import, dated status and transfer history, additional organization masters, approval mappings and history-dependent reports. Benefits, warnings, document requests, assets and tasks are later Employee deliverables. |
| Attendance | Mobile punches, hotspots, approval of out-of-zone punches, daily processing, weekly policies and mapping, holidays, corrections, daily edits/deletion, multiple-punch history and 13 dedicated report pages. | Scheduled daily processing, device and spreadsheet ingestion, break reconciliation, deductions, overtime policies/approval/calculation, rostering and shift swaps. The overtime report currently estimates hours. |
| Leave and visits | Employee and HR applications, full/half days, decisions, employee balances, adjustments, groups, leave-year close and carry-forward, process policy, encashment records, visit applications and seven dedicated report pages. | Multi-step approvals, hourly and earned leave, eligibility, compensated extra time and approved-leave reversal. Fixed encashment amounts are implemented. Gross/basic amounts depend on salary data. |
| Home dashboard | The main landing page renders its widgets. The Attendance, Leave and Employee modules have separate data-backed views. | The home summary still returns `dashboardMock` in dashboard `src/features/dashboard/api/index.ts`. Connect counters for available modules first and handle unavailable counters explicitly. |
| Salary and provident fund | Both appear in navigation and the reference designs. | Payroll structures, generation, deductions, verification, payment, payslips, bonus, loans/claims, settlement and PF contributions/interest/reports need database, API and UI work. |
| Mobile | Expo employee and admin flows use the API for attendance, leave, visits, corrections, directory and tracking. Native background GPS has a bounded offline queue. Normal forgotten-password guidance directs employees to HR. | The notification screen reads sample data. Separate prototype OTP/reset routes log submitted values. Remove those logs/routes or implement recovery before exposing them. Verify native tracking, offline replay and account switching on a device. |

### What the navigation count means

| Dashboard menu | Dedicated pages | Menu destinations |
| --- | ---: | ---: |
| Attendance | 22 | 43 |
| Leave | 18 | 22 |
| Employee | 11 | 54 |
| Salary | 0 | 55 |
| Provident Fund | 0 | 3 |
| Settings | 1 | 16 |

Of 193 menu destinations, 52 have their own page and 141 resolve to the shared “coming soon” view. This comparison uses dashboard `src/config/nav.ts` and `src/app/(dashboard)`. Employee creation and employee detail are also implemented and reachable from the directory. They are outside these menu totals. Use workflow acceptance tests to measure completion.

## Verification and earlier errors

- Backend, dashboard and mobile each passed TypeScript and ESLint against the current working tree.
- Prisma reported all nine migrations applied to the configured local PostgreSQL database. A separate live-schema comparison found no difference. A read selecting an active RootTOP employee with organization and account relations succeeded. The earlier missing-column error (`P2022`) did not recur in this check.
- A read-only query confirmed RootTOP has active, undeleted Casual (CL), Sick (SL) and Unpaid (UL) types. Apply Leave builds its options from the selected employee's balance response. If that dropdown is empty again, inspect that response for the selected employee, company and leave year before changing the types.
- The earlier 401 comes from the session lookup in `src/app/middleware/checkAuth.ts`. A stale session is expected to require a fresh login. Add a browser acceptance check for a fresh login, refresh, logout and later sign-in. This review did not reproduce the original browser session.
- The backend test script is a stub. No project-owned spec/test files surfaced in the three source trees. Production builds, authenticated browser journeys, physical-device behavior and deployment were outside the checks run in this review.

## Ordered backlog

### 1. Preserve a reproducible baseline

Review the working changes in each repository. The leave-policy and employee contact-email migrations, several backend modules, the ERD and parts of the website are still untracked. The mobile repository has a local change to a tracked `.env`. Review it separately from shareable source. Verify that a fresh checkout can apply the migrations to a disposable database and load a test company. Keep migration history with the feature that uses it.

**Done when** a fresh environment opens the employee list and shows the expected active leave types without manual schema edits.

### 2. Finish one Employee onboarding slice

1. Keep the existing create path through `POST /users/create-employee`. Required inputs today are first and last name, gender, join date, date of birth, blood group, mobile, employee code, sign-in email and password. A super admin also chooses a company. Contact email, photo, branch, department, designation and supervisor are optional.
2. Start with **Family and Education** from EMP-1. Add employee-linked records and a migration, company-scoped validation and CRUD, then editable sections on the existing employee profile. Allow an employee to have zero or multiple entries. Keep the initial create flow usable when both are empty.
3. Check create with minimum fields, save optional data later, reload, edit/remove one entry, reopen an older employee, and verify that a different company's admin cannot access the records. Update the API contract and ERD with the implementation.
4. Repeat for the remaining EMP-1 sections, including documents, language, passport, talent and bank accounts. Scope document and bank access before exposing those fields. Extend contact, employment and supervisor details from their existing fields.

**Done for the next session** when a test employee can be created with the minimum inputs and two education entries can be added later, edited independently and read back after reload.

### 3. Complete the Employee directory and lifecycle

Fix the shared web employee picker and mobile admin directory first. Both currently load only the first 100 employees. Use company-scoped server search or pagination. Then implement CSV import with row-level validation, effective-dated job status and transfer history, followed by the organization masters required for those workflows. The nine job status values already exist. The missing capability is scheduling and keeping history. Build age/service length, joining/dismissal, transfer and passport reports once their source fields exist.

**Done when** employee 101 is selectable in Apply Leave and searchable on mobile, a retry of an import has predictable results, and a future transfer or status change becomes effective on the intended date while its prior value remains auditable.

### 4. Correct leave balances before extending approvals

| Source | Issue to address | Acceptance check |
| --- | --- | --- |
| Backend `src/app/module/leave/leave.service.ts`, `planLeave` | Editing a pending request adds the old day count to the newly selected balance even when the type or leave year changes. | Editing within the same balance gets its own reservation back. Changing to a type or year with zero available days is rejected when negative balances are disabled. |
| Backend `src/app/module/leaveEncashment/leaveEncashment.service.ts`, `createEncashment` | Availability is read before a separate insert. Concurrent requests can both pass the same check. | Two simultaneous encashments cannot consume the same remaining days twice. |
| Backend `src/app/module/report/report.validation.ts` | Boolean coercion treats the query string `false` as true for `decidedOnly`. | Omitted, true and false filters return the intended sets of decisions. |
| Backend `src/app/module/leave/leave.calendar.ts` and `prisma/schema/leave*.prisma` | Runtime and API docs use the ending year as the balance key. Two schema comments describe the starting year. | A leave year spanning two calendar years has the same key in calculations, reports and documentation. |

Add regression coverage for these cases. Then build approval steps and mappings shared by leave and visits. Verify submission, reassignment, decision history, year close and cross-company isolation before adding hourly leave and the remaining reports.

### 5. Complete attendance processing and replace home sample data

Schedule the existing daily attendance processor with safe retries, company/branch time zones and a way to process missed dates. Add spreadsheet/device inputs, break reconciliation and payroll-relevant deduction/OT rules. Sequence rostering before reports that depend on shifts. Connect the home attendance, leave and employee counters to real data.

**Done when** an approved correction changes the daily record, report and home counter consistently, and running the same date twice preserves the result.

### 6. Deliver payroll, then provident fund

Start with salary components, employee salary structures and effective dates. Implement monthly generation from approved attendance and leave, verification, payment and payslips. Follow with bonus, advances, claims, settlement and salary-based leave encashment. Add PF years, contributions, interest and statements after the underlying salary amounts exist.

**Done when** HR can reconcile one employee's monthly payslip to its source amounts, then reconcile the PF contribution to that same payroll period.

### 7. Finish release checks across all three clients

Add repeatable API and browser checks for onboarding, tenant isolation, login/session expiry, leave balances, concurrent decisions and attendance recalculation. Run production builds. On a native mobile build, exercise permission denial, background tracking, offline recovery, logout and a different employee signing in on the same device. Add real notifications and complete the remaining settings required for the release scope.

**Done when** the same test company can complete onboarding → mobile punch → approval → report across the dashboard and app, and the documented release checks can be rerun from a clean checkout.
