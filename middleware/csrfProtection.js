const crypto = require("crypto");


// GENERATE CSRF TOKEN

function generateCsrfToken(req, res, next) {

    if (!req.session.csrfToken) {

        req.session.csrfToken = crypto
            .randomBytes(32)
            .toString("hex");

    }

    res.locals.csrfToken = req.session.csrfToken;

    next();

}


// VERIFY CSRF TOKEN

function verifyCsrfToken(req, res, next) {

    const safeMethods = ["GET", "HEAD", "OPTIONS"];

    if (safeMethods.includes(req.method)) {
        return next();
    }

    const submittedToken =
        req.body?._csrf ||
        req.headers["x-csrf-token"];

    const sessionToken = req.session.csrfToken;


    // CHECK WHETHER TOKENS EXIST

    if (
        typeof submittedToken !== "string" ||
        typeof sessionToken !== "string"
    ) {

        return res.status(403).send(
            "Invalid security token. Please refresh the page."
        );

    }


    // CONVERT TOKENS INTO BUFFERS

    const submittedBuffer = Buffer.from(submittedToken);
    const sessionBuffer = Buffer.from(sessionToken);


    // VERIFY TOKEN SECURELY

    if (
        submittedBuffer.length !== sessionBuffer.length ||
        !crypto.timingSafeEqual(
            submittedBuffer,
            sessionBuffer
        )
    ) {

        return res.status(403).send(
            "Invalid security token. Please refresh the page."
        );

    }

    next();

}


module.exports = {

    generateCsrfToken,

    verifyCsrfToken

};