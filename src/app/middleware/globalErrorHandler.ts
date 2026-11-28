/* eslint-disable @typescript-eslint/no-unused-vars */
import { NextFunction, Request, Response } from "express";
import status from "http-status";
import { APIError } from "better-auth/api";
import z from "zod";
import { Prisma } from "../../generated/prisma/client";
import { envVars } from "../config/env";
import AppError from "../errorHelpers/AppError";
import { handleZodError } from "../errorHelpers/handleZodError";
import { TErrorResponse, TErrorSources } from "../interfaces/error.interface";



// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const globalErrorHandler = (err: any, req: Request, res: Response, next: NextFunction) => {
    if (envVars.NODE_ENV === 'development') {
        console.log("Error from Global Error Handler", err);
    }

    let errorSources: TErrorSources[] = []
    let statusCode: number = status.INTERNAL_SERVER_ERROR;
    let message: string = 'Internal Server Error';
    let stack: string | undefined = undefined;

    //Zod Error Patttern
    /*
     error.issues; 
    /* [
      {
        expected: 'string',
        code: 'invalid_type',
        path: [ 'username' , 'password' ], => username password
        message: 'Invalid input: expected string'
      },
      {
        expected: 'number',
        code: 'invalid_type',
        path: [ 'xp' ],
        message: 'Invalid input: expected number'
      }
    ] 
    */

    if (err instanceof z.ZodError) {
        const simplifiedError = handleZodError(err);
        statusCode = simplifiedError.statusCode as number
        message = simplifiedError.message
        errorSources = [...simplifiedError.errorSources]
        stack = err.stack;

    } else if (err instanceof AppError) {
        statusCode = err.statusCode;
        message = err.message;
        stack = err.stack;
        errorSources = [
            {
                path: '',
                message: err.message
            }
        ]
    } else if (err instanceof APIError) {
        // better-auth (wrong password, user exists, ...)
        statusCode = typeof err.statusCode === "number" ? err.statusCode : status.BAD_REQUEST;
        message = err.body?.message || err.message || "Authentication error";
        stack = err.stack;
        errorSources = [{ path: '', message }]
    } else if (err instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2025", "P2003"].includes(err.code)) {
        stack = err.stack;

        if (err.code === "P2002") {
            const target = (err.meta?.target as string[] | string | undefined) ?? [];
            const fields = Array.isArray(target) ? target.join(", ") : String(target);
            statusCode = status.CONFLICT;
            message = fields ? `Duplicate value for ${fields}` : "Duplicate value";
        } else if (err.code === "P2025") {
            statusCode = status.NOT_FOUND;
            message = "Record not found";
        } else {
            // P2003
            statusCode = status.BAD_REQUEST;
            message = "Related record does not exist";
        }

        errorSources = [{ path: '', message }]
    }
    else if (err instanceof Error) {
        statusCode = status.INTERNAL_SERVER_ERROR;
        // don't leak internals in production
        message = envVars.NODE_ENV === 'development' ? err.message : 'Internal Server Error';
        stack = err.stack;
        errorSources = [
            {
                path: '',
                message
            }
        ]
    }


    const errorResponse: TErrorResponse = {
        success: false,
        message: message,
        errorSources,
        error: envVars.NODE_ENV === 'development' ? err : undefined,
        stack: envVars.NODE_ENV === 'development' ? stack : undefined,
    }

    res.status(statusCode).json(errorResponse);
}