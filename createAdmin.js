require("dotenv").config();

const bcrypt = require("bcrypt");
const db = require("./config/db");

const name = process.env.ADMIN_NAME;
const email = process.env.ADMIN_EMAIL;
const password = process.env.ADMIN_PASSWORD;


// VALIDATE ENVIRONMENT VARIABLES

if (!name || !email || !password) {

    console.error(
        "Admin environment variables are missing."
    );

    db.end();
    process.exitCode = 1;

} else if (
    password.length < 16 ||
    Buffer.byteLength(password, "utf8") > 72
) {

    console.error(
        "Admin password must contain at least 16 characters and no more than 72 bytes."
    );

    db.end();
    process.exitCode = 1;

} else {

    // HASH ADMIN PASSWORD

    bcrypt.hash(password, 10, (err, hashedPassword) => {

        if (err) {

            console.error("Password hashing failed.");

            db.end();
            process.exitCode = 1;
            return;

        }


        // INSERT ADMIN INTO DATABASE

        const sql = `
            INSERT INTO user
            (name, email, password, role)
            VALUES (?, ?, ?, 'admin')
        `;

        db.query(
            sql,
            [name, email.trim().toLowerCase(), hashedPassword],

            (err, result) => {

                if (err) {

                    if (err.code === "ER_DUP_ENTRY") {

                        console.error(
                            "An account with this email already exists."
                        );

                    } else {

                        console.error(
                            "Error creating admin."
                        );

                    }

                    process.exitCode = 1;

                } else {

                    console.log(
                        "Admin created successfully!"
                    );

                }

                db.end();

            }
        );

    });

}