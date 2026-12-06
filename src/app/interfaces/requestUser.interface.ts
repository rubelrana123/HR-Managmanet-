import { Role } from "../../generated/prisma/enums";
import type { Grant } from "../utils/permissions";

export interface IRequestUser{
    userId : string;
    role : Role;
    email : string;
    // tenant of the logged-in user; null for SUPER_ADMIN
    companyId : string | null;
    grants?: Grant[];
    isSupervisor?: boolean;
    managementScope?: Grant["scope"];
}
