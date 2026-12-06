import { Router } from "express";
import { AdminRoutes } from "../module/admin/admin.route";
import { AttendanceRoutes } from "../module/attendance/attendance.route";
import { AttendancePolicyMappingRoutes, AttendancePolicyRoutes } from "../module/attendancePolicy/attendancePolicy.route";
import { AttendanceReconciliationRoutes } from "../module/attendanceReconciliation/attendanceReconciliation.route";
import { HolidayRoutes } from "../module/holiday/holiday.route";
import { HotspotRoutes } from "../module/hotspot/hotspot.route";
import { LeaveRoutes } from "../module/leave/leave.route";
import { LeaveTypeRoutes } from "../module/leaveType/leaveType.route";
import { AuthRoutes } from "../module/auth/auth.route";
import { BranchRoutes } from "../module/branch/branch.route";
import { CompanyRoutes } from "../module/company/company.route";
import { DepartmentRoutes } from "../module/department/department.route";
import { DesignationRoutes } from "../module/designation/designation.route";
import { EmployeeRoutes } from "../module/employee/employee.route";
import { TrackingRoutes } from "../module/tracking/tracking.route";
import { VisitRoutes } from "../module/visit/visit.route";
import { VisitApplicationRoutes } from "../module/visitApplication/visitApplication.route";
import { ReportRoutes } from "../module/report/report.route";
import { LeaveYearRoutes } from "../module/leaveYear/leaveYear.route";
import { LeaveGroupRoutes } from "../module/leaveGroup/leaveGroup.route";
import { LeaveEncashmentPolicyRoutes, LeaveProcessPolicyRoutes } from "../module/leavePolicy/leavePolicy.route";
import { LeaveEncashmentRoutes } from "../module/leaveEncashment/leaveEncashment.route";
import { UserRoutes } from "../module/user/user.route";

const router = Router();

router.use("/auth", AuthRoutes);
router.use("/users", UserRoutes);

// platform
router.use("/companies", CompanyRoutes);
router.use("/admins", AdminRoutes);

// organisation setup
router.use("/branches", BranchRoutes);
router.use("/departments", DepartmentRoutes);
router.use("/designations", DesignationRoutes);

// employee
router.use("/employees", EmployeeRoutes);
router.use("/tracking", TrackingRoutes);
router.use("/visits", VisitRoutes);

// attendance
router.use("/attendance", AttendanceRoutes);
router.use("/attendance-policies", AttendancePolicyRoutes);
router.use("/attendance-policy-mappings", AttendancePolicyMappingRoutes);
router.use("/attendance-reconciliations", AttendanceReconciliationRoutes);
router.use("/holidays", HolidayRoutes);
router.use("/hotspots", HotspotRoutes);

// leave
router.use("/leave-types", LeaveTypeRoutes);
router.use("/leaves", LeaveRoutes);
router.use("/visit-applications", VisitApplicationRoutes);
router.use("/leave-years", LeaveYearRoutes);
router.use("/leave-groups", LeaveGroupRoutes);
router.use("/leave-process-policy", LeaveProcessPolicyRoutes);
router.use("/leave-encashment-policy", LeaveEncashmentPolicyRoutes);
router.use("/leave-encashments", LeaveEncashmentRoutes);

// reports (read-only, unpaginated, bounded ranges)
router.use("/reports", ReportRoutes);

export const IndexRoutes = router;
