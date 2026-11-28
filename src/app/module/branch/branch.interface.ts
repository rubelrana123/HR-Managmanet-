export interface ICreateBranchPayload {
    // only used when a SUPER_ADMIN creates the record
    companyId?: string;
    name: string;
    isHeadOffice?: boolean;
    allowRemoteAttendance?: boolean;
    requiredRemoteAttendanceApproval?: boolean;
    allowRadius?: number;
    timeZone?: string | null; // null = follow the company
    address?: string;
}

export type IUpdateBranchPayload = Partial<Omit<ICreateBranchPayload, "companyId">>;
