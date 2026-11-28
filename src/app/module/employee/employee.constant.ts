// query keys accepted by GET /employees
export const employeeFilterableFields = [
    "searchTerm",
    "companyId",
    "branchId",
    "departmentId",
    "designationId",
    "supervisorId",
    "jobStatus",
    "gender",
] as const;

export const employeeSearchableFields = [
    "employeeCode",
    "firstName",
    "lastName",
    "email",
    "mobileNumber",
] as const;

export const employeeSortableFields = [
    "createdAt",
    "joinDate",
    "employeeCode",
    "firstName",
] as const;

export const paginationFields = ["page", "limit", "sortBy", "sortOrder"] as const;
