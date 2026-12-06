import { Request, Response } from "express";
import status from "http-status";
import { catchAsync } from "../../shared/catchAsync";
import { sendResponse } from "../../shared/sendResponse";
import { CompanyService } from "./company.service";

const createCompany = catchAsync(
    async (req: Request, res: Response) => {
        const result = await CompanyService.createCompany(req.body);

        sendResponse(res, {
            httpStatusCode: status.CREATED,
            success: true,
            message: "Company created successfully",
            data: result,
        })
    }
)

const getAllCompanies = catchAsync(
    async (req: Request, res: Response) => {
        const result = await CompanyService.getAllCompanies();

        sendResponse(res, {
            httpStatusCode: status.OK,
            success: true,
            message: "Companies fetched successfully",
            data: result,
        })
    }
)

const getCompanyById = catchAsync(
    async (req: Request, res: Response) => {
        const result = await CompanyService.getCompanyById(req.params.id as string, req.user);

        sendResponse(res, {
            httpStatusCode: status.OK,
            success: true,
            message: "Company fetched successfully",
            data: result,
        })
    }
)

const updateCompany = catchAsync(
    async (req: Request, res: Response) => {
        const result = await CompanyService.updateCompany(req.params.id as string, req.body, req.user);

        sendResponse(res, {
            httpStatusCode: status.OK,
            success: true,
            message: "Company updated successfully",
            data: result,
        })
    }
)

const deleteCompany = catchAsync(
    async (req: Request, res: Response) => {
        const result = await CompanyService.deleteCompany(req.params.id as string, req.user);

        sendResponse(res, {
            httpStatusCode: status.OK,
            success: true,
            message: "Company deleted successfully",
            data: result,
        })
    }
)

// raw image bytes (not the JSON envelope), for <img> and PDF letterheads
const getCompanyLogo = catchAsync(
    async (req: Request, res: Response) => {
        const { contentType, bytes } = await CompanyService.getCompanyLogo(req.params.id as string, req.user);

        res.setHeader("Content-Type", contentType);
        res.setHeader("Cache-Control", "private, max-age=3600");
        res.status(status.OK).send(bytes);
    }
)

export const CompanyController = {
    createCompany,
    getAllCompanies,
    getCompanyById,
    updateCompany,
    deleteCompany,
    getCompanyLogo,
}
