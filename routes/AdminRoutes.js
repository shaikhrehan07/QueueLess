const express = require("express");
const bcrypt = require("bcrypt");
const queueDb = require("../config/queueDb").promise();

const requireAdmin = require("../middleware/authMiddleware");
const { adminLoginLimiter } = require("../middleware/rateLimiter");

const {
    isValidId,
    isValidText,
    isValidEmail,
    isValidServiceTime
} = require("../utils/validators");

const router = express.Router();


// =========================================
// HELPER FUNCTIONS
// =========================================

function validBusinessDetails(name, type, address) {
    return (
        isValidText(name, 1, 100) &&
        isValidText(type, 1, 100) &&
        isValidText(address, 1, 255)
    );
}

function validServiceDetails(name, time) {
    return (
        isValidText(name, 1, 200) &&
        isValidServiceTime(time)
    );
}

function validExpectedToken(value) {
    return value === "0" || value === 0 || isValidId(value);
}

function databaseError(res, err, message) {
    console.error(err);
    return res.status(500).send(message);
}

async function rollbackTransaction(connection) {
    if (connection) {
        try {
            await connection.rollback();
        } catch (err) {
            console.error("Rollback error:", err);
        }
    }
}


// =========================================
// ADMIN LOGIN PAGE
// =========================================

router.get("/login", (req, res) => {

    res.set("Cache-Control", "no-store");

    return res.render("login", {
        error: null
    });

});


// =========================================
// ADMIN LOGIN
// =========================================

router.post("/login", adminLoginLimiter, async (req, res) => {

    const { email, password } = req.body || {};

    function showError(message, status = 401) {
        return res.status(status).render("login", {
            error: message
        });
    }

    try {

        // VALIDATE LOGIN INPUT

        if (
            !isValidEmail(email) ||
            typeof password !== "string" ||
            !password ||
            Buffer.byteLength(password, "utf8") > 72
        ) {
            return showError("Invalid email or password.");
        }


        // FIND ADMIN

        const [results] = await queueDb.query(
            `SELECT id, name, email, password, role
             FROM user
             WHERE email = ?
             AND role = 'admin'`,
            [email.trim().toLowerCase()]
        );


        if (results.length === 0) {
            return showError("Invalid email or password.");
        }

        const user = results[0];


        // VERIFY PASSWORD

        const match = await bcrypt.compare(
            password,
            user.password
        );

        if (!match) {
            return showError("Invalid email or password.");
        }


        // CREATE SECURE SESSION

        req.session.regenerate((err) => {

            if (err) {
                console.error(err);

                return showError(
                    "Unable to create session. Please try again.",
                    500
                );
            }

            req.session.userId = user.id;
            req.session.name = user.name;
            req.session.email = user.email;
            req.session.role = user.role;


            // SAVE SESSION

            req.session.save((err) => {

                if (err) {
                    console.error(err);

                    return res.status(500).send(
                        "Unable to login. Please reopen the login page."
                    );
                }

                return res.redirect(303, "/admin/dashboard");

            });

        });

    } catch (err) {

        console.error("Admin login error:", err);

        return showError(
            "Something went wrong. Please try again.",
            500
        );

    }

});


// =========================================
// ADMIN DASHBOARD
// =========================================

router.get("/dashboard", requireAdmin, async (req, res) => {

    try {

        const sql = `
            SELECT
                queue.id AS queue_id,
                queue.current_token,
                queue.last_token,

                services.id AS service_id,
                services.name AS service_name,
                services.avg_time,

                businesses.name AS business_name,

                (
                    SELECT COUNT(*)
                    FROM tokens
                    WHERE tokens.queue_id = queue.id
                    AND tokens.status = 'waiting'
                ) AS waiting_count,

                (
                    SELECT COUNT(*)
                    FROM tokens
                    WHERE tokens.queue_id = queue.id
                    AND tokens.status = 'completed'
                ) AS completed_count,

                (
                    SELECT COUNT(*)
                    FROM tokens
                    WHERE tokens.queue_id = queue.id
                    AND tokens.status = 'skipped'
                ) AS skipped_count,

                (
                    SELECT token_number
                    FROM tokens
                    WHERE tokens.queue_id = queue.id
                    AND tokens.status = 'servicing'
                    ORDER BY token_number ASC
                    LIMIT 1
                ) AS serving_token

            FROM queue

            JOIN services
                ON queue.service_id = services.id

            JOIN businesses
                ON services.business_id = businesses.id
        `;

        const [queues] = await queueDb.query(sql);

        return res.render("admin/dashboard", {
            queues
        });

    } catch (err) {

        return databaseError(
            res,
            err,
            "Unable to load dashboard."
        );

    }

});


