const {
    isValidId,
    isValidText,
    isValidEmail,
    isValidPassword
} = require("../utils/validators");

const express = require("express");
const router = express.Router();
const bcrypt = require("bcrypt");
const db= require("../config/db");
const queueDb = require("../config/queueDb").promise();
const requireCustomer = require("../middleware/customerAuth");

const { customerLoginLimiter } = require("../middleware/rateLimiter");

// HOME PAGE
router.get("/",(req,res)=> {

    const  sql="SELECT * FROM  businesses";
    db.query(sql,(err,businesses)=>{


    if(err){
        console.log(err);
        return res.send("Database error");
    }

    res.render("home",{
        businesses:businesses
    });
});
});

// SERVICES PAGE

router.get("/services/:businessId", (req, res) => {

    if (!isValidId(req.params.businessId)) {
    return res.status(400).send("Invalid business ID.");
}
    const businessId = req.params.businessId;

    const userId = req.session.role === "user"
        ? req.session.userId
        : null;

    const sql = `
        SELECT
            services.*,
            businesses.name AS business_name,
            queue.id AS queue_id,
            tokens.token_number AS active_token

        FROM services

        JOIN businesses
        ON services.business_id = businesses.id

        LEFT JOIN queue
        ON services.id = queue.service_id

        LEFT JOIN tokens
        ON tokens.queue_id = queue.id
        AND tokens.user_id = ?
        AND tokens.status IN ('waiting', 'servicing')

        WHERE services.business_id = ?
    `;

    db.query(sql, [userId, businessId], (err, services) => {

        if (err) {
            console.log(err);
            return res.status(500).send("Database error");
        }

        res.render("services", { services });

    });

});

// JOIN QUEUE
// JOIN QUEUE

router.post("/queue/:serviceId", requireCustomer, async (req, res) => {

    if (!isValidId(req.params.serviceId)) {
    return res.status(400).send("Invalid service ID.");
}
    const serviceId = req.params.serviceId;
    const userId = req.session.userId;

    let connection;

    try {

        connection = await queueDb.getConnection();

        await connection.beginTransaction();


        // 1. FIND AND LOCK QUEUE

        const [queues] = await connection.query(
            `SELECT * FROM queue
             WHERE service_id = ?
             FOR UPDATE`,
            [serviceId]
        );

        if (queues.length === 0) {

            await connection.rollback();

            return res.status(404).send("Queue not found.");

        }

        const queue = queues[0];


        // 2. CHECK EXISTING ACTIVE TOKEN

        const [existingTokens] = await connection.query(
            `SELECT token_number FROM tokens
             WHERE queue_id = ?
             AND user_id = ?
             AND status IN ('waiting', 'servicing')`,
            [queue.id, userId]
        );


        // 3. IF CUSTOMER ALREADY JOINED

        if (existingTokens.length > 0) {

            const existingToken = existingTokens[0].token_number;

            await connection.commit();

            console.log("Customer already joined this queue.");

            return res.redirect(
                `/queue/status/${queue.id}/${existingToken}`
            );

        }


        // 4. GENERATE NEW TOKEN

        const newToken = queue.last_token + 1;


        // 5. UPDATE LAST TOKEN

        await connection.query(
            `UPDATE queue
             SET last_token = ?
             WHERE id = ?`,
            [newToken, queue.id]
        );


        // 6. INSERT TOKEN WITH CUSTOMER ID

        await connection.query(
            `INSERT INTO tokens
             (queue_id, user_id, token_number, status)
             VALUES (?, ?, ?, 'waiting')`,
            [queue.id, userId, newToken]
        );


        // 7. COMMIT TRANSACTION

        await connection.commit();

        console.log("New token generated:", newToken);


        // 8. REDIRECT TO TOKEN PAGE

        return res.redirect(
            `/queue/status/${queue.id}/${newToken}`
        );

    } catch (err) {

        if (connection) {

            try {
                await connection.rollback();
            } catch (rollbackError) {
                console.log(rollbackError);
            }

        }

        console.log(err);

        return res.status(500).send(
            "Unable to join queue. Please try again."
        );

    } finally {

        if (connection) {

            connection.release();

        }

    }

});
// QUEUE STATUS PAGE
// SECURE TOKEN STATUS PAGE

