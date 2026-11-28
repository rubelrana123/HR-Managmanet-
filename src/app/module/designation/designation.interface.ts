export interface ICreateDesignationPayload {
    // only used when a SUPER_ADMIN creates the record
    companyId?: string;
    code: string;
    name: string;
    shortName?: string;
    position?: number;
    isActive?: boolean;
}

export type IUpdateDesignationPayload = Partial<Omit<ICreateDesignationPayload, "companyId">>;