// =========================================
// ADD BUSINESS PAGE
// =========================================

router.get("/add-business", requireAdmin, (req, res) => {

    return res.render("admin/add-business");

});


// =========================================
// CREATE NEW BUSINESS
// =========================================

router.post("/add-business", requireAdmin, async (req, res) => {

    const {
        businessName,
        businessType,
        address,
        serviceName,
        avgTime
    } = req.body || {};


    // VALIDATE BUSINESS DETAILS

    if (!validBusinessDetails(
        businessName,
        businessType,
        address
    )) {
        return res.status(400).send(
            "Please enter valid business details."
        );
    }


    // PREPARE SERVICE ARRAYS

    const serviceNames = Array.isArray(serviceName)
        ? serviceName
        : [serviceName];

    const averageTimes = Array.isArray(avgTime)
        ? avgTime
        : [avgTime];


    if (
        serviceNames.length === 0 ||
        serviceNames.length !== averageTimes.length
    ) {
        return res.status(400).send(
            "Service information is incomplete."
        );
    }


    // VALIDATE ALL SERVICES

    for (let i = 0; i < serviceNames.length; i++) {

        if (!validServiceDetails(
            serviceNames[i],
            averageTimes[i]
        )) {
            return res.status(400).send(
                `Invalid details for service ${i + 1}.`
            );
        }

    }


    let connection;

    try {

        connection = await queueDb.getConnection();

        await connection.beginTransaction();


        // CREATE BUSINESS

        const [businessResult] = await connection.query(
            `INSERT INTO businesses
             (name, type, address)
             VALUES (?, ?, ?)`,
            [
                businessName.trim(),
                businessType.trim(),
                address.trim()
            ]
        );

        const businessId = businessResult.insertId;


        // CREATE SERVICES AND QUEUES

        for (let i = 0; i < serviceNames.length; i++) {

            const [serviceResult] = await connection.query(
                `INSERT INTO services
                 (business_id, name, avg_time)
                 VALUES (?, ?, ?)`,
                [
                    businessId,
                    serviceNames[i].trim(),
                    Number(averageTimes[i])
                ]
            );

            const serviceId = serviceResult.insertId;


            await connection.query(
                `INSERT INTO queue
                 (service_id, current_token, last_token)
                 VALUES (?, 0, 0)`,
                [serviceId]
            );

        }


        await connection.commit();

        console.log("Business created successfully.");

        return res.redirect(303, "/admin/dashboard");

    } catch (err) {

        await rollbackTransaction(connection);

        return databaseError(
            res,
            err,
            "Unable to create business."
        );

    } finally {

        if (connection) {
            connection.release();
        }

    }

});


// =========================================
// TOKEN HISTORY
// =========================================

router.get("/history/:queueId", requireAdmin, async (req, res) => {

    const queueId = req.params.queueId;

    if (!isValidId(queueId)) {
        return res.status(400).send("Invalid queue ID.");
    }

    try {

        const [queues] = await queueDb.query(
            "SELECT id FROM queue WHERE id = ?",
            [queueId]
        );

        if (queues.length === 0) {
            return res.status(404).send("Queue not found.");
        }


        const [tokens] = await queueDb.query(
            `SELECT token_number, status, created_at
             FROM tokens
             WHERE queue_id = ?
             ORDER BY token_number DESC`,
            [queueId]
        );

        return res.render("admin/history", {
            tokens,
            queueId
        });

    } catch (err) {

        return databaseError(
            res,
            err,
            "Unable to load token history."
        );

    }

});


// =========================================
// PROCESS NEXT OR SKIP TOKEN
// =========================================