router.get("/queue/status/:queueId/:token", requireCustomer, (req, res) => {
    if (
    !isValidId(req.params.queueId) ||
    !isValidId(req.params.token)
) {
    return res.status(400).send("Invalid queue or token ID.");
}

    const queueId = req.params.queueId;
    const token = Number(req.params.token);
    const userId = req.session.userId;

    const sql = `
        SELECT
            queue.*,
            services.name AS service_name,
            services.avg_time,
            tokens.status AS token_status,
            tokens.token_number

        FROM tokens

        JOIN queue
        ON tokens.queue_id = queue.id

        JOIN services
        ON queue.service_id = services.id

        WHERE tokens.queue_id = ?
        AND tokens.token_number = ?
        AND tokens.user_id = ?
    `;

    db.query(sql, [queueId, token, userId], (err, result) => {

        if (err) {
            console.log(err);
            return res.status(500).send("Database error");
        }

        // Check token ownership

        if (result.length === 0) {
            return res.status(404).send(
                "Token not found or access denied."
            );
        }

        const queue = result[0];

        const peopleAhead = Math.max(
            0,
            token - queue.current_token - 1
        );

        const estimatedWait = peopleAhead * queue.avg_time;

        res.render("queue", {
            token,
            queue,
            peopleAhead,
            estimatedWait
        });

    });

});// LIVE CUSTOMER TOKEN STATUS API

router.get("/api/queue/:queueId/:token",
    requireCustomer, (req, res) => {
if (
    !isValidId(req.params.queueId) ||
    !isValidId(req.params.token)
) {
    return res.status(400).json({
        error: "Invalid queue or token ID."
    });
}
    const queueId = req.params.queueId;
    const token = req.params.token;
    const userId = req.session.userId;

    const sql = `
        SELECT
            queue.current_token,
            queue.last_token,
            services.name AS service_name,
            services.avg_time,
            tokens.status AS token_status,

            (
                SELECT token_number
                FROM tokens AS active
                WHERE active.queue_id = queue.id
                AND active.status = 'servicing'
                LIMIT 1
            ) AS serving_token,

            (
                SELECT COUNT(*)
                FROM tokens AS ahead
                WHERE ahead.queue_id = queue.id
                AND ahead.token_number < tokens.token_number
                AND ahead.status IN ('waiting', 'servicing')
            ) AS people_ahead

        FROM tokens

        JOIN queue
        ON tokens.queue_id = queue.id

        JOIN services
        ON queue.service_id = services.id

        WHERE tokens.queue_id = ?
        AND tokens.token_number = ?
        AND tokens.user_id = ?
    `;

    db.query(sql, [queueId, token, userId], (err, result) => {

        if (err) {
            console.log(err);

            return res.status(500).json({
                error: "Database error"
            });
        }

        if (result.length === 0) {

            return res.status(404).json({
                error: "Token not found or access denied"
            });

        }

        const data = result[0];

        const peopleAhead = data.token_status === "waiting"
            ? Number(data.people_ahead)
            : 0;

        const estimatedWait = peopleAhead * data.avg_time;

        return res.json({

            currentToken: data.serving_token,
            lastToken: data.last_token,
            serviceName: data.service_name,
            avgTime: data.avg_time,
            tokenStatus: data.token_status,
            peopleAhead: peopleAhead,
            estimatedWait: estimatedWait

        });

    });

});

// CUSTOMER REGISTRATION

