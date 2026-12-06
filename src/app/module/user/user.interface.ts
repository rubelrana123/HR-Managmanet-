import { BloodGroup, Gender, JobStatus, MaritalStatus } from "../../../generated/prisma/enums";

export interface ICreateAdminPayload {
    password: string;
    role: "ADMIN" | "SUPER_ADMIN";
    // required when role = ADMIN (company admin)
    companyId?: string;
    admin: {
        name: string;
        email: string;
        profilePhoto?: string;
        contactNumber?: string;
    }
}

export interface IResetPasswordPayload {
    newPassword: string;
}

export interface ICreateEmployeePayload {
    password: string;
    role?: "EMPLOYEE";
    // only used when a SUPER_ADMIN creates the employee
    companyId?: string;
    employee: {
        employeeCode: string;
        firstName: string;
        middleName?: string;
        lastName: string;
        email: string;
        contactEmail?: string;
        mobileNumber: string;
        profilePhoto?: string;
        gender: Gender;
        dateOfBirth: Date;
        joinDate: Date;
        nidOrSsn?: string;
        nationality?: string;
        maritalStatus?: MaritalStatus;
        bloodGroup: BloodGroup;
        religion?: string;
        jobStatus?: JobStatus;
        isForeigner?: boolean;
        hideInDirectory?: boolean;
        branchId?: string;
        departmentId?: string;
        designationId?: string;
        supervisorId?: string;
    }
}
