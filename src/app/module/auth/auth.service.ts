import status from "http-status";
import { JwtPayload } from "jsonwebtoken";
import { Role, UserStatus } from "../../../generated/prisma/enums";
import { envVars } from "../../config/env";
import AppError from "../../errorHelpers/AppError";
import { IRequestUser } from "../../interfaces/requestUser.interface";
import { auth } from "../../lib/auth";
import { prisma } from "../../lib/prisma";
import { effectiveGrants } from "../../utils/permissions";
import { dateTimeUtils } from "../../utils/dateTime";
import { jwtUtils } from "../../utils/jwt";
import { tokenUtils } from "../../utils/token";
import { IChangePasswordPayload, ILoginUserPayload } from "./auth.interface";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const buildTokenPayload = (user: Record<string, any>): JwtPayload => ({
    userId: user.id ?? user.userId,
    role: user.role,
    name: user.name,
    email: user.email,
    companyId: user.companyId ?? null,
    status: user.status,
    isDeleted: user.isDeleted,
    emailVerified: user.emailVerified,
})

const generateTokens = (payload: JwtPayload) => ({
    accessToken: tokenUtils.getAccessToken(payload),
    refreshToken: tokenUtils.getRefreshToken(payload),
})

const assertUserIsActive = (user: { status: string; isDeleted: boolean }) => {
    if (user.status === UserStatus.BLOCKED) {
        throw new AppError(status.FORBIDDEN, "User is blocked");
    }

    if (user.isDeleted || user.status === UserStatus.DELETED) {
        throw new AppError(status.NOT_FOUND, "User is deleted");
    }
}

// company must exist and its service must not have expired (super admin has no company)
const assertCompanyIsActive = (user: { role: string; company: { isDeleted: boolean; serviceExpiryDate: Date | null } | null }) => {
    if (user.role === Role.SUPER_ADMIN) return;

    if (!user.company || user.company.isDeleted) {
        throw new AppError(status.FORBIDDEN, "Your company account is not active");
    }

    if (user.company.serviceExpiryDate && user.company.serviceExpiryDate < new Date()) {
        throw new AppError(status.FORBIDDEN, "Your company's service has expired. Please contact support.");
    }
}

const loginUser = async (payload: ILoginUserPayload) => {
    const { email, password } = payload;

    // check before signing in so no session is created for blocked / deleted users
    const existingUser = await prisma.user.findUnique({
        where: { email },
        include: { company: { select: { isDeleted: true, serviceExpiryDate: true } } },
    })

    if (!existingUser) {
        throw new AppError(status.UNAUTHORIZED, "Invalid email or password");
    }

    assertUserIsActive(existingUser);
    assertCompanyIsActive(existingUser);

    const data = await auth.api.signInEmail({
        body: {
            email,
            password,
        }
    })

    assertUserIsActive(data.user);

    return {
        ...data,
        ...generateTokens(buildTokenPayload(data.user)),
    };
}

const getMe = async (user: IRequestUser) => {
    const isUserExists = await prisma.user.findUnique({
        where: {
            id: user.userId,
        },
        include: {
            company: true,
            admin: true,
            employee: {
                include: {
                    branch: true,
                    department: true,
                    designation: true,
                    supervisor: {
                        select: { id: true, employeeCode: true, firstName: true, lastName: true, email: true }
                    },
                    // > 0 = supervisor: the app shows the approvals inbox
                    _count: { select: { subordinates: { where: { isDeleted: false } } } },
                }
            },
        }
    })

    if (!isUserExists) {
        throw new AppError(status.NOT_FOUND, "User not found");
    }

    // the clock the app shows: the employee's branch zone, else the company's
    const officeTimeZone = dateTimeUtils.resolveTimeZone(isUserExists.employee?.branch?.timeZone, isUserExists.company?.timeZone);

    const { permissionGrants: _grants, accessVersion: _version, ...profile } = isUserExists;
    void _grants;
    void _version;
    return { ...profile, officeTimeZone, permissions: effectiveGrants(user), isSupervisor: user.isSupervisor ?? false };
}

const getNewToken = async (refreshToken: string | undefined, sessionToken: string | undefined) => {
    if (!refreshToken) {
        throw new AppError(status.UNAUTHORIZED, "Refresh token is missing");
    }

    if (!sessionToken) {
        throw new AppError(status.UNAUTHORIZED, "Session token is missing");
    }

    const isSessionTokenExists = await prisma.session.findUnique({
        where: {
            token: sessionToken,
        },
        include: {
            user: {
                include: { company: { select: { isDeleted: true, serviceExpiryDate: true } } },
            },
        }
    })

    if (!isSessionTokenExists || isSessionTokenExists.expiresAt <= new Date()) {
        throw new AppError(status.UNAUTHORIZED, "Session is invalid or expired. Please log in again.");
    }

    const verifiedRefreshToken = jwtUtils.verifyToken(refreshToken, envVars.REFRESH_TOKEN_SECRET)

    if (!verifiedRefreshToken.success) {
        throw new AppError(status.UNAUTHORIZED, "Invalid refresh token");
    }

    if (verifiedRefreshToken.data!.userId !== isSessionTokenExists.userId) {
        throw new AppError(status.UNAUTHORIZED, "Refresh token does not match the session");
    }

    const sessionUser = isSessionTokenExists.user;

    if (sessionUser.isDeleted || sessionUser.status !== UserStatus.ACTIVE) {
        throw new AppError(status.UNAUTHORIZED, "User is not active");
    }

    assertCompanyIsActive(sessionUser);

    // build from the DB user (not the old token) so role / company changes take effect
    const { accessToken, refreshToken: newRefreshToken } = generateTokens(buildTokenPayload(sessionUser));

    const { token } = await prisma.session.update({
        where: {
            token: sessionToken
        },
        data: {
            expiresAt: new Date(Date.now() + 60 * 60 * 24 * 1000), // 1 day
        }
    })

    return {
        accessToken,
        refreshToken: newRefreshToken,
        sessionToken: token,
    }
}

const changePassword = async (payload: IChangePasswordPayload, sessionToken: string) => {
    const session = await auth.api.getSession({
        headers: new Headers({
            Authorization: `Bearer ${sessionToken}`
        })
    })

    if (!session) {
        throw new AppError(status.UNAUTHORIZED, "Invalid session token");
    }

    const { currentPassword, newPassword } = payload;

    const result = await auth.api.changePassword({
        body: {
            currentPassword,
            newPassword,
            revokeOtherSessions: true,
        },
        headers: new Headers({
            Authorization: `Bearer ${sessionToken}`
        })
    })

    if (session.user.needPasswordChange) {
        await prisma.user.update({
            where: {
                id: session.user.id,
            },
            data: {
                needPasswordChange: false,
            }
        })
    }

    return {
        ...result,
        ...generateTokens(buildTokenPayload(session.user)),
    }
}

const logoutUser = async (sessionToken: string) => {
    const result = await auth.api.signOut({
        headers: new Headers({
            Authorization: `Bearer ${sessionToken}`
        })
    })

    return result;
}

export const AuthService = {
    loginUser,
    getMe,
    getNewToken,
    changePassword,
    logoutUser,
};
