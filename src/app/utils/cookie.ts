import { CookieOptions, Request, Response } from "express";

export const SESSION_COOKIE = "better-auth.session_token";
export const SESSION_HEADER = "x-session-token";

const setCookie = (res: Response, key: string, value: string, options: CookieOptions) => {
    res.cookie(key, value, options);
}

const getCookie = (req: Request, key: string) => {
    return req.cookies?.[key];
}

const clearCookie = (res: Response, key: string, options: CookieOptions) => {
    res.clearCookie(key, options);
}

const getHeader = (req: Request, key: string): string | undefined => {
    const value = req.headers[key];
    return (Array.isArray(value) ? value[0] : value) || undefined;
}

/**
 * Tokens of the current request. Web: cookies. Mobile: headers
 *   Authorization: Bearer <accessToken>
 *   x-session-token: <session token>
 *   (refresh token in the body as `refreshToken`)
 */
const getRequestTokens = (req: Request) => {
    const authorization = getHeader(req, "authorization");
    const bearer = authorization?.toLowerCase().startsWith("bearer ")
        ? authorization.slice(7).trim() || undefined
        : undefined;

    return {
        accessToken: (getCookie(req, "accessToken") as string | undefined) || bearer,
        sessionToken: (getCookie(req, SESSION_COOKIE) as string | undefined) || getHeader(req, SESSION_HEADER),
        refreshToken: (getCookie(req, "refreshToken") as string | undefined)
            || (typeof req.body?.refreshToken === "string" ? req.body.refreshToken : undefined),
    };
}

export const CookieUtils = {
    setCookie,
    getCookie,
    clearCookie,
    getRequestTokens,
}
