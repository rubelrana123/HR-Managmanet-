export interface IPaginationOptions {
    page?: string | number;
    limit?: string | number;
    sortBy?: string;
    sortOrder?: string;
}

export interface IPaginationResult {
    page: number;
    limit: number;
    skip: number;
    sortBy: string;
    sortOrder: "asc" | "desc";
}

const calculatePagination = (options: IPaginationOptions): IPaginationResult => {
    const page = Math.max(Number(options.page) || 1, 1);
    const limit = Math.min(Math.max(Number(options.limit) || 10, 1), 100);
    const skip = (page - 1) * limit;

    const sortBy = options.sortBy || "createdAt";
    const sortOrder = options.sortOrder === "asc" ? "asc" : "desc";

    return { page, limit, skip, sortBy, sortOrder };
}

// pick only allowed keys from req.query
const pick = <T extends Record<string, unknown>, K extends keyof T>(obj: T, keys: K[]): Partial<T> => {
    const finalObj: Partial<T> = {};

    for (const key of keys) {
        if (obj && Object.hasOwnProperty.call(obj, key) && obj[key] !== undefined && obj[key] !== "") {
            finalObj[key] = obj[key];
        }
    }

    return finalObj;
}

export const paginationUtils = {
    calculatePagination,
    pick,
}
