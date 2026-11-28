# PiHR HR System — Requirements & Database Design

Nov 24, 2026 · @roottop

## 1. Summary and scope

PiHR is a multi-tenant HR, attendance and payroll SaaS: a web admin app plus an employee mobile app, both served by one REST API (`api.pihr.xyz/api/v2`). This spec rebuilds it from the RootTop tenant: all 192 screens were opened, the JSON returned by about 120 API calls was read for field names, and the main create forms (employee, leave, attendance policy, shift, overtime, claim, asset, user, notice) were opened without saving.

**Modules (7):** Dashboard · Attendance (with Rostering) · Leave & Visit · Salary (payroll, bonus, gratuity, advance/loan, claims, final settlement) · Employee (records, org setup, workflow, assets, tasks) · Provident Fund · Settings & Security.

| Role | Responsibilities |
| --- | --- |
| Admin (system category "Admin \[System\]") | Configures policies, manages employees, runs payroll, sees all reports |
| Supervisor / approver | Approves leave, visit, attendance, OT, shift swap, advance, claim per workflow step |
| Employee (app user) | Punches in/out (GPS, face, device-bound), applies for leave/visit/claim/advance, views payslip, notices, tasks |
| Platform owner | Manages tenants, subscription and payment reminders (`service_expiry_date`, `payment_overdue`) |

**Tenancy:** one subdomain per company (`roottop.pihr.xyz`); every record carries `company_id`. A company has branches (each with its own time zone and remote-attendance rules) and optional **wings** (company divisions) used as a filter everywhere.

**Design principles for the rebuild:** one generic approval engine for all request types; policies are effective-dated and mapped to branch, department or employee; raw punches are kept separate from the computed daily record; payroll runs are immutable once verified.

## 2. Architecture

&#91;embedded content: System architecture · 3 clients, 1 API, 3 back-end services\]

All clients go through the same API, which enforces login, screen permissions and the tenant filter before touching data. Scheduled jobs inside the API service compute daily attendance each night and apply future-dated changes.

## 3. Module requirements

Each row is one requirement; the ID links it to tables in section 6. "Must" items are what RootTop uses today; "Should" items exist in the product but are empty for RootTop.

### 3.1 Dashboards (DSH)

| ID | Requirement | Priority |
| --- | --- | --- |
| DSH-1 | Home: 18 counter widgets (on leave/visit today and tomorrow, on break, birthdays, pending leave, visit, attendance approval, attendance and break reconciliation, advance salary, profile image, asset requisition, document request, status-to-be-effective, monthly claim and disbursed amount), ordered per user | Must |
| DSH-2 | Today's attendance list with flag counts (All, A, E, D, P) and in/out location | Must |
| DSH-3 | Attendance summary chart by date range; missed-punch list; current leave balance; notices; claim chart | Must |
| DSH-4 | Module dashboards: Attendance, Leave (monthly status, yearly approval, leave calendar), Employee (job status, blood group by branch, religion, monthly active employees, task status) | Should |
| DSH-5 | Quick links and recent pages per user; global search (Ctrl+K) | Should |

### 3.2 Attendance (ATT)

| ID | Requirement | Priority |
| --- | --- | --- |
| ATT-1 | Capture punches from mobile app (GPS, optional photo, face attendance), devices (biometric/RFID) and Excel upload | Must |
| ATT-2 | Mobile punch valid inside a hotspot radius; outside it, allow remote attendance with approval if the hotspot or branch permits | Must |
| ATT-3 | Compute one daily record per employee: in/out, working hours, flag (P, D, E, A, L, LFH, LSH, HL, V, H) against the mapped policy's in time | Must |
| ATT-4 | Attendance policy: effective-from, per-weekday in time, working hours, delay and extreme-delay buffers, early-out time, break minutes, working type; flags to ignore OT/deduction, exclude from reports, discard weekend attendance | Must |
| ATT-5 | Policy mapping by branch, department or employee with effective date | Must |
| ATT-6 | Attendance approval queue (Pending, Approved, Rejected, Discarded) for out-of-zone punches, with distance shown | Must |
| ATT-7 | Attendance and break-time reconciliation requests, limited by days back and count per month | Must |
| ATT-8 | Daily attendance edit, attendance deletion with reason, multiple check-in/out log | Must |
| ATT-9 | Holidays by date range per branch/department, import from file; weekend flags | Must |
| ATT-10 | Deduction policy for absent, delay, extreme delay, early out, underwork (hours), unpaid leave, missed out-time: from salary or a chosen leave type, gross or basic, N occurrences = M days, consecutive option | Must |
| ATT-11 | Overtime: policy (min countable minutes, monthly max hours, from actual in-time, daily or cumulative, fixed per-hour amount or basic/gross based, day-type ratios, exclude from salary), policy mapping, pre-approval (Pending, Under Process, Approved, Rejected), OT calculation run | Should |
| ATT-12 | Rostering: eligible employees, shifts (in time, buffers, late, extreme delay, early out, working hours, per branch/department), roster plan per day with copy-forward, plan modification, roster reconciliation, shift swap (Pending, Accepted, Rejected, Not Available, Canceled) | Should |
| ATT-13 | Configuration: multiple check-in rules, photo mandatory, max hours check-in to out, subordinate monitoring layer, roster auto-approve, reconciliation limits; devices, RFID cards, IP whitelist | Must |
| ATT-14 | 16 reports incl. job card, monthly summary, continuous absent, OT, attendance % rank; PDF and Excel export | Must |

