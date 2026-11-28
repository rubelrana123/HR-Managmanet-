export interface ICreateHotspotPayload {
    companyId?: string;
    branchId: string;
    name: string;
    latitude: number;
    longitude: number;
    address?: string;
    approvalRadius: number; // metres
    remoteAttendanceAllowed?: boolean;
    approvalRequiredForOtherBranchEmployees?: boolean;
    isActive?: boolean;
}

export type IUpdateHotspotPayload = Partial<Omit<ICreateHotspotPayload, "companyId">>;