async function processQueue(req, res, action) {

    const queueId = req.params.queueId;
    const expectedToken = req.body?.expectedToken;


    // VALIDATE REQUEST

    if (!isValidId(queueId)) {
        return res.status(400).send("Invalid queue ID.");
    }

    if (!validExpectedToken(expectedToken)) {
        return res.status(400).send("Invalid expected token.");
    }


    let connection;

    try {

        connection = await queueDb.getConnection();

        await connection.beginTransaction();


        // LOCK QUEUE

        const [queues] = await connection.query(
            `SELECT *
             FROM queue
             WHERE id = ?
             FOR UPDATE`,
            [queueId]
        );

        if (queues.length === 0) {

            await connection.rollback();

            return res.status(404).send("Queue not found.");

        }


        // FIND CURRENT SERVICING TOKEN

        const [activeTokens] = await connection.query(
            `SELECT id, token_number
             FROM tokens
             WHERE queue_id = ?
             AND status = 'servicing'
             FOR UPDATE`,
            [queueId]
        );


        // CHECK QUEUE CONSISTENCY

        if (activeTokens.length > 1) {

            await connection.rollback();

            return res.status(409).send(
                "Queue contains multiple servicing tokens."
            );

        }


        const actualToken = activeTokens.length > 0
            ? Number(activeTokens[0].token_number)
            : 0;


        // PREVENT STALE OR DUPLICATE REQUESTS

        if (Number(expectedToken) !== actualToken) {

            await connection.rollback();

            return res.redirect(303, "/admin/dashboard");

        }


        // SKIP REQUIRES AN ACTIVE TOKEN

        if (action === "skip" && actualToken === 0) {

            await connection.rollback();

            return res.redirect(303, "/admin/dashboard");

        }


        // COMPLETE OR SKIP CURRENT TOKEN

        if (activeTokens.length > 0) {

            const newStatus = action === "skip"
                ? "skipped"
                : "completed";

            const [result] = await connection.query(
                `UPDATE tokens
                 SET status = ?
                 WHERE id = ?
                 AND status = 'servicing'`,
                [
                    newStatus,
                    activeTokens[0].id
                ]
            );

            if (result.affectedRows !== 1) {

                await connection.rollback();

                return res.status(409).send(
                    "Unable to update current token."
                );

            }

        }


        // FIND NEXT WAITING TOKEN

        const [waitingTokens] = await connection.query(
            `SELECT id, token_number
             FROM tokens
             WHERE queue_id = ?
             AND status = 'waiting'
             ORDER BY token_number ASC
             LIMIT 1
             FOR UPDATE`,
            [queueId]
        );


        if (waitingTokens.length > 0) {

            const nextToken = waitingTokens[0];


            // START NEXT SERVICE

            const [result] = await connection.query(
                `UPDATE tokens
                 SET status = 'servicing'
                 WHERE id = ?
                 AND status = 'waiting'`,
                [nextToken.id]
            );

            if (result.affectedRows !== 1) {

                await connection.rollback();

                return res.status(409).send(
                    "Unable to start next token."
                );

            }


            // UPDATE CURRENT TOKEN

            await connection.query(
                `UPDATE queue
                 SET current_token = ?
                 WHERE id = ?`,
                [nextToken.token_number, queueId]
            );

        } else {

            // NO WAITING CUSTOMERS

            await connection.query(
                `UPDATE queue
                 SET current_token = last_token
                 WHERE id = ?`,
                [queueId]
            );

        }


        await connection.commit();

        return res.redirect(303, "/admin/dashboard");

    } catch (err) {

        await rollbackTransaction(connection);

        return databaseError(
            res,
            err,
            "Unable to process queue."
        );

    } finally {

        if (connection) {
            connection.release();
        }

    }

}


// =========================================
// NEXT TOKEN / START / COMPLETE SERVICE
// =========================================

router.post("/next/:queueId", requireAdmin, (req, res) => {

    return processQueue(req, res, "next");

});


// =========================================
// SKIP TOKEN
// =========================================

router.post("/skip/:queueId", requireAdmin, (req, res) => {

    return processQueue(req, res, "skip");

});


// =========================================
// ADMIN LOGOUT
// =========================================

router.post("/logout", requireAdmin, (req, res) => {

    req.session.destroy((err) => {

        if (err) {

            console.error(err);

            return res.status(500).send("Logout failed.");

        }

        res.clearCookie("queueless.sid");

        return res.redirect(303, "/admin/login");

    });

});


// =========================================
// MANAGE BUSINESS PAGE
// =========================================