router.post("/register", async (req, res) => {

    const { name, email, password, confirmPassword } = req.body;


    // 1. CHECK EMPTY FIELDS

    if (
        typeof name !== "string" ||
        typeof email !== "string" ||
        typeof password !== "string" ||
        typeof confirmPassword !== "string" ||
        !name.trim() ||
        !email.trim() ||
        !password ||
        !confirmPassword
    ) {
        return res.render("register", {
            error: "Please fill all fields."
        });
    }


    // 2. VALIDATE NAME AND EMAIL

    const fullName = name.trim();
    const userEmail = email.trim().toLowerCase();

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (
        fullName.length > 100 ||
        userEmail.length > 100 ||
        !emailPattern.test(userEmail)
    ) {
        return res.render("register", {
            error: "Please enter a valid name and email."
        });
    }


    // 3. CHECK PASSWORD LENGTH

    if (password.length < 8) {

        return res.render("register", {
            error: "Password must contain at least 8 characters."
        });

    }

    if (Buffer.byteLength(password, "utf8") > 72) {

        return res.render("register", {
            error: "Password is too long."
        });

    }


    // 4. CHECK PASSWORD MATCH

    if (password !== confirmPassword) {

        return res.render("register", {
            error: "Passwords do not match."
        });

    }


    // 5. CHECK EXISTING EMAIL

    const checkSQL = `
        SELECT id
        FROM user
        WHERE email = ?
    `;

    db.query(checkSQL, [userEmail], async (err, result) => {

        if (err) {

            console.log(err);

            return res.render("register", {
                error: "Database error. Please try again."
            });

        }

        if (result.length > 0) {

            return res.render("register", {
                error: "Email is already registered."
            });

        }


        try {

            // 6. HASH PASSWORD

            const hashedPassword = await bcrypt.hash(password, 10);


            // 7. INSERT NEW USER

            const insertSQL = `
                INSERT INTO user
                (name, email, password, role)
                VALUES (?, ?, ?, 'user')
            `;

            db.query(
                insertSQL,
                [fullName, userEmail, hashedPassword],
                (err, result) => {

                    if (err) {

                        console.log(err);

                        if (err.code === "ER_DUP_ENTRY") {

                            return res.render("register", {
                                error: "Email is already registered."
                            });

                        }

                        return res.render("register", {
                            error: "Registration failed. Please try again."
                        });

                    }

                    console.log("Customer registered successfully");


                    // 8. REDIRECT TO HOME PAGE

                    res.redirect("/login");

                }
            );

        } catch (err) {

            console.log(err);

            return res.render("register", {
                error: "Something went wrong. Please try again."
            });

        }

    });

});

// CUSTOMER LOGIN

router.post("/login", customerLoginLimiter, (req, res) => {

    const { email, password } = req.body;


    // 1. CHECK EMPTY FIELDS

    // 1. VALIDATE LOGIN INPUT

if (
    !isValidEmail(email) ||
    typeof password !== "string" ||
    !password ||
    Buffer.byteLength(password, "utf8") > 72
) {
    return res.status(401).render("customer-login", {
        error: "Invalid email or password."
    });
}

    // 2. FIND CUSTOMER

    const sql = `
        SELECT * FROM user
        WHERE email = ? AND role = 'user'
    `;

    db.query(sql, [email.trim().toLowerCase()], async (err, result) => {

        if (err) {

            console.log(err);

            return res.render("customer-login", {
                error: "Database error. Please try again."
            });

        }


        // 3. CHECK CUSTOMER EXISTS

        if (result.length === 0) {

           return res.status(401).render("customer-login", {
    error: "Invalid email or password."
});

        }

        const user = result[0];


        try {

            // 4. VERIFY PASSWORD

            const isMatch = await bcrypt.compare(
                password,
                user.password
            );

            if (!isMatch) {

              return res.status(401).render("customer-login", {
    error: "Invalid email or password."
});
            }


            // 5. CREATE NEW SESSION

            req.session.regenerate((err) => {

                if (err) {

                    console.log(err);

                    return res.render("customer-login", {
                        error: "Login failed. Please try again."
                    });

                }

                req.session.userId = user.id;
                req.session.name = user.name;
                req.session.email = user.email;
                req.session.role = user.role;


                // 6. SAVE SESSION

                req.session.save((err) => {

                    if (err) {

                        console.log(err);

                        return res.render("customer-login", {
                            error: "Unable to save session."
                        });

                    }

                    console.log("Customer logged in successfully");


                    // 7. REDIRECT TO HOME

                    res.redirect("/");

                });

            });

        } catch (err) {

            console.log(err);

            return res.render("customer-login", {
                error: "Something went wrong."
            });

        }

    });

});
// CUSTOMER LOGOUT

