import { DayType } from "../../../generated/prisma/enums";

export interface IPolicyDayInput {
    weekday: number; // 0 = Sunday ... 6 = Saturday
    dayType?: DayType;
    inTime?: string;
    workingHours?: number;
    delayBufferMinutes?: number;
    extremeDelayBufferMinutes?: number;
    earlyOutTime?: string | null;
    breakTimeMinutes?: number;
}

/**
 * Weekly schedule. Defaults apply to every weekday; `weekendDays` marks weekends;
 * `days` overrides individual weekdays (used when hasDifferentInTimes = true).
 */
export interface IPolicySchedule {
    inTime: string;
    workingHours: number;
    delayBufferMinutes: number;
    extremeDelayBufferMinutes: number;
    earlyOutTime?: string | null;
    breakTimeMinutes?: number;
    weekendDays: number[];
    days?: IPolicyDayInput[];
}

export interface ICreateAttendancePolicyPayload {
    companyId?: string;
    name: string;
    effectiveFrom: string; // YYYY-MM-DD
    hasDifferentInTimes?: boolean;
    excludeFromOtAndDeduction?: boolean;
    excludeFromAttendanceReport?: boolean;
    discardWeekendAttendance?: boolean;
    isActive?: boolean;
    schedule: IPolicySchedule;
}

export type IUpdateAttendancePolicyPayload = Partial<Omit<ICreateAttendancePolicyPayload, "companyId">>;

export interface ICreatePolicyMappingPayload {
    companyId?: string;
    policyId: string;
    effectiveDate: string; // YYYY-MM-DD
    branchId?: string;
    departmentId?: string;
    employeeId?: string;
}