### 3.3 Leave and visit (LV)

| ID | Requirement | Priority |
| --- | --- | --- |
| LV-1 | Leave application by employee or admin: type, start/end date, start/end day type (full, 1st half, 2nd half), hourly, foreign leave (passport, country), purpose, reliever; day count computed | Must |
| LV-2 | Visit application: from/to, notes, serial number; routed through approver hierarchy showing current approver | Must |
| LV-3 | Leave type: name, flag, half flag, count type (day/hour wise), unpaid, maternity, partial, yearly balance | Must |
| LV-4 | Leave group: leave types with yearly days; employee belongs to one group | Must |
| LV-5 | Leave year: running and closed years, year-close by a user; carry-forward on close | Must |
| LV-6 | Approver setup per employee; process policy flags (approver hierarchy, modify approver, reliever, foreign leave, half day, multiple pending applications, start/end month, multiple visits same day, extra-time compensation paid in salary or leave, parallel notification, show excess balance) | Must |
| LV-7 | Leave adjustment; eligibility rules; leave encashment policy (from gross or fixed amount, max balance, per-day ratio) and process | Should |
| LV-8 | 10 reports incl. balance, summary, analysis, approver history, encashment | Must |

### 3.4 Salary (SAL)

| ID | Requirement | Priority |
| --- | --- | --- |
| SAL-1 | Salary components (breakups) on base breakups: Basic, House Rent, Medical, Conveyance, Entertainment, Utility, Cash, Increment Factor, Maximum Basic; taxable flag; consolidated split percentages | Must |
| SAL-2 | Salary groups and breakup amounts; increment breakup by salary group and job level | Should |
| SAL-3 | Employee salary structure: consolidated or broken up, bank or cash, structure date, payment frequency, lines with amount and increase; history; bulk upload | Must |
| SAL-4 | Generation policy: actual days, working days or fixed days; consider job level, PF, tax, loan; rounding; custom month-end day | Must |
| SAL-5 | Salary generation by branch, department, unit or employee for a month, with options OT, roster hours, bonus, deduction, tax | Must |
| SAL-6 | Held-up employees (date range), salary modification, adjustments by purpose, dynamic adjustment policy (add/deduct, amount or %, month range, continuous) | Must |
| SAL-7 | Verify, unverify/delete, transfer/payment (bank account, transfer date), email payslip | Must |
| SAL-8 | Increments (process increment), salary certificate | Must |
| SAL-9 | Attendance-based allowance policy (by flags, amount or salary ratio) and mapping | Should |
| SAL-10 | Bonus: policy (min and full service days, partial, consider month), types (festival flag), yearly setup, generation, modification, transfer | Must |
| SAL-11 | Advance salary and loans: amount, duration months, start month/year, payment method, due amount; policy max months, notify supervisor | Must |
| SAL-12 | Claims: categories with max limit, settings (supervisor approve, disbursement approval, time limit), claim lines; statuses Created to Disbursed | Must |
| SAL-13 | Gratuity: policy (minimum service months, basic or gross, three year-slots with salary multiples, foreign) and calculation | Should |
| SAL-14 | Final settlement with configurable components | Must |
| SAL-15 | 15 reports incl. payslip, analysis, comparison, consolidated, deduction | Must |

### 3.5 Employee (EMP)

| ID | Requirement | Priority |
| --- | --- | --- |
| EMP-1 | Employee create wizard with 12 tabs: Info (name, gender, join date, DOB, NID, nationality, email, marital status, blood group, mobile, religion, username, password, code, foreigner, hide in directory), Status, Family, Education, Employment, Contact, Supervisor, Document, Language, Passport, Talent, Bank Account | Must |
| EMP-2 | Employee list with dynamic filters, CSV upload, user account link | Must |
| EMP-3 | Job status lifecycle: Active, Confirmed, Non-Confirm, Released, Retirement, Termination, Dismissed, Expired, Not In Service; future-dated via Status To Be Effective | Must |
| EMP-4 | Org masters: division (wing), branch, department, unit, section, duty station, designation (+ group, position), functional designation, job level, job base, job group, grade division, employment category, employee group, talent type, education (+ group, institute), document category, award type, warning type | Must |
| EMP-5 | Supervisor setup, organogram from supervisor links | Must |
| EMP-6 | Approval workflows with steps; mapping per application type and branch/department/employee | Must |
| EMP-7 | Benefits (award, health insurance, incentives, car, mobile, accommodation, travel allowance, air tickets); disciplinary warnings with action taken and mail | Should |
| EMP-8 | Document requests; birthday notifications | Should |
| EMP-9 | Assets: categories, assets (title, code, supplier, manufacturer, price, serial, model, purchase date, warranty, status, attachment), distribution, requisition | Should |
| EMP-10 | Tasks with categories (supervisor notify, check-in, comments), priorities, statuses (ordinal, blocker) | Should |
| EMP-11 | 9 reports incl. profile, contact, age/service length, transfer history, passport & visa, joining/dismissed | Must |

