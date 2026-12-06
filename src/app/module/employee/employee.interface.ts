import { BloodGroup, Gender, JobStatus, MaritalStatus } from "../../../generated/prisma/enums";

export interface IEmployeeFilters {
    searchTerm?: string;
    companyId?: string;
    branchId?: string;
    departmentId?: string;
    designationId?: string;
    supervisorId?: string;
    jobStatus?: JobStatus;
    gender?: Gender;
}

// email & employeeCode are identity fields — not editable here
export interface IUpdateEmployeePayload {
    employee?: {
        firstName?: string;
        middleName?: string | null;
        lastName?: string | null;
        mobileNumber?: string | null;
        contactEmail?: string | null;
        profilePhoto?: string | null;
        gender?: Gender;
        dateOfBirth?: Date | null;
        joinDate?: Date;
        nidOrSsn?: string | null;
        nationality?: string | null;
        maritalStatus?: MaritalStatus | null;
        bloodGroup?: BloodGroup | null;
        religion?: string | null;
        jobStatus?: JobStatus;
        isForeigner?: boolean;
        hideInDirectory?: boolean;
        separationDate?: Date | null;
        branchId?: string | null;
        departmentId?: string | null;
        designationId?: string | null;
        supervisorId?: string | null;
    }
}
