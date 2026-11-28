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
        middleName?: string;
        lastName?: string;
        mobileNumber?: string;
        profilePhoto?: string;
        gender?: Gender;
        dateOfBirth?: Date;
        joinDate?: Date;
        nidOrSsn?: string;
        nationality?: string;
        maritalStatus?: MaritalStatus;
        bloodGroup?: BloodGroup;
        religion?: string;
        jobStatus?: JobStatus;
        isForeigner?: boolean;
        hideInDirectory?: boolean;
        separationDate?: Date;
        branchId?: string | null;
        departmentId?: string | null;
        designationId?: string | null;
        supervisorId?: string | null;
    }
}
