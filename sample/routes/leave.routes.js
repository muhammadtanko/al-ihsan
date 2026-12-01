const { Router } = require("express");
const leaveController = require("../controllers/leave.controller");

module.exports = () => {

    const api = Router();


    api.post("/", async (req, res) => {
        try {
            const body = req.body;
            const { ok, payLoad, message } = await leaveController.requestLeave(body);
            if (ok) {
                res.status(201).json({ ok, payLoad });
            } else {
                res.status(500).json({ ok, message });
            }
        } catch (error) {
            res.status(500).json({ ok: false, message: error.message });
        }
    });

    api.get("/status", async (req, res) => {
        try {
            const statuses = req.query.status ? req.query.status.split(",") : [];
            const { ok, message, payLoad } = await leaveController.getLeaveRequestsByStatus(statuses);
            if (ok) {
                res.status(200).json({ ok, payLoad });
            } else {
                res.status(500).json({ ok, message });
            }
        } catch (error) {
            res.status(500).json({ ok: false, message: error.message });
        }
    });


    api.get("/", async (req, res) => {
        try {
            const { ok, payLoad, message } = await leaveController.getAllLeaves();
            if (ok) {
                res.status(200).json({ ok, payLoad });
            } else {
                res.status(500).json({ ok, message });
            }
        } catch (error) {
            res.status(500).json({ ok: false, message: error.message });
        }
    });

    api.get("/:id", async (req, res) => {
        try {
            const id = req.params.id;
            const { ok, payLoad, message } = await leaveController.getUserLeaves(id);
            if (ok) {
                res.status(200).json({ ok, payLoad });
            } else {
                res.status(500).json({ ok, message });
            }
        } catch (error) {
            res.status(500).json({ ok: false, message: error.message });
        }
    });


    api.get("/department/:dept", async (req, res) => {
        try {
            const { dept } = req.params;
            const { ok, payLoad, message } = await leaveController.getDepartmentLeaves(dept);
            if (ok) {
                res.status(200).json({ ok, payLoad });
            } else {
                res.status(500).json({ ok, message });
            }
        } catch (error) {
            res.status(500).json({ ok: false, message: error.message });
        }
    });



    api.put("/:id", async (req, res) => {
        try {
            const id = req.params.id;
            const body = req.body;
            const { ok, payLoad, message } = await leaveController.approveLeave(id, body);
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




