import { HttpError } from "./errors.js";
export function assertTrustedOrigin(allowedOrigin) {
    return (req, _res, next) => {
        const origin = req.headers.origin;
        if (!origin || origin === allowedOrigin) {
            next();
            return;
        }
        next(new HttpError(403, "Forbidden"));
    };
}
