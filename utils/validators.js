// VALIDATE POSITIVE INTEGER

function isValidId(value) {

    if (
        typeof value !== "string" &&
        typeof value !== "number"
    ) {
        return false;
    }

    if (!/^[0-9]+$/.test(String(value))) {
        return false;
    }

    const id = Number(value);

    return Number.isSafeInteger(id) && id > 0;

}


// VALIDATE TEXT

function isValidText(value, min = 1, max = 100) {

    return (
        typeof value === "string" &&
        value.trim().length >= min &&
        value.trim().length <= max
    );

}


// VALIDATE EMAIL

function isValidEmail(email) {

    if (typeof email !== "string") {
        return false;
    }

    const cleanEmail = email.trim();

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    return (
        cleanEmail.length <= 100 &&
        emailRegex.test(cleanEmail)
    );

}


// VALIDATE PASSWORD

function isValidPassword(password) {

    return (
        typeof password === "string" &&
        password.length >= 8 &&
        Buffer.byteLength(password, "utf8") <= 72
    );

}


// VALIDATE SERVICE TIME

function isValidServiceTime(value) {

    return (
        isValidId(value) &&
        Number(value) <= 1440
    );

}


// EXPORT FUNCTIONS

module.exports = {

    isValidId,
    isValidText,
    isValidEmail,
    isValidPassword,
    isValidServiceTime

};