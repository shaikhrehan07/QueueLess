// ADMIN AUTHENTICATION MIDDLEWARE

function requireAdmin(req, res, next) {

    // Check whether the user is logged in

    if (!req.session || !req.session.userId) {
        return res.redirect("/admin/login");
    }

    // Check whether the user is an admin

    if (req.session.role !== "admin") {
        return res.status(403).send("Access Denied. Admin only.");
    }

    next();

}

module.exports = requireAdmin;