router.get("/manage-business/:queueId", requireAdmin, async (req, res) => {

    const queueId = req.params.queueId;

    if (!isValidId(queueId)) {
        return res.status(400).send("Invalid queue ID.");
    }

    try {

        const [businesses] = await queueDb.query(
            `SELECT
                businesses.id,
                businesses.name,
                businesses.type,
                businesses.address

             FROM queue

             JOIN services
                ON queue.service_id = services.id

             JOIN businesses
                ON services.business_id = businesses.id

             WHERE queue.id = ?`,
            [queueId]
        );

        if (businesses.length === 0) {
            return res.status(404).send("Business not found.");
        }

        const business = businesses[0];


        const [services] = await queueDb.query(
            `SELECT id, name, avg_time
             FROM services
             WHERE business_id = ?
             ORDER BY id ASC`,
            [business.id]
        );


        return res.render("admin/manage-business", {
            business,
            services
        });

    } catch (err) {

        return databaseError(
            res,
            err,
            "Unable to load business details."
        );

    }

});


// =========================================
// EDIT BUSINESS PAGE
// =========================================

router.get("/edit-business/:businessId", requireAdmin, async (req, res) => {

    const businessId = req.params.businessId;

    if (!isValidId(businessId)) {
        return res.status(400).send("Invalid business ID.");
    }

    try {

        const [businesses] = await queueDb.query(
            "SELECT * FROM businesses WHERE id = ?",
            [businessId]
        );

        if (businesses.length === 0) {
            return res.status(404).send("Business not found.");
        }

        return res.render("admin/edit-business", {
            business: businesses[0]
        });

    } catch (err) {

        return databaseError(
            res,
            err,
            "Unable to load business."
        );

    }

});


// =========================================
// UPDATE BUSINESS
// =========================================

router.post("/edit-business/:businessId", requireAdmin, async (req, res) => {

    const businessId = req.params.businessId;

    const {
        businessName,
        businessType,
        address
    } = req.body || {};


    if (!isValidId(businessId)) {
        return res.status(400).send("Invalid business ID.");
    }


    if (!validBusinessDetails(
        businessName,
        businessType,
        address
    )) {
        return res.status(400).send(
            "Please enter valid business details."
        );
    }


    try {

        const [result] = await queueDb.query(
            `UPDATE businesses
             SET name = ?, type = ?, address = ?
             WHERE id = ?`,
            [
                businessName.trim(),
                businessType.trim(),
                address.trim(),
                businessId
            ]
        );

        if (result.affectedRows === 0) {
            return res.status(404).send("Business not found.");
        }

        return res.redirect(303, "/admin/dashboard");

    } catch (err) {

        return databaseError(
            res,
            err,
            "Unable to update business."
        );

    }

});


// =========================================
// ADD SERVICE PAGE
// =========================================

router.get("/add-service/:businessId", requireAdmin, async (req, res) => {

    const businessId = req.params.businessId;

    if (!isValidId(businessId)) {
        return res.status(400).send("Invalid business ID.");
    }

    try {

        const [businesses] = await queueDb.query(
            `SELECT id, name
             FROM businesses
             WHERE id = ?`,
            [businessId]
        );

        if (businesses.length === 0) {
            return res.status(404).send("Business not found.");
        }

        return res.render("admin/add-service", {
            business: businesses[0]
        });

    } catch (err) {

        return databaseError(
            res,
            err,
            "Unable to load add service page."
        );

    }

});


// =========================================
// ADD NEW SERVICE
// =========================================

router.post("/add-service/:businessId", requireAdmin, async (req, res) => {

    const businessId = req.params.businessId;

    const { serviceName, avgTime } = req.body || {};


    if (!isValidId(businessId)) {
        return res.status(400).send("Invalid business ID.");
    }

    if (!validServiceDetails(serviceName, avgTime)) {
        return res.status(400).send(
            "Please enter valid service details."
        );
    }


    let connection;

    try {

        connection = await queueDb.getConnection();

        await connection.beginTransaction();


        // LOCK BUSINESS

        const [businesses] = await connection.query(
            `SELECT id
             FROM businesses
             WHERE id = ?
             FOR UPDATE`,
            [businessId]
        );

        if (businesses.length === 0) {

            await connection.rollback();

            return res.status(404).send("Business not found.");

        }


        // CREATE SERVICE

        const [serviceResult] = await connection.query(
            `INSERT INTO services
             (business_id, name, avg_time)
             VALUES (?, ?, ?)`,
            [
                businessId,
                serviceName.trim(),
                Number(avgTime)
            ]
        );


        // CREATE QUEUE

        const [queueResult] = await connection.query(
            `INSERT INTO queue
             (service_id, current_token, last_token)
             VALUES (?, 0, 0)`,
            [serviceResult.insertId]
        );


        await connection.commit();

        return res.redirect(
            303,
            `/admin/manage-business/${queueResult.insertId}`
        );

    } catch (err) {

        await rollbackTransaction(connection);

        return databaseError(
            res,
            err,
            "Unable to create service."
        );

    } finally {

        if (connection) {
            connection.release();
        }

    }

});


