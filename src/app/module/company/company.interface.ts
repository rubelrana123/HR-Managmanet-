export interface ICreateCompanyPayload {
    name: string;
    subDomain: string;
    logoUrl?: string;
    faviconUrl?: string;
    address?: string;
    contactEmail?: string;
    contactNumber?: string;
    footerContactInfo?: string;
    dateFormat?: string;
    timeZone?: string;
    employeeCodeAutoGenerate?: boolean;
    serviceExpiryDate?: Date;
    paymentReminderStartDate?: Date;
}

type Clearable = "logoUrl" | "faviconUrl" | "address" | "contactEmail" | "contactNumber" | "footerContactInfo";

/** Update: all optional; contact / branding fields may be null to clear them. */
export type IUpdateCompanyPayload = Partial<Omit<ICreateCompanyPayload, Clearable>> & {
    [K in Clearable]?: string | null;
};
