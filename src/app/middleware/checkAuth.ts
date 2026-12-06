/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextFunction, Request, Response } from "express";
import status from "http-status";
import { Role, UserStatus } from "../../generated/prisma/enums";
import { envVars } from "../config/env";
import AppError from "../errorHelpers/AppError";
import { prisma } from "../lib/prisma";
import { CookieUtils } from "../utils/cookie";
import { permissionScope, readGrants, type Permission } from "../utils/permissions";
import { jwtUtils } from "../utils/jwt";

export const checkAuth = (...authRoles: Role[]) => async (req: Request, res: Response, next: NextFunction) => {
    try {
        // cookies (web) or Authorization / x-session-token headers (mobile)
        const { sessionToken, accessToken } = CookieUtils.getRequestTokens(req);

        //Session Token Verification

        if (!sessionToken) {
            throw new AppError(status.UNAUTHORIZED, 'Unauthorized access! No session token provided.');
        }

        const sessionExists = await prisma.session.findFirst({
            where: {
                token: sessionToken,
                expiresAt: {
                    gt: new Date(),
                }
            },
            include: {
                user: true,
            }
        })

        if (!sessionExists || !sessionExists.user) {
            throw new AppError(status.UNAUTHORIZED, 'Unauthorized access! Session is invalid or expired.');
        }

        const user = sessionExists.user;

        const now = new Date();
        const expiresAt = new Date(sessionExists.expiresAt)
        const createdAt = new Date(sessionExists.createdAt)

        const sessionLifeTime = expiresAt.getTime() - createdAt.getTime();
        const timeRemaining = expiresAt.getTime() - now.getTime();
        const percentRemaining = (timeRemaining / sessionLifeTime) * 100;

        if (percentRemaining < 20) {
            res.setHeader('X-Session-Refresh', 'true');
            res.setHeader('X-Session-Expires-At', expiresAt.toISOString());
            res.setHeader('X-Time-Remaining', timeRemaining.toString());
        }

        if (user.status === UserStatus.BLOCKED || user.status === UserStatus.DELETED) {
            throw new AppError(status.UNAUTHORIZED, 'Unauthorized access! User is not active.');
        }

        if (user.isDeleted) {
            throw new AppError(status.UNAUTHORIZED, 'Unauthorized access! User is deleted.');
        }

        if (authRoles.length > 0 && !authRoles.includes(user.role)) {
            throw new AppError(status.FORBIDDEN, 'Forbidden access! You do not have permission to access this resource.');
        }

        //Access Token Verification
        if (!accessToken) {
            throw new AppError(status.UNAUTHORIZED, 'Unauthorized access! No access token provided.');
        }

        const verifiedToken = jwtUtils.verifyToken(accessToken, envVars.ACCESS_TOKEN_SECRET);

        if (!verifiedToken.success) {
            throw new AppError(status.UNAUTHORIZED, 'Unauthorized access! Invalid access token.');
        }

        // both tokens must belong to the same user
        if (verifiedToken.data!.userId !== user.id) {
            throw new AppError(status.UNAUTHORIZED, 'Unauthorized access! Token does not match the session.');
        }

        const isSupervisor = user.role === Role.EMPLOYEE && !!user.companyId && !!await prisma.employee.findFirst({
            where: { userId: user.id, companyId: user.companyId, isDeleted: false,
                subordinates: { some: { companyId: user.companyId, isDeleted: false } } },
            select: { id: true },
        });
        req.user = {
            userId: user.id,
            role: user.role,
            email: user.email,
            companyId: user.companyId,
            grants: readGrants(user.permissionGrants),
            isSupervisor,
        }

        next()
    } catch (error: any) {
        next(error);
    }
};

export const checkPermission = (permission: Permission, lookupPermissions: Permission[] = []) => [
    checkAuth(),
    (req: Request, _res: Response, next: NextFunction) => {
        const scopes = [permission, ...(req.query.view === "lookup" ? lookupPermissions : [])]
            .map(key => permissionScope(req.user, key));
        const scope = scopes.includes("COMPANY") ? "COMPANY" : scopes.find(value => value !== undefined);
        if (!scope) return next(new AppError(status.FORBIDDEN, "Permission required"));
        req.user.managementScope = scope;
        next();
    },
];
