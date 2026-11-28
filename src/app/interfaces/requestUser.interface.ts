import { Role } from "../../generated/prisma/enums";

export interface IRequestUser{
    userId : string;
    role : Role;
    email : string;
    // tenant of the logged-in user; null for SUPER_ADMIN
    companyId : string | null;
}
