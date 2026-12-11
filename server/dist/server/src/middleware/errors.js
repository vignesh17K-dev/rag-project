export class HttpError extends Error {
    status;
    details;
    constructor(status, message, details) {
        super(message);
        this.name = "HttpError";
        this.status = status;
        this.details = details;
    }
}
export function errorHandler(err, _req, res) {
    if (err instanceof HttpError) {
        res.status(err.status).json({ error: err.message, details: err.details });
        return;
    }
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
}