// =========================================
// EDIT SERVICE PAGE
// =========================================

router.get("/edit-service/:serviceId", requireAdmin, async (req, res) => {

    const serviceId = req.params.serviceId;

    if (!isValidId(serviceId)) {
        return res.status(400).send("Invalid service ID.");
    }

    try {

        const [services] = await queueDb.query(
            `SELECT
                services.id,
                services.name,
                services.avg_time,
                businesses.name AS business_name,
                queue.id AS queue_id

             FROM services

             JOIN businesses
                ON services.business_id = businesses.id

             JOIN queue
                ON queue.service_id = services.id

             WHERE services.id = ?`,
            [serviceId]
        );

        if (services.length === 0) {
            return res.status(404).send("Service not found.");
        }

        return res.render("admin/edit-service", {
            service: services[0]
        });

    } catch (err) {

        return databaseError(
            res,
            err,
            "Unable to load service."
        );

    }

});


// =========================================
// UPDATE SERVICE
// =========================================

router.post("/edit-service/:serviceId", requireAdmin, async (req, res) => {

    const serviceId = req.params.serviceId;

    const { serviceName, avgTime } = req.body || {};


    if (!isValidId(serviceId)) {
        return res.status(400).send("Invalid service ID.");
    }

    if (!validServiceDetails(serviceName, avgTime)) {
        return res.status(400).send(
            "Please enter valid service details."
        );
    }


    try {

        const [result] = await queueDb.query(
            `UPDATE services
             SET name = ?, avg_time = ?
             WHERE id = ?`,
            [
                serviceName.trim(),
                Number(avgTime),
                serviceId
            ]
        );

        if (result.affectedRows === 0) {
            return res.status(404).send("Service not found.");
        }


        const [queues] = await queueDb.query(
            `SELECT id
             FROM queue
             WHERE service_id = ?
             ORDER BY id ASC
             LIMIT 1`,
            [serviceId]
        );

        if (queues.length === 0) {
            return res.redirect(303, "/admin/dashboard");
        }

        return res.redirect(
            303,
            `/admin/manage-business/${queues[0].id}`
        );

    } catch (err) {

        return databaseError(
            res,
            err,
            "Unable to update service."
        );

    }

});


// =========================================
// DELETE SERVICE
// =========================================

