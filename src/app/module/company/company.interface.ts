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

export type IUpdateCompanyPayload = Partial<ICreateCompanyPayload>;
