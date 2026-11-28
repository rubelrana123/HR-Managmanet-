import { Response } from "express";

export interface IResponseMeta {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
}

interface IResponseData<T> {
    httpStatusCode: number;
    success: boolean;
    message: string;
    meta?: IResponseMeta;
    data?: T;
}


export const sendResponse = <T>(res: Response, responseData: IResponseData<T>) => {
    const { httpStatusCode, success, message, meta, data } = responseData;

    res.status(httpStatusCode).json({
        success,
        message,
        meta,
        data
    });
}
