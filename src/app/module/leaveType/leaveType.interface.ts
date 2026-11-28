export interface ICreateLeaveTypePayload {
    companyId?: string; // SUPER_ADMIN only
    name: string;
    code: string;
    yearlyDays?: number;
    isUnpaid?: boolean;
    isHalfDayAllowed?: boolean;
    isActive?: boolean;
}

export type IUpdateLeaveTypePayload = Partial<Omit<ICreateLeaveTypePayload, "companyId">>;

export interface ILeaveTypeQuery {
    companyId?: string;
    includeInactive?: boolean;
}
