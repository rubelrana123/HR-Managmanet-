import { RequestStatus } from "../../../generated/prisma/enums";

export interface ICreateReconciliationPayload {
    attendanceDate: string;     // YYYY-MM-DD
    requestedInTime?: string;   // "HH:mm"
    requestedOutTime?: string;  // "HH:mm"
    reason: string;
}

export interface IDecideReconciliationPayload {
    status: "APPROVED" | "REJECTED";
    remarks?: string;
}

export interface IReconciliationQuery {
    companyId?: string;
    status?: RequestStatus;
    employeeId?: string;
    fromDate?: string;
    toDate?: string;
    page?: number;
    limit?: number;
}
