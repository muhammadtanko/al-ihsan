
const { Router } = require("express");
const analyticsController = require("../controllers/analytics.controller");

module.exports = () => {

    const api = Router();

    api.get("/", async (req, res) => {
        try {
            const { ok, payLoad, message } = await analyticsController.getAnalytics();
            if (ok) {
                res.status(200).json({ ok, payLoad });
            } else {
                res.status(500).json({ ok, message });
            }
        } catch (error) {
            res.status(500).json({ ok: false, message: error.message });
        }
    });





    return api;

}




