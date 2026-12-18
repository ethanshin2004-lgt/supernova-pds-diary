export function success(res, data, status = 200) {
    res.setHeader("Cache-Control", "no-store");

    return res.status(status).json({
        ok: true,
        data
    });
}

export function failure(res, status, code, message) {
    res.setHeader("Cache-Control", "no-store");

    return res.status(status).json({
        ok: false,
        error: {
            code,
            message
        }
    });
}

export function methodNotAllowed(res, methods) {
    res.setHeader("Allow", methods.join(", "));

    return failure(
        res,
        405,
        "METHOD_NOT_ALLOWED",
        "Unsupported request method"
    );
}

export function serverError(res, error) {
    console.error("API error:", error?.name ?? "Error");

    return failure(
        res,
        500,
        "INTERNAL_ERROR",
        "An internal server error occurred"
    );
}
