const { Router } = require("express");
const accountController = require("../controllers/account.controller");

module.exports = () => {
    const api = Router();

    // Create a new account
    api.post("/", async (req, res) => {
        try {
            const data = req.body;
            const { ok, payLoad, message } = await accountController.addAccount(data);
            if (ok) {
                res.status(201).json({ ok, payLoad });
            } else {
                res.status(400).json({ ok, message });
            }
        } catch (error) {
            res.status(500).json({ ok: false, message: error.message });
        }
    });




    // Get all accounts
    api.get("/", async (req, res) => {
        try {
            const { ok, payLoad, message } = await accountController.getAccounts();
            if (ok) {
                res.status(200).json({ ok, payLoad });
            } else {
                res.status(500).json({ ok, message });
            }
        } catch (error) {
            res.status(500).json({ ok: false, message: error.message });
        }
    });

    // Get a single account by ID
    api.get("/:id", async (req, res) => {
        try {
            const { id } = req.params;
            const { ok, payLoad, message } = await accountController.getAccountById(id);
            if (ok) {
                res.status(200).json({ ok, payLoad });
            } else {
                res.status(404).json({ ok, message });
            }
        } catch (error) {
            res.status(500).json({ ok: false, message: error.message });
        }
    });

    // Update an account
    api.put("/:id", async (req, res) => {
        try {
            const { id } = req.params;
            const data = req.body;
            const { ok, payLoad, message } = await accountController.updateAccount(id, data);
            if (ok) {
                res.status(200).json({ ok, payLoad });
            } else {
                res.status(404).json({ ok, message });
            }
        } catch (error) {
            res.status(500).json({ ok: false, message: error.message });
        }
    });

    // Delete an account
    api.delete("/:id", async (req, res) => {
        try {
            const { id } = req.params;
            const { ok, payLoad, message } = await accountController.deleteAccount(id);
            if (ok) {
                res.status(200).json({ ok, payLoad });
            } else {
                res.status(404).json({ ok, message });
            }
        } catch (error) {
            res.status(500).json({ ok: false, message: error.message });
        }
    });

    return api;
};
