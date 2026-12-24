function requireCustomer(req, res, next) {

    // Check whether customer is logged in

    if (!req.session.userId) {

        return res.redirect("/login");

    }

    // Check customer role

    if (req.session.role !== "user") {

        return res.status(403).send(
            "Access denied. Customers only."
        );

    }

    next();

}

module.exports = requireCustomer;