### 3.6 Provident fund (PF)

| ID | Requirement | Priority |
| --- | --- | --- |
| PF-1 | PF financial year; contribution taken in payroll when the generation policy considers PF | Should |
| PF-2 | Interest calculation policy per PF year (start/end month, rate) | Should |
| PF-3 | PF benefit report for all or one employee, by division, branch, department, year | Should |

### 3.7 Settings and security (SET)

| ID | Requirement | Priority |
| --- | --- | --- |
| SET-1 | Users: name, mobile, email, category, status, face attendance; menu and screen permissions; force password change | Must |
| SET-2 | Device binding and device change requests (Accepted/Rejected) | Must |
| SET-3 | IP whitelist, states, cities, branches (head office flag, remote attendance, radius, time zone, address) | Must |
| SET-4 | Notice board: title, description, publish and expire date, target branch, department, wing or employee, attachment, draft or publish | Must |
| SET-5 | Company policies, report templates, ID card templates, report signatories | Should |
| SET-6 | Notifications (in-app), Telegram groups, security reports, customers | Should |

## 4. Core flows

&#91;embedded content: Attendance to payroll · 8 steps, 1 decision\]

Punches outside the hotspot radius wait for approval before they count. Salary reads only the daily attendance table and approved leave, so payroll stays correct even when raw punches are corrected later.

&#91;embedded content: Request lifecycle · shared by all request types\]

The same lifecycle drives leave, visit, reconciliation, OT pre-approval, advance salary, claims, shift swaps, asset and document requests; only the effect applied on approval differs (balance deducted, attendance flag set, amount scheduled).

## 5. Business rules and calculations

### 5.1 Daily attendance flag

Evaluated per employee per date, first match wins:

1. Holiday for the employee's branch/department → **H** (weekend flag per policy; worked hours may count as extra time).
2. Approved full-day leave → **L**; half day → **LFH** / **LSH**; hourly → **HL**.
3. Approved visit → **V**.
4. No in-punch → **A**.
5. In time ≤ policy in time + delay buffer → **P**; ≤ in time + extreme-delay buffer → **D**; later → **E**.
6. Out time before early-out time → early-out (used by deduction); no out-punch → missed out-time.

The policy is the one mapped to the employee with the latest `effective_from` ≤ date (employee mapping beats department beats branch). Roster employees use that day's shift instead. RootTop example: General policy 09:00, delay buffer 00:20, extreme 00:40.

### 5.2 Punch acceptance

