import { Request, Response } from "express";
import status from "http-status";
import { catchAsync } from "../../shared/catchAsync";
import { sendResponse } from "../../shared/sendResponse";
import { paginationUtils } from "../../utils/pagination";
import { employeeFilterableFields, paginationFields } from "./employee.constant";
import { IEmployeeFilters } from "./employee.interface";
import { EmployeeService } from "./employee.service";

// GET /employees?searchTerm=&departmentId=&jobStatus=&page=1&limit=10&sortBy=joinDate&sortOrder=asc
const getAllEmployees = catchAsync(
    async (req: Request, res: Response) => {
        const query = req.query as Record<string, unknown>;
        const filters = paginationUtils.pick(query, [...employeeFilterableFields]) as IEmployeeFilters;
        const options = paginationUtils.pick(query, [...paginationFields]);

        const result = await EmployeeService.getAllEmployees(req.user, filters, options, query.view === "lookup");

        sendResponse(res, {
            httpStatusCode: status.OK,
            success: true,
            message: "Employees fetched successfully",
            meta: result.meta,
            data: result.data,
        })
    }
)

const getEmployeeById = catchAsync(
    async (req: Request, res: Response) => {
        const result = await EmployeeService.getEmployeeById(req.params.id as string, req.user);

        sendResponse(res, {
            httpStatusCode: status.OK,
            success: true,
            message: "Employee fetched successfully",
            data: result,
        })
    }
)

const updateEmployee = catchAsync(
    async (req: Request, res: Response) => {
        const result = await EmployeeService.updateEmployee(req.params.id as string, req.body, req.user);

        sendResponse(res, {
            httpStatusCode: status.OK,
            success: true,
            message: "Employee updated successfully",
            data: result,
        })
    }
)

const deleteEmployee = catchAsync(
    async (req: Request, res: Response) => {
        const result = await EmployeeService.deleteEmployee(req.params.id as string, req.user);

        sendResponse(res, {
            httpStatusCode: status.OK,
            success: true,
            message: "Employee deleted successfully",
            data: result,
        })
    }
)

export const EmployeeController = {
    getAllEmployees,
    getEmployeeById,
    updateEmployee,
    deleteEmployee,
};