router.post("/logout", (req, res) => {

    req.session.destroy((err) => {

        if (err) {

            console.log(err);

            return res.status(500).send("Logout failed.");

        }

        res.clearCookie("queueless.sid");
        console.log("User logged out successfully");

        res.redirect("/");

    });

});
// ========================================
// MY TOKENS AND BOOKING HISTORY
// ========================================

router.get("/my-tokens", requireCustomer, (req, res) => {

    const userId = req.session.userId;

    const sql = `
        SELECT
            tokens.id AS token_id,
            tokens.token_number,
            tokens.status,
            tokens.created_at,

            queue.id AS queue_id,

            services.id AS service_id,
            services.name AS service_name,
            services.avg_time,

            businesses.id AS business_id,
            businesses.name AS business_name

        FROM tokens

        JOIN queue
        ON tokens.queue_id = queue.id

        JOIN services
        ON queue.service_id = services.id

        JOIN businesses
        ON services.business_id = businesses.id

        WHERE tokens.user_id = ?

        ORDER BY tokens.created_at DESC, tokens.id DESC
    `;

    db.query(sql, [userId], (err, tokens) => {

        if (err) {

            console.log(err);

            return res.status(500).send(
                "Unable to load your tokens."
            );

        }


        // ACTIVE TOKENS

        const activeTokens = tokens.filter(token =>

            token.status === "waiting" ||
            token.status === "servicing"

        );


        // BOOKING HISTORY

       const historyTokens = tokens.filter(
    token => token.status === "completed" ||
             token.status === "skipped" ||
             token.status === "cancelled"
);


        // COMPLETED COUNT

        const completedCount = tokens.filter(token =>

            token.status === "completed"

        ).length;


        // SKIPPED COUNT

        const skippedCount = tokens.filter(token =>

            token.status === "skipped"

        ).length;

        const cancelledCount = tokens.filter(
    token => token.status === "cancelled"
).length;


        // RENDER MY TOKENS PAGE

       res.render("my-tokens", {
    activeTokens,
    historyTokens,
    completedCount,
    skippedCount,
    cancelledCount
});

    });

});

// =========================================
// CUSTOMER PROFILE PAGE
// =========================================

router.get("/profile", requireCustomer, (req, res) => {

    const userId = req.session.userId;

    const sql = `
        SELECT id, name, email, role
        FROM user
        WHERE id = ? AND role = 'user'
    `;

    db.query(sql, [userId], (err, result) => {

        if (err) {
            console.log(err);

            return res.status(500)
                .send("Unable to load profile.");
        }

        if (result.length === 0) {

            return res.status(404)
                .send("User not found.");
        }

        res.render("profile", {

            user: result[0],
            success: null,
            error: null

        });

    });

});

// =========================================
// UPDATE CUSTOMER PROFILE
// =========================================

