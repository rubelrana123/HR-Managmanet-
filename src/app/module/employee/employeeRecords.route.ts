import { Router, type Request, type Response } from "express";
import z from "zod";
import AppError from "../../errorHelpers/AppError";
import { prisma } from "../../lib/prisma";
import { checkPermission } from "../../middleware/checkAuth";
import { catchAsync } from "../../shared/catchAsync";
import { sendResponse } from "../../shared/sendResponse";
import { zDateString } from "../../shared/zodHelpers";
import { tenantUtils } from "../../utils/tenant";
import { lockEmployee, scheduleChange, scheduleSchema } from "./employmentHistory";

const router = Router({ mergeParams: true });
const text = z.string().trim().min(1).max(160);
const family = z.strictObject({
    name: text, relationship: text, phone: text.nullable().optional(),
    birthDate: zDateString().transform(value => new Date(value)).nullable().optional(),
    occupation: text.nullable().optional(), nomineePercent: z.number().min(0).max(100).nullable().optional(),
});
const education = z.strictObject({
    qualification: text, institution: text, graduationYear: z.number().int().min(1900).max(2200).nullable().optional(),
    studyGroup: text.nullable().optional(), result: text.nullable().optional(),
});
const parent = (req: Request) => ({ id: String(req.params.id), ...tenantUtils.companyScope(req.user), isDeleted: false });
function reply(res: Response, data: unknown, created = false) {
    sendResponse(res, { success: true, httpStatusCode: created ? 201 : 200, message: "Employee record saved", data });
}

router.get("/family", checkPermission("employees.read"), catchAsync(async (req, res) => {
    const row = await prisma.employee.findFirstOrThrow({ where: parent(req), select: { familyMembers: { orderBy: { id: "asc" } } } });
    res.json({ success: true, message: "Employee records fetched", data: row.familyMembers });
}));
router.post("/family", checkPermission("employees.write"), catchAsync(async (req, res) => {
    const data = family.parse(req.body);
    // A nested write checks the active parent and its tenant in the same operation.
    const row = await prisma.employeeFamilyMember.create({ data: { ...data, employee: { connect: parent(req) } } });
    reply(res, row, true);
}));
router.patch("/family/:recordId", checkPermission("employees.write"), catchAsync(async (req, res) => {
    const data = family.partial().parse(req.body);
    const row = await prisma.employeeFamilyMember.update({ where: { id: String(req.params.recordId), employee: parent(req) }, data });
    reply(res, row);
}));
router.delete("/family/:recordId", checkPermission("employees.write"), catchAsync(async (req, res) => {
    const row = await prisma.employeeFamilyMember.delete({ where: { id: String(req.params.recordId), employee: parent(req) }, select: { id: true } });
    reply(res, row);
}));

router.get("/education", checkPermission("employees.read"), catchAsync(async (req, res) => {
    const row = await prisma.employee.findFirstOrThrow({ where: parent(req), select: { educationRecords: { orderBy: { id: "asc" } } } });
    res.json({ success: true, message: "Employee records fetched", data: row.educationRecords });
}));
router.post("/education", checkPermission("employees.write"), catchAsync(async (req, res) => {
    const data = education.parse(req.body);
    // A nested write checks the active parent and its tenant in the same operation.
    const row = await prisma.employeeEducation.create({ data: { ...data, employee: { connect: parent(req) } } });
    reply(res, row, true);
}));
router.patch("/education/:recordId", checkPermission("employees.write"), catchAsync(async (req, res) => {
    const data = education.partial().parse(req.body);
    const row = await prisma.employeeEducation.update({ where: { id: String(req.params.recordId), employee: parent(req) }, data });
    reply(res, row);
}));
router.delete("/education/:recordId", checkPermission("employees.write"), catchAsync(async (req, res) => {
    const row = await prisma.employeeEducation.delete({ where: { id: String(req.params.recordId), employee: parent(req) }, select: { id: true } });
    reply(res, row);
}));

router.post("/changes", checkPermission("employees.write"), catchAsync(async (req, res) => {
    reply(res, await scheduleChange(String(req.params.id), scheduleSchema.parse(req.body), req.user), true);
}));
router.delete("/changes/:recordId", checkPermission("employees.write"), catchAsync(async (req, res) => {
    const result = await prisma.$transaction(async tx => {
        await tx.employee.findFirstOrThrow({ where: parent(req), select: { id: true } });
        await lockEmployee(tx, String(req.params.id));
        return tx.employeeEmploymentChange.updateMany({
            where: { id: String(req.params.recordId), employee: parent(req), state: "PENDING" },
            data: { state: "CANCELLED" },
        });
    });
    if (!result.count) throw new AppError(404, "Pending employment change not found");
    reply(res, { cancelled: true });
}));
export const EmployeeRecordsRoutes = router;