- distance = haversine(punch lat/long, hotspot lat/long). Accept if distance ≤ `approval_radius`/`allow_radius`.
- Outside the radius: accept as pending approval only if `remote_attendance_allowed` (hotspot) or `allow_remote_attendance` (branch); otherwise reject.
- Device ID must equal the employee's registered device; else raise a device change request.
- Validate radius > 0 (RootTop's Khamarbari hotspot is 0 m).

### 5.3 Deductions

For each enabled sub-policy: occurrences in the month ÷ `for_days` (or `for_hours` for underwork) × `deduct_days` = days to deduct, consecutive-only when `is_consider_consecutive`. Days come from `leave_type_id` balance first when `is_deduct_salary` is false; otherwise salary loses days × day rate, where day rate = (gross or basic per `is_deduct_from_gross`) ÷ month days.

### 5.4 Leave balance

remaining = entitlement from leave group + carry-forward + adjustments − approved leave days − leave-based deductions − encashed days. Day count excludes holidays and weekends; half day = 0.5. A leave year can be closed once (`is_closed`, `closed_by`).

### 5.5 Payroll

```latex
\text{Net} = \text{Gross} \times \frac{\text{payable days}}{\text{month days}} + \text{OT} + \text{allowances} + \text{bonus} \pm \text{adjustments} - \text{deductions} - \text{advance installment} - \text{PF} - \text{tax}
```

- Month days follow the generation policy: actual calendar days, working days, or `fixed_days_number`; month may end on `salary_month_end_day`.
- OT amount = OT hours × (fixed per-hour amount, or basic/gross ÷ month hours × day-type ratio).
- Held-up employees are generated but excluded from transfer.
- Lifecycle: generated → verified (locked) → transferred/paid; unverify or delete only before transfer.

### 5.6 Other rules

- **Bonus:** none below `min_service_days`; full at `full_bonus_service_days`; pro-rata in between when partial is allowed.
- **Gratuity:** none below minimum service months; then service years in slot 1/2/3 × the slot's salary multiple × basic (or gross).
- **Advance/loan:** installment = amount ÷ duration months from start month; recovered in payroll until `due_amount` = 0; max months per policy.
- **Claims:** amount per category ≤ max limit; approved ≤ claimed; remaining = advance − approved.
- **Effective-dated changes** (status, transfer, promotion, increment) are applied by a daily job on the effective date.
- **Approvals:** a request walks its mapped workflow's steps in order; reject at any step ends it; the requester may cancel while pending.

## 6. Database design

The schema has about 110 tables in 8 groups (rows that list two tables separated by / describe both). Column names below are the ones the live API returns (e.g. `delay_buffer_time`, `approval_radius`, `is_deduct_from_gross`), so the rebuild stays field-compatible.

**Conventions (every table, not repeated):** `<table>_id` bigint PK · `company_id` FK (tenant, part of every index) · `created_by`, `created_date`, `updated_by`, `updated_date` · `status_id` (1 active, 0 inactive) where a list has status · soft delete `is_deleted`. Money `decimal(14,2)`; times `time`; dates `date`; flags `boolean`. Recommended engine: PostgreSQL with row-level security on `company_id`.

Efficiency choices: one `lookup_value` table replaces \~20 tiny master tables; one `approval_request` table serves every request type; `attendance_punch` (append-only, partitioned by month) is separate from `daily_attendance` (one row per employee-day, the table reports read); `salary_line` stores payslip components as rows so new components need no schema change.

&#91;embedded content: ER overview · 8 table groups around employee\]

Organisation tables say where an employee sits; the four modules on the right hold per-employee rows; every request goes through the shared approval tables. Salary reads Attendance and Leave and writes the PF ledger.

### 6.1 Platform and organisation

| Table | Columns | Keys / indexes |
| --- | --- | --- |
| company | company\_name, sub\_domain, company\_image\_url, favicon\_url, footer\_contact\_info, date\_format, e\_code\_auto\_generate, service\_expiry\_date, payment\_reminder\_start\_date | UQ sub\_domain |
| company\_division (wing) | division\_name |  |
| branch | branch\_name, is\_head\_office, allow\_remote\_attendance, required\_remote\_attendance\_approval, allow\_radius, time\_zone\_name, branch\_address, city\_id |  |
| state / city | name, country\_id / name, state\_id |  |
| department | department\_code, name, description, status\_id | UQ (company, code) |
| department\_unit | unit\_name, department\_id, status\_id |  |
| section / duty\_station | name, department\_id / name, branch\_id |  |
| designation | designation\_code, designation\_name, short\_name, designation\_position, designation\_group\_id, designation\_formed\_date, status\_id |  |
| functional\_designation | functional\_designation\_name, short\_name, designation\_code, functional\_designation\_position, designation\_formed\_date |  |
| job\_level | job\_level\_code, name, position, description | position = rank |
| job\_status | status\_code (A, C, N, L, M, T, D, X, R), status\_description, employment\_status\_name |  |
| job\_base / job\_group | job\_base\_code, name, is\_system\_required / job\_group\_code, name |  |
| lookup\_type / lookup\_value | type\_code (designation\_group, education\_group, institute, talent\_type, employment\_category, employee\_group, grade\_division, document\_category, award\_type, warning\_type, religion, blood\_group, country, claim\_category, asset\_category, task\_category, task\_priority, task\_status, bonus\_type, adjustment\_purpose) / lookup\_type\_id, name, code, color, ordinal, extra\_json | UQ (company, type, name) |

### 6.2 Security

| Table | Columns | Keys / indexes |
| --- | --- | --- |
| app\_user | user\_name, password\_hash, user\_category\_id, employee\_id, email, mobile\_number, is\_active, need\_to\_change\_password, face\_attendance, default\_screen\_id, user\_preferred\_language | UQ (company, user\_name) |
| role, role\_screen\_permission, user\_role | role\_name / role\_id, screen\_id, can\_view, can\_add, can\_edit, can\_delete / user\_id, role\_id |  |
| screen | module, sub\_module, section, screen\_name, route | Drives menus (`user_menu`) |
| user\_device | employee\_id, device\_id, device\_type (android/ios), is\_current | UQ device\_id |
| device\_change\_request | requested\_employee\_id, registered\_device\_id, requested\_device\_id, requested\_device\_type, request\_status, decided\_by |  |
| whitelisted\_ip | ip\_address |  |
| audit\_log | entity, entity\_id, action, old\_json, new\_json, user\_id, at, ip | Partition by month |

### 6.3 Employee

| Table | Columns | Keys / indexes |
| --- | --- | --- |
| employee | employee\_code, first\_name, middle\_name, last\_name, gender, dob, join\_date, nid\_ssn, nationality, email, mobile\_number, marital\_status, blood\_group\_id, religion\_id, image\_path, is\_foreigner, hide\_in\_directory, job\_status\_id, division\_id, branch\_id, department\_id, unit\_id, section\_id, designation\_id, functional\_designation\_id, job\_level\_id, job\_base\_id, employment\_category\_id, duty\_station\_id, supervisor\_employee\_id, leave\_group\_id, salary\_group\_id, is\_roster\_employee, separation\_date | UQ (company, employee\_code); idx branch, department, supervisor |
| employee\_family | employee\_id, name, relation, dob, occupation, is\_nominee, nominee\_pct |  |
| employee\_education | employee\_id, education\_id, institute\_id, group\_id, passing\_year, result |  |
| employee\_employment | employee\_id, company\_name, designation, from\_date, to\_date, responsibilities |  |
| employee\_contact | employee\_id, type (present, permanent, emergency), address, city\_id, phone |  |
| employee\_document | employee\_id, document\_category\_id, file\_path, expiry\_date |  |
| employee\_language / employee\_talent | employee\_id, language, proficiency / employee\_id, talent\_type\_id, note |  |
| employee\_passport | employee\_id, passport\_no, country\_id, issue\_date, expiry\_date, visa\_no, visa\_expiry |  |
| employee\_bank\_account | employee\_id, bank\_id, account\_no, branch\_name, is\_primary |  |
| employee\_status\_change | employee\_id, change\_type, role, current\_value, new\_value, effective\_date, has\_effected | Status To Be Effective; transfer history |
| employee\_benefit | employee\_id, benefit\_type (award, health\_insurance, incentive, car, mobile, accommodation, travel\_allowance, air\_ticket), award\_type\_id, amount, date |  |
| employee\_warning | employee\_id, warning\_type\_id, warning\_name, warning\_by\_employee\_id, warning\_date, remarks, is\_action, action\_taken, send\_attachment\_with\_mail |  |

### 6.4 Workflow, notices, assets, tasks

| Table | Columns | Keys / indexes |
| --- | --- | --- |
| approval\_work\_flow | work\_flow\_name, remarks, steps, is\_system\_reserved |  |
| approval\_work\_flow\_step | work\_flow\_id, step\_no, approver\_type (supervisor, layer, employee, role), approver\_employee\_id |  |
| approval\_work\_flow\_mapping | application\_type, work\_flow\_id, branch\_id, department\_id, employee\_id | Most specific wins |
| leave\_approver | employee\_id, approver\_employee\_id, hierarchy\_level | Approver Setup |
| approval\_request | application\_type, application\_id, employee\_id, current\_hierarchy, current\_approver\_id, status\_id | idx (approver, status) for queues |
| approval\_action | approval\_request\_id, hierarchy\_level, approver\_id, action, remarks, acted\_at | Approver history report |
| notice | title, description, notice\_type, publish\_status, publish\_date, expire\_date, file\_path, original\_file\_name, target\_branch\_id, target\_department\_id, target\_wing\_id, target\_employee\_id |  |
| asset | title, code, asset\_category\_id, supplier, manufacturer, price, serial\_number, model\_number, purchase\_date, warranty\_period, asset\_status, description, file\_path | UQ (company, code) |
| asset\_assignment / asset\_requisition | asset\_id, employee\_id, issued\_on, returned\_on / employee\_id, asset\_category\_id, reason, status\_id |  |
| task | title, description, assignee\_id, task\_category\_id, task\_priority\_id, task\_status\_id, due\_date | Category flags: is\_supervisor\_notify, is\_check\_in\_enabled, is\_comment\_allowed |
| document\_request | employee\_id, document\_category\_id, purpose, status\_id, file\_path |  |

### 6.5 Attendance

| Table | Columns | Keys / indexes |
| --- | --- | --- |
| attendance\_policy | policy\_name, effective\_from, has\_different\_in\_times, exclude\_from\_ot\_and\_deduction, exclude\_from\_attendance\_report, discard\_week\_end\_attendance |  |
| attendance\_policy\_day | attendance\_policy\_id, weekday, in\_time, working\_hours, delay\_buffer\_time, extream\_delay\_buffer\_time, early\_out\_time, break\_time\_minutes, working\_type (working, weekend) | UQ (policy, weekday) |
| attendance\_policy\_mapping | attendance\_policy\_id, branch\_id, department\_id, employee\_id, effective\_date |  |
| attendance\_flag | flag, flag\_name, color | System list (A, E, D, V, P, L, LFH, LSH, HL, H) |
| annual\_holiday | description, from\_date, to\_date, number\_of\_days |  |
| annual\_holiday\_scope | holiday\_id, branch\_id, department\_id | none = all |
| hotspot | branch\_id, hotspot\_name, latitude, longitude, address, approval\_radius, remote\_attendance\_allowed, attendance\_approval\_allowed, is\_approval\_required\_for\_other\_branch\_employees, is\_alligned\_with\_branch | CHECK approval\_radius > 0 |
| attendance\_device / rfid\_card | device\_name, serial\_no, ip, branch\_id / employee\_id, card\_no | UQ card\_no |
| attendance\_punch | employee\_id, punch\_time, punch\_type (in, out, break\_in, break\_out), source (app, device, upload, manual), latitude, longitude, address, hotspot\_id, distance, device\_id, photo\_path, visited\_company | Partition by month; idx (employee, punch\_time) |
| daily\_attendance | employee\_id, attendance\_date, in\_time, in\_time\_remarks, in\_time\_address, out\_time, out\_time\_date, out\_time\_remarks, out\_time\_address, working\_hour, policy\_in\_time, policy\_out\_time, flag, late\_minutes, early\_out\_minutes, ot\_minutes, attendance\_policy\_id, shift\_id, approval\_status\_id | UQ (employee, attendance\_date) |
| attendance\_reconciliation | employee\_id, attendance\_date, type (attendance, break), requested\_in, requested\_out, reason, approval\_status\_id |  |
| attendance\_deletion | daily\_attendance\_id, reason, deleted\_by |  |
| attendance\_configuration | key, value | One row per setting |
| deduction\_policy | rule\_type (absent, delay, extreme\_delay, early\_out, underwork, unpaid, missed\_out\_time), is\_consider, is\_deduct\_salary, is\_deduct\_from\_gross, is\_consider\_consecutive, leave\_type\_id, for\_days, for\_hours, deduct\_days | UQ (company, rule\_type) |
| ot\_policy | policy\_name, minimum\_countable\_minutes, monthly\_max\_ot\_hours, is\_active, calculate\_from\_actual\_in\_time, consider\_cumulative, is\_fixed\_amount, per\_hour\_fixed\_amount, calculate\_on\_basic, exclude\_from\_salary, day\_type\_ratios\_json |  |
| ot\_policy\_mapping / ot\_pre\_approval | employee\_id, ot\_policy\_id, effective\_date / employee\_id, date, planned\_minutes, reason, status\_id |  |
| shift / roster\_plan / shift\_swap | shift\_name, description, branch\_id, department\_id, effective\_date, in\_time, buffer\_start\_time, buffer\_end\_time, late\_time, extreme\_delay\_time, working\_hours, early\_out\_time / employee\_id, roster\_date, shift\_id, is\_off\_day, is\_approved / requester\_id, counterpart\_id, date, status\_id; plus roster\_eligibility (employee\_id, is\_roster\_enable) | UQ (employee, roster\_date) |

### 6.6 Leave and visit

| Table | Columns | Keys / indexes |
| --- | --- | --- |
| leave\_year | leave\_year\_name, start\_date, end\_date, is\_closed, closed\_by |  |
| leave\_type | leave\_name, flag, half\_flag, leave\_count\_type (day, hour), is\_unpaid, is\_maternity, is\_partial\_applicable, is\_yearly\_balance | UQ (company, flag) |
| leave\_group / leave\_group\_detail | leave\_group\_name / leave\_group\_id, leave\_type\_id, leave\_count |  |
| leave\_balance | employee\_id, leave\_year\_id, leave\_type\_id, entitled, carried, adjusted, taken, encashed | UQ (employee, year, type) |
| leave\_application | application\_id (serial), employee\_id, leave\_type\_id, apply\_date, from\_date, from\_day, to\_date, to\_day, leave\_start\_day\_type, leave\_end\_day\_type, day\_count, is\_hourly, is\_unpaid, is\_foreign, passport\_no, country\_id, reliever\_id, notes, leave\_status | idx (employee, from\_date) |
| leave\_adjustment | employee\_id, leave\_year\_id, leave\_type\_id, days, reason |  |
| leave\_process\_policy | the 16 flags from LV-6, start\_month, end\_month, attendance\_flags | One row per company |
| leave\_encashment\_policy / leave\_encashment | is\_calculated\_from\_gross, fixed\_amount, maximum\_allowed\_leave\_balance, per\_day\_ratio / employee\_id, leave\_type\_id, days, amount, salary\_month |  |
| visit\_application | application\_serial, employee\_id, apply\_date, visit\_from, from\_day, visit\_to, to\_day, total\_visit\_days, customer\_id, notes, visit\_status |  |

### 6.7 Salary and benefits

| Table | Columns | Keys / indexes |
| --- | --- | --- |
| salary\_base\_breakup | base\_breakup\_name, is\_breakup\_type, is\_system\_reserved |  |
| salary\_breakup | breakup\_name, base\_breakup\_id, is\_taxable, is\_breakup\_type, is\_system\_reserved |  |
| consolidate\_salary\_config | breakup\_id, percentage | Splits a consolidated gross |
| salary\_group / salary\_group\_breakup | group\_name / salary\_group\_id, breakup\_id, amount, is\_percentage |  |
| increment\_breakup | salary\_group\_id, job\_level\_id, breakup\_id, amount |  |
| salary\_generation\_policy | is\_consider\_actual\_days, is\_consider\_working\_days, is\_consider\_fixed\_days, fixed\_days\_number, is\_consider\_job\_level, is\_consider\_pf, is\_consider\_tax, is\_consider\_loan, is\_rounded\_salary, salary\_month\_end\_day | One row per company |
| salary\_structure / salary\_structure\_line | employee\_id, structure\_date, is\_consolidated, payment\_type, payment\_frequency, gross\_salary, is\_current / salary\_structure\_id, breakup\_id, amount, increase\_amount |  |
| salary | employee\_id, salary\_year, salary\_month, payable\_days, gross\_salary, deduction, adjustment, ot\_amount, tax, net\_pay, is\_held, verified\_by, transfer\_date, payment\_type, bank\_account\_no | UQ (employee, year, month) |
| salary\_line | salary\_id, component\_type (breakup, ot, allowance, bonus, deduction, advance, pf, tax, adjustment), ref\_id, amount |  |
| heldup\_employee | employee\_id, from\_date, to\_date, remarks |  |
| salary\_adjustment / dynamic\_salary\_adjustment\_policy | employee\_id, salary\_year, salary\_month, adjustment\_purpose\_id, amount / policy\_name, adjustment\_purpose\_id, applicable\_for, add\_or\_deduct, adjustment\_amount, is\_percentage, is\_continuous, start\_month, start\_year, end\_month, end\_year |  |
| attendance\_allowance\_policy / mapping | policy\_name, attendance\_flags, allowance\_type, calculate\_on, ratio\_or\_amount / policy\_id, branch\_id, department\_id, employee\_id |  |
| bonus\_policy / yearly\_bonus\_setup / bonus | min\_service\_days, full\_bonus\_service\_days, is\_partial\_bonus, is\_consider\_month / bonus\_type\_id, year, percentage, on\_basic, payable\_date / employee\_id, setup\_id, amount, transfer\_date |  |
| advance\_salary | employee\_id, advance\_salary\_amount, apply\_date, duration\_month, payment\_start\_month, payment\_start\_year, amount\_type, is\_loan, payment\_method\_id, due\_amount, application\_status\_id, remarks |  |
| advance\_salary\_policy | maximum\_advance\_salary\_month, is\_supervisor\_notify |  |
| claim / claim\_line / claim\_setting | claim\_no, employee\_id, advanced\_amount, advanced\_date, claim\_date, total\_claim\_amount, total\_approved\_amount, sanctioned\_amount, description, claim\_status / claim\_id, claim\_category\_id, amount, approved\_amount / do\_supervisor\_approve, disburse\_supervisor\_approval, time\_limit | Category max limit in lookup extra\_json |
| gratuity\_policy / gratuity\_calculation | minimum\_service\_length, complete\_service\_length\_type, is\_consider\_basic, slot 1–3 year\_range and salary\_times, is\_foreign / employee\_id, service\_years, amount |  |
| final\_settlement / final\_settlement\_component | employee\_id, settlement\_date, total\_payable, total\_deduction, net / component\_name, type (add, deduct), is\_system\_reserved |  |
| bank | bank\_name, short\_code |  |

### 6.8 Provident fund

| Table | Columns | Keys / indexes |
| --- | --- | --- |
| pf\_year | name, start\_date, end\_date, is\_current |  |
| pf\_member | employee\_id, join\_date, employee\_rate, employer\_rate, base\_breakup\_id |  |
| pf\_transaction | pf\_member\_id, pf\_year\_id, salary\_id, type (employee, employer, interest, withdrawal), amount | Ledger |
| pf\_interest\_policy | pf\_year\_id, start\_month, end\_month, interest\_rate |  |

## 7. Enums and lookup values

Values marked \* were read from the live system; the rest are proposed.

| Field | Values |
| --- | --- |
| daily\_attendance.flag \* | A Absent, E Extreme Delay, D Delay, V Visit, P Present, L Leave, LFH Leave 1st half, LSH Leave 2nd half, HL Hourly Leave, H Holiday |
| job\_status \* | A Active, C Confirmed, N Non-Confirm, L Released, M Retirement, T Termination, D Dismissed, X Expired, R Not In Service |
| attendance approval status \* | 1 Pending, 2 Approved, 3 Rejected, 4 Discarded |
| OT pre-approval status \* | 1 Pending, 2 Under Process, 3 Approved, 4 Rejected |
| shift swap status \* | 0 Pending, 1 Accepted, 2 Rejected, 3 Not Available, 4 Canceled |
| claim status \* | Created, Claimed, Under Process, Approved by supervisor, Approved, Disbursed, Rejected |
| asset status \* | Available To Assign, Already Assigned, Malfunctioning, Under Repair |
| leave\_type.leave\_count\_type \* | Day Wise, Hour Wise |
| leave start/end day type \* | Full, 1st half, 2nd half |
| employee benefit type \* | Award, Health Insurance, Incentives, Car, Mobile, Accommodation, Travel Allowance, Air Tickets |
| notice.publish\_status \* | Draft, Published (plus computed Expired) |
| user category \* | Admin \[System\], Employee |
| salary payment\_type \* | Bank, Cash |
| leave / visit / advance status | Pending, Approved, Rejected, Cancelled |
| salary status | Generated, Verified, Transferred |
| punch source | App, Device, Upload, Manual |
| application\_type (workflow mapping) | Leave, Visit, Attendance Reconciliation, Break Time Reconciliation, Advance Salary, Overtime Pre-approval, Claim, Shift Swap, Asset Requisition, Document Request |

## 8. API map

The live system uses REST under `/api/v2`, kebab-case plural resources, `page_size` + `page_number` paging, and a response envelope `{pagination: {total_row, page_size, page_number, next_page_number}, data: [...]}`; errors return `{error_code, error_message}`. Dropdowns use a `/dropdown` or `-sli` sub-resource returning `[{value, text}]`. Keep the same shape.

| Area | Resources seen (GET) | Main tables |
| --- | --- | --- |
| Session | pihr-web/user-sessions, users/user-quick-links | app\_user, company, screen |
| Dashboards | attendance-dashboards/{card-wise-summaries, today-attendances, missed-attendances, attendance-summaries-by-date-range}, leave-dashboards/{monthly-leave-application-status, leave-calendar, employee-current-leave-status}, employee-dashboards/{load-job-status-graph, load-religion-graph, load-monthly-active-employee-graph} | daily\_attendance, leave\_application, employee |
| Attendance | daily-attendance, attendance-approvals, attendance-deletions, attendance-policies, attendance-policy-mappings, attendance-flags, annual-holidays, deduction-policies, ot-policy-mappings, ot-pre-approvals, hotspots/company-hotspots, attendance-configurations, roster-eligible-employees, roster-setups, roster-plan-modifications, shifts-swappings | section 6.5 |
| Leave | leave/admin-leaves, visit-application/visits, leave-types, leave-groups, leave-years/{running-leave-year, closed-leave-years}, leave-process-policies, leave-encashment-policies | section 6.6 |
| Salary | salary-breakups, salary-base-breakups, consolidate-salary-configs, salary-groups, salary-generation-policies, salary-generations/configuration, salary-verifications, salary-transfers, adjustment-purposes, dynamic-salary-adjustment-policies, advance-salary, advance-salary-policies, claim-settings, bonus-policies, gratuity-policies, gratuity-calculations, final-settlement-components | section 6.7 |
| Employee | employee/paginated-employees, organograms, employee-warning, departments, department-units, designations, functional-designations, job-status, job-bases, job-levels, job-groups, company-divisions, approval-work-flows, approval-work-flow-mappings, task-categories, task-priorities, task-status, asset-category/categories | sections 6.1, 6.3, 6.4 |
| PF | pf-years/current-pf-year, pf-calculation-policies/pf-financial-year/{id} | section 6.8 |
| Settings | users, device-change-requests, states, cities, branches, notice-board/company-notices, report-templates | sections 6.1, 6.2, 6.4 |

Writes follow REST verbs on the same resources (POST create, PUT update, DELETE soft delete), plus action endpoints for state changes: `/approve`, `/reject`, `/verify`, `/unverify`, `/transfer`, `/close` (leave year), `/generate` (salary, bonus, OT, roster). The mobile app needs: punch, my-attendance, leave/visit/advance/claim apply and cancel, approvals inbox, payslip, notices, tasks.

## 9. Non-functional requirements and open questions

| Area | Requirement |
| --- | --- |
| Tenancy | `company_id` on every row and index; row-level security; subdomain routing |
| Security | RBAC per screen and action; bcrypt/argon2 passwords; forced password change; device binding; optional IP whitelist; JWT access + refresh tokens; HTTPS only |
| Performance | Dashboard < 2 s and payroll for 1,000 employees < 60 s; punches partitioned by month; reports from `daily_attendance` and `salary`, never raw punches |
| Jobs | Nightly: compute daily attendance, apply effective-dated changes, birthday notices, notice expiry. Monthly: deductions, payroll, PF interest |
| Localisation | dd-mm-yyyy, branch time zone (Asia/Dhaka for RootTop), BDT; user language preference |
| Integrations | Biometric/RFID devices, Excel import/export, PDF reports, email payslips, Telegram groups, push notifications to the app |
| Audit | Every write and approval logged with old and new values |
| Availability | Daily backup, 99.5% uptime, files on object storage |

### Open questions

Form fields and calculation rules behind tabs that need a saved record (employee tabs 2–12, salary generation output, PF ledger) could not be seen without creating data, so these are proposed:

- [ ] Exact fields on employee tabs Status, Family, Employment, Language, Talent.
- [ ] Tax slab rules and whether tax is monthly or annualised.
- [ ] PF contribution rates and eligibility.
- [ ] OT day-type ratio values (regular, weekend, holiday).
- [ ] Report template and ID card designer capabilities.
- [ ] Mobile app endpoints beyond the web API (face attendance, offline punches).

### Data issues seen in RootTop

- Khamarbari Corporation hotspot radius is 0 m, so app check-ins there cannot pass the geofence.
- The Permanent leave group lists 27 employees while 17 are active.
- PF, overtime policy, shifts, assets and claims are empty.