router.post("/profile/update", requireCustomer, async (req, res) => {

    const userId = req.session.userId;

    const { name, email, currentPassword } = req.body;

    try {

        // GET CURRENT USER

        const [users] = await queueDb.query(
            `SELECT id, name, email, password, role
             FROM user
             WHERE id = ? AND role = 'user'`,
            [userId]
        );

        if (users.length === 0) {
            return res.status(404).send("User not found.");
        }

        const user = users[0];

        // DISPLAY ERROR MESSAGE

        const showError = (message) => {

            return res.render("profile", {
                user: {
                    id: user.id,
                    name: user.name,
                    email: user.email,
                    role: user.role
                },
                success: null,
                error: message
            });

        };


        // VALIDATE INPUT

        if (
            typeof name !== "string" ||
            typeof email !== "string" ||
            typeof currentPassword !== "string" ||
            !name.trim() ||
            !email.trim() ||
            !currentPassword
        ) {

            return showError("All fields are required.");

        }

        const updatedName = name.trim();
        const updatedEmail = email.trim().toLowerCase();


        // VALIDATE NAME

        if (updatedName.length > 100) {

            return showError("Name is too long.");

        }


        // VALIDATE EMAIL

        const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (
            !emailPattern.test(updatedEmail) ||
            updatedEmail.length > 100
        ) {

            return showError("Please enter a valid email address.");

        }


        // VERIFY CURRENT PASSWORD

        if (Buffer.byteLength(currentPassword, "utf8") > 72) {
    return showError("Current password is too long.");
}
        const isPasswordCorrect = await bcrypt.compare(
            currentPassword,
            user.password
        );

        if (!isPasswordCorrect) {

            return showError("Current password is incorrect.");

        }


        // CHECK DUPLICATE EMAIL

        const [existingUsers] = await queueDb.query(
            `SELECT id FROM user
             WHERE email = ? AND id != ?`,
            [updatedEmail, userId]
        );

        if (existingUsers.length > 0) {

            return showError("This email is already registered.");

        }


        // UPDATE DATABASE

        try {

            await queueDb.query(
                `UPDATE user
                 SET name = ?, email = ?
                 WHERE id = ? AND role = 'user'`,
                [updatedName, updatedEmail, userId]
            );

        } catch (updateError) {

            if (updateError.code === "ER_DUP_ENTRY") {

                return showError("This email is already registered.");

            }

            throw updateError;

        }


        // UPDATE SESSION

        req.session.name = updatedName;
        req.session.email = updatedEmail;

        await new Promise((resolve, reject) => {

            req.session.save((err) => {

                if (err) {
                    return reject(err);
                }

                resolve();

            });

        });


        // DISPLAY SUCCESS MESSAGE

        return res.render("profile", {

            user: {
                id: userId,
                name: updatedName,
                email: updatedEmail,
                role: "user"
            },

            success: "Profile updated successfully!",
            error: null

        });

    } catch (err) {

        console.log(err);

        return res.status(500)
            .send("Unable to update profile.");

    }

});
// =========================================
// CHANGE CUSTOMER PASSWORD
// =========================================

router.post("/profile/change-password", requireCustomer, async (req, res) => {

    const userId = req.session.userId;

    const {
        currentPassword,
        newPassword,
        confirmPassword
    } = req.body;

    try {

        // GET CUSTOMER INFORMATION

        const [users] = await queueDb.query(
            `SELECT id, name, email, password, role
             FROM user
             WHERE id = ? AND role = 'user'`,
            [userId]
        );

        if (users.length === 0) {

            return res.status(404).send("User not found.");

        }

        const user = users[0];


        // SAFE PROFILE INFORMATION

        const profileUser = {
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role
        };


        // DISPLAY ERROR MESSAGE

        const showError = (message) => {

            return res.render("profile", {

                user: profileUser,
                success: null,
                error: message

            });

        };


        // VALIDATE INPUT

        if (
            typeof currentPassword !== "string" ||
            typeof newPassword !== "string" ||
            typeof confirmPassword !== "string" ||
            !currentPassword ||
            !newPassword ||
            !confirmPassword
        ) {

            return showError("All password fields are required.");

        }


        // CHECK PASSWORD LENGTH

        if (newPassword.length < 8) {

            return showError(
                "New password must contain at least 8 characters."
            );

        }


        // BCRYPT PASSWORD LIMIT

        if (Buffer.byteLength(newPassword, "utf8") > 72) {

            return showError("New password is too long.");

        }


        // CHECK CONFIRM PASSWORD

        if (newPassword !== confirmPassword) {

            return showError("New passwords do not match.");

        }


        // VERIFY CURRENT PASSWORD
if (Buffer.byteLength(currentPassword, "utf8") > 72) {
    return showError("Current password is too long.");
}
        const isPasswordCorrect = await bcrypt.compare(
            currentPassword,
            user.password
        );

        if (!isPasswordCorrect) {

            return showError("Current password is incorrect.");

        }


        // PREVENT SAME PASSWORD

        const isSamePassword = await bcrypt.compare(
            newPassword,
            user.password
        );

        if (isSamePassword) {

            return showError(
                "New password must be different from current password."
            );

        }


        // HASH NEW PASSWORD

        const hashedPassword = await bcrypt.hash(
            newPassword,
            10
        );


        // UPDATE PASSWORD IN DATABASE

        const [result] = await queueDb.query(
            `UPDATE user
             SET password = ?
             WHERE id = ?
             AND role = 'user'
             AND BINARY password = ?`,
            [hashedPassword, userId, user.password]
        );

        if (result.affectedRows === 0) {

            return showError(
                "Password could not be updated. Please try again."
            );

        }


        // DISPLAY SUCCESS MESSAGE

        return res.render("profile", {

            user: profileUser,
            success: "Password changed successfully!",
            error: null

        });

    } catch (err) {

        console.log(err);

        return res.status(500)
            .send("Unable to change password.");

    }

});