router.post("/delete-service/:serviceId", requireAdmin, async (req, res) => {

    const serviceId = req.params.serviceId;

    if (!isValidId(serviceId)) {
        return res.status(400).send("Invalid service ID.");
    }


    let connection;

    try {

        connection = await queueDb.getConnection();

        await connection.beginTransaction();


        // FIND BUSINESS ID

        const [services] = await connection.query(
            `SELECT id, business_id
             FROM services
             WHERE id = ?`,
            [serviceId]
        );

        if (services.length === 0) {

            await connection.rollback();

            return res.status(404).send("Service not found.");

        }

        const businessId = services[0].business_id;


        // LOCK BUSINESS

        const [businesses] = await connection.query(
            `SELECT id
             FROM businesses
             WHERE id = ?
             FOR UPDATE`,
            [businessId]
        );

        if (businesses.length === 0) {

            await connection.rollback();

            return res.status(404).send("Business not found.");

        }


        // LOCK AND CHECK REMAINING SERVICES

        const [remainingServices] = await connection.query(
            `SELECT id
             FROM services
             WHERE business_id = ?
             ORDER BY id ASC
             FOR UPDATE`,
            [businessId]
        );

        const serviceExists = remainingServices.some(
            service => Number(service.id) === Number(serviceId)
        );

        if (!serviceExists) {

            await connection.rollback();

            return res.status(404).send("Service not found.");

        }

        if (remainingServices.length <= 1) {

            await connection.rollback();

            return res.status(409).send(
                "Cannot delete the last service of a business."
            );

        }


        // LOCK SERVICE QUEUES

        const [serviceQueues] = await connection.query(
            `SELECT id
             FROM queue
             WHERE service_id = ?
             ORDER BY id ASC
             FOR UPDATE`,
            [serviceId]
        );


        // CHECK ACTIVE TOKENS

        for (const queue of serviceQueues) {

            const [activeTokens] = await connection.query(
                `SELECT id
                 FROM tokens
                 WHERE queue_id = ?
                 AND status IN ('waiting', 'servicing')
                 LIMIT 1
                 FOR UPDATE`,
                [queue.id]
            );

            if (activeTokens.length > 0) {

                await connection.rollback();

                return res.status(409).send(
                    "Cannot delete service. Customers are waiting or being served."
                );

            }

        }


        // DELETE SERVICE

        const [result] = await connection.query(
            "DELETE FROM services WHERE id = ?",
            [serviceId]
        );

        if (result.affectedRows !== 1) {

            await connection.rollback();

            return res.status(409).send(
                "Unable to delete service."
            );

        }


        // FIND REMAINING QUEUE

        const [queues] = await connection.query(
            `SELECT queue.id
             FROM queue
             JOIN services
                ON queue.service_id = services.id
             WHERE services.business_id = ?
             ORDER BY queue.id ASC
             LIMIT 1`,
            [businessId]
        );


        await connection.commit();

        if (queues.length === 0) {
            return res.redirect(303, "/admin/dashboard");
        }

        return res.redirect(
            303,
            `/admin/manage-business/${queues[0].id}`
        );

    } catch (err) {

        await rollbackTransaction(connection);

        return databaseError(
            res,
            err,
            "Unable to delete service."
        );

    } finally {

        if (connection) {
            connection.release();
        }

    }

});


// =========================================
// DELETE BUSINESS
// =========================================

router.post("/delete-business/:businessId", requireAdmin, async (req, res) => {

    const businessId = req.params.businessId;

    if (!isValidId(businessId)) {
        return res.status(400).send("Invalid business ID.");
    }


    let connection;

    try {

        connection = await queueDb.getConnection();

        await connection.beginTransaction();


        // LOCK BUSINESS

        const [businesses] = await connection.query(
            `SELECT id
             FROM businesses
             WHERE id = ?
             FOR UPDATE`,
            [businessId]
        );

        if (businesses.length === 0) {

            await connection.rollback();

            return res.status(404).send("Business not found.");

        }


        // LOCK ALL BUSINESS SERVICES

        const [services] = await connection.query(
            `SELECT id
             FROM services
             WHERE business_id = ?
             ORDER BY id ASC
             FOR UPDATE`,
            [businessId]
        );


        // LOCK ALL QUEUES AND CHECK ACTIVE TOKENS

        for (const service of services) {

            const [queues] = await connection.query(
                `SELECT id
                 FROM queue
                 WHERE service_id = ?
                 ORDER BY id ASC
                 FOR UPDATE`,
                [service.id]
            );

            for (const queue of queues) {

                const [activeTokens] = await connection.query(
                    `SELECT id
                     FROM tokens
                     WHERE queue_id = ?
                     AND status IN ('waiting', 'servicing')
                     LIMIT 1
                     FOR UPDATE`,
                    [queue.id]
                );

                if (activeTokens.length > 0) {

                    await connection.rollback();

                    return res.status(409).send(
                        "Cannot delete business. Customers are waiting or being served."
                    );

                }

            }

        }


        // DELETE BUSINESS

        const [result] = await connection.query(
            "DELETE FROM businesses WHERE id = ?",
            [businessId]
        );

        if (result.affectedRows !== 1) {

            await connection.rollback();

            return res.status(409).send(
                "Unable to delete business."
            );

        }


        await connection.commit();

        return res.redirect(303, "/admin/dashboard");

    } catch (err) {

        await rollbackTransaction(connection);

        return databaseError(
            res,
            err,
            "Unable to delete business."
        );

    } finally {

        if (connection) {
            connection.release();
        }

    }

});


// =========================================
// EXPORT ROUTER
// =========================================

module.exports = router;