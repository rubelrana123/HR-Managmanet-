import { AttendanceApprovalStatus, AttendanceFlag, PunchType } from "../../../generated/prisma/enums";

export interface IPunchPayload {
    punchType: PunchType;
    latitude: number;
    longitude: number;
    address?: string;
    deviceId?: string;
    photoUrl?: string;
    remarks?: string;
}

export interface IUpdateDailyAttendancePayload {
    inTime?: string;  // "HH:mm" local
    outTime?: string; // "HH:mm" local
    remarks?: string;
}

export interface IDeleteDailyAttendancePayload {
    reason: string;
}

export interface IDecideApprovalPayload {
    status: "APPROVED" | "REJECTED";
    remarks?: string;
}

export interface IProcessAttendancePayload {
    companyId?: string;
    fromDate: string;
    toDate: string;
    employeeId?: string;
    branchId?: string;
    departmentId?: string;
}

export interface IUpdateAttendanceConfigurationPayload {
    companyId?: string;
    reconciliationDaysBack?: number;
    reconciliationMaxPerMonth?: number;
    maxHoursCheckInToOut?: number;
    isPhotoMandatory?: boolean;
}

export interface IDailyAttendanceQuery {
    companyId?: string;
    fromDate?: string;
    toDate?: string;
    employeeId?: string;
    branchId?: string;
    departmentId?: string;
    flag?: AttendanceFlag;
    page?: number;
    limit?: number;
}

export interface IApprovalQuery {
    companyId?: string;
    status?: AttendanceApprovalStatus;
    fromDate?: string;
    toDate?: string;
    page?: number;
    limit?: number;
}

export interface IMyAttendanceQuery {
    month?: string;    // "YYYY-MM" (overrides fromDate / toDate)
    fromDate?: string;
    toDate?: string;
}

export interface ICreateDailyAttendancePayload {
    employeeId: string;
    attendanceDate: string; // "YYYY-MM-DD"
    inTime?: string;        // "HH:mm" local
    outTime?: string;       // "HH:mm" local
    remarks?: string;
}
