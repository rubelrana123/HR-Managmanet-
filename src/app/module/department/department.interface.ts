export interface ICreateDepartmentPayload {
    // only used when a SUPER_ADMIN creates the record
    companyId?: string;
    code: string;
    name: string;
    description?: string;
    isActive?: boolean;
}

export type IUpdateDepartmentPayload = Partial<Omit<ICreateDepartmentPayload, "companyId">>;
