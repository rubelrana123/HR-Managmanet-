export interface IHolidayScopeInput {
    branchId?: string;
    departmentId?: string;
}

export interface ICreateHolidayPayload {
    companyId?: string;
    description: string;
    fromDate: string; // YYYY-MM-DD
    toDate: string;   // YYYY-MM-DD
    // empty / missing = applies to the whole company
    scopes?: IHolidayScopeInput[];
}

export type IUpdateHolidayPayload = Partial<Omit<ICreateHolidayPayload, "companyId">>;

export interface IHolidayQuery {
    companyId?: string;
    year?: string;
    fromDate?: string;
    toDate?: string;
}
