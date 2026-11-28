import status from "http-status";
import AppError from "../../errorHelpers/AppError";
import { IRequestUser } from "../../interfaces/requestUser.interface";
import { prisma } from "../../lib/prisma";
import { tenantUtils } from "../../utils/tenant";
import { ICreateHotspotPayload, IUpdateHotspotPayload } from "./hotspot.interface";

const hotspotInclude = {
    branch: { select: { id: true, name: true, timeZone: true } },
}

const assertBranch = async (branchId: string, companyId: string) => {
    const branch = await prisma.branch.findFirst({ where: { id: branchId, companyId, isDeleted: false } });

    if (!branch) {
        throw new AppError(status.NOT_FOUND, "Branch not found");
    }
}

const createHotspot = async (payload: ICreateHotspotPayload, user: IRequestUser) => {
    const { companyId: payloadCompanyId, ...data } = payload;
    const companyId = tenantUtils.resolveCompanyId(user, payloadCompanyId);

    await assertBranch(data.branchId, companyId);

    return prisma.hotspot.create({
        data: { ...data, companyId },
        include: hotspotInclude,
    })
}

const getAllHotspots = async (user: IRequestUser, query: { companyId?: string; branchId?: string }) => {
    return prisma.hotspot.findMany({
        where: {
            ...tenantUtils.companyScope(user, query.companyId),
            ...(query.branchId && { branchId: query.branchId }),
            isDeleted: false,
        },
        include: hotspotInclude,
        orderBy: { name: "asc" },
    })
}

const getHotspotById = async (id: string, user: IRequestUser) => {
    const hotspot = await prisma.hotspot.findFirst({
        where: { id, ...tenantUtils.companyScope(user), isDeleted: false },
        include: hotspotInclude,
    })

    if (!hotspot) {
        throw new AppError(status.NOT_FOUND, "Hotspot not found");
    }

    return hotspot;
}

const updateHotspot = async (id: string, payload: IUpdateHotspotPayload, user: IRequestUser) => {
    const hotspot = await getHotspotById(id, user);

    if (payload.branchId) {
        await assertBranch(payload.branchId, hotspot.companyId);
    }

    return prisma.hotspot.update({
        where: { id },
        data: payload,
        include: hotspotInclude,
    })
}

const deleteHotspot = async (id: string, user: IRequestUser) => {
    await getHotspotById(id, user);

    return prisma.hotspot.update({
        where: { id },
        data: { isDeleted: true, deletedAt: new Date(), isActive: false },
    })
}

export const HotspotService = {
    createHotspot,
    getAllHotspots,
    getHotspotById,
    updateHotspot,
    deleteHotspot,
}
