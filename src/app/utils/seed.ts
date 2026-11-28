import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { Gender, Role } from "../../generated/prisma/enums";
import { envVars } from "../config/env";
import { auth } from "../lib/auth";
import { prisma } from "../lib/prisma";

/**
 * Creates the platform SUPER_ADMIN once, if SUPER_ADMIN_EMAIL / SUPER_ADMIN_PASSWORD are set.
 * Every other account is created through the API (super admin → company admin → employees).
 */
export const seedSuperAdmin = async () => {
    const { SUPER_ADMIN_EMAIL, SUPER_ADMIN_PASSWORD, SUPER_ADMIN_NAME } = envVars;

    if (!SUPER_ADMIN_EMAIL || !SUPER_ADMIN_PASSWORD) {
        return;
    }

    const existing = await prisma.user.findUnique({
        where: { email: SUPER_ADMIN_EMAIL }
    })

    if (existing) {
        return;
    }

    const name = SUPER_ADMIN_NAME || "Super Admin";

    const userData = await auth.api.signUpEmail({
        body: {
            name,
            email: SUPER_ADMIN_EMAIL,
            password: SUPER_ADMIN_PASSWORD,
        }
    })

    try {
        await prisma.$transaction(async (tx) => {
            await tx.user.update({
                where: { id: userData.user.id },
                data: {
                    role: Role.SUPER_ADMIN,
                    emailVerified: true,
                }
            })

            await tx.admin.create({
                data: {
                    userId: userData.user.id,
                    name,
                    email: SUPER_ADMIN_EMAIL,
                }
            })
        })

        console.log(`Super admin seeded: ${SUPER_ADMIN_EMAIL}`);
    } catch (error) {
        await prisma.user.delete({ where: { id: userData.user.id } });
        throw error;
    }
}

const DEFAULT_COMPANY = { name: "RootTOP", subDomain: "roottop" };

/**
 * Creates a default EMPLOYEE login (and the RootTOP company it belongs to) once,
 * if DEFAULT_EMPLOYEE_EMAIL / DEFAULT_EMPLOYEE_PASSWORD are set.
 * Writes the user + credential account directly so a short dev password (below
 * PASSWORD_MIN_LENGTH) is accepted — sign-in itself does not enforce the minimum.
 */
export const seedDefaultEmployee = async () => {
    const { DEFAULT_EMPLOYEE_EMAIL, DEFAULT_EMPLOYEE_PASSWORD, DEFAULT_EMPLOYEE_NAME } = envVars;

    if (!DEFAULT_EMPLOYEE_EMAIL || !DEFAULT_EMPLOYEE_PASSWORD) {
        return;
    }

    const existing = await prisma.user.findUnique({
        where: { email: DEFAULT_EMPLOYEE_EMAIL }
    })

    if (existing) {
        return;
    }

    const name = DEFAULT_EMPLOYEE_NAME || "Default Employee";
    const [firstName, ...rest] = name.split(" ");
    const hashedPassword = await hashPassword(DEFAULT_EMPLOYEE_PASSWORD);

    await prisma.$transaction(async (tx) => {
        const company = await tx.company.upsert({
            where: { subDomain: DEFAULT_COMPANY.subDomain },
            update: {},
            create: DEFAULT_COMPANY,
        })

        const user = await tx.user.create({
            data: {
                id: randomUUID(),
                name,
                email: DEFAULT_EMPLOYEE_EMAIL,
                emailVerified: true,
                role: Role.EMPLOYEE,
                companyId: company.id,
            }
        })

        await tx.account.create({
            data: {
                id: randomUUID(),
                accountId: user.id,
                providerId: "credential",
                userId: user.id,
                password: hashedPassword,
            }
        })

        const employeeCount = await tx.employee.count({ where: { companyId: company.id } });

        await tx.employee.create({
            data: {
                userId: user.id,
                companyId: company.id,
                employeeCode: `RT-${String(employeeCount + 1).padStart(4, "0")}`,
                firstName,
                lastName: rest.join(" ") || null,
                email: DEFAULT_EMPLOYEE_EMAIL,
                gender: Gender.MALE,
                joinDate: new Date(),
            }
        })
    })

    console.log(`Default employee seeded: ${DEFAULT_EMPLOYEE_EMAIL}`);
}
