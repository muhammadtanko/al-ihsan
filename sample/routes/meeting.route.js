const { Router } = require("express");
const meetingController = require("../controllers/meeting.controller");

module.exports = () => {
    const api = Router();

    // Create a new meeting
    api.post("/", async (req, res) => {
        try {
            const body = req.body;
            const { ok, payLoad, message } = await meetingController.createMeeting(body);
            console.log(ok, payLoad, message);
            if (ok) {
                res.status(201).json({ ok, payLoad });
            } else {
                res.status(500).json({ ok, message });
            }
        } catch (error) {
            res.status(500).json({ ok: false, message: error.message });
        }
    });

    // Update an existing meeting
    api.put("/:id", async (req, res) => {
        try {
            const id = req.params.id;
            const body = req.body;
            const { ok, payLoad, message } = await meetingController.updateMeeting(id, body);
            if (ok) {
                res.status(200).json({ ok, payLoad });
            } else {
                res.status(404).json({ ok: false, message });
            }
        } catch (error) {
            res.status(500).json({ ok: false, message: error.message });
        }
    });

    // Get all meetings
    api.get("/", async (req, res) => {
        try {
            // console.log("Fetching all meetings");
            const { ok, payLoad, message } = await meetingController.getMeetings();
            if (ok) {
                res.status(200).json({ ok, payLoad });
            } else {
                res.status(500).json({ ok: false, message });
            }
        } catch (error) {
            res.status(500).json({ ok: false, message: error.message });
        }
    });

    return api;
};