// =========================================
// CANCEL CUSTOMER TOKEN
// =========================================

router.post("/queue/cancel/:tokenId", requireCustomer, async (req, res) => {
if (!isValidId(req.params.tokenId)) {
    return res.status(400).send("Invalid token ID.");
}
    const tokenId = Number(req.params.tokenId);
    const userId = req.session.userId;

    let connection;

    if (!Number.isSafeInteger(tokenId) || tokenId <= 0) {
        return res.status(400).send("Invalid token ID.");
    }

    try {

        connection = await queueDb.getConnection();

        await connection.beginTransaction();

        // STEP 1: Find customer's token

        const [tokens] = await connection.query(
            `SELECT id, queue_id
             FROM tokens
             WHERE id = ? AND user_id = ?`,
            [tokenId, userId]
        );

        if (tokens.length === 0) {

            await connection.rollback();

            return res.status(404).send(
                "Token not found or access denied."
            );
        }

        const queueId = tokens[0].queue_id;

        // STEP 2: Lock the queue

        const [queues] = await connection.query(
            `SELECT id FROM queue
             WHERE id = ?
             FOR UPDATE`,
            [queueId]
        );

        if (queues.length === 0) {

            await connection.rollback();

            return res.status(404).send("Queue not found.");
        }

        // STEP 3: Check latest token status

        const [tokenDetails] = await connection.query(
            `SELECT id, status
             FROM tokens
             WHERE id = ?
             AND user_id = ?
             AND queue_id = ?
             FOR UPDATE`,
            [tokenId, userId, queueId]
        );

        if (tokenDetails.length === 0) {

            await connection.rollback();

            return res.status(404).send("Token not found.");
        }

        // STEP 4: Only waiting tokens can be cancelled

        if (tokenDetails[0].status !== "waiting") {

            await connection.rollback();

            return res.status(409).send(
                "Only waiting tokens can be cancelled."
            );
        }

        // STEP 5: Update token status

        const [result] = await connection.query(
            `UPDATE tokens
             SET status = 'cancelled'
             WHERE id = ?
             AND user_id = ?
             AND status = 'waiting'`,
            [tokenId, userId]
        );

        if (result.affectedRows !== 1) {

            await connection.rollback();

            return res.status(409).send(
                "Unable to cancel this token."
            );
        }

        // STEP 6: Save database changes

        await connection.commit();

        return res.redirect("/my-tokens");

    } catch (err) {

        if (connection) {

            try {
                await connection.rollback();
            } catch (rollbackError) {
                console.log(rollbackError);
            }

        }

        console.log(err);

        return res.status(500).send(
            "Unable to cancel token. Please try again."
        );

    } finally {

        if (connection) {
            connection.release();
        }

    }

});
module.exports = router;

// CUSTOMER REGISTRATION PAGE

router.get("/register", (req, res) => {

    res.render("register", {
        error: null
    });

});

// CUSTOMER LOGIN PAGE

router.get("/login", (req, res) => {

    res.render("customer-login", {
        error: null
    });

});