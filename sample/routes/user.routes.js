const { Router } = require("express");
const userController = require("../controllers/user.controller");
const { uploadFile } = require("../middlewares/upload.middleware")
const multer = require("multer");

module.exports = () => {

    const api = Router();

    const upload = multer({ storage: multer.memoryStorage() });

    api.post("/bulk-upload", upload.single("file"), async (req, res) => {
        try {
            if (!req.file) {
                return res.status(400).json({ ok: false, message: "No file uploaded" });
            }

            const jsonData = JSON.parse(req.file.buffer.toString());
            const { ok, payLoad, message } = await userController.bulkUploadUsers(jsonData);

            if (ok) {
                res.status(201).json({ ok, message, payLoad });
            } else {
                res.status(500).json({ ok, message });
            }
        } catch (error) {
            res.status(500).json({ ok: false, message: error.message });
        }
    });
    api.post("/", uploadFile("photo"), async (req, res) => {
        try {
            const { fileUrl, fileKey, fileExt, fileSize } = req;
            const body = {
                ...req.body,
                photo: fileUrl
            };
            const { ok, payLoad, message } = await userController.registerUser(body);
            if (ok) {
                res.status(201).json({ ok, payLoad });
            } else {
                res.status(500).json({ ok, message });
            }
        } catch (error) {
            res.status(500).json({ ok: false, message: error.message });
        }
    });

    api.post("/login", async (req, res) => {
        try {
            const { email, password } = req.body;
            const { ok, payLoad, message } = await userController.loginUser({ email, password });

            if (ok) {
                res.status(201).json({ ok, payLoad });
            } else {
                res.status(500).json({ ok, message });
            }
        } catch (error) {
            res.status(500).json({ ok: false, message: error.message });
        }
    });


    api.get("/", async (req, res) => {
        try {
            const { ok, payLoad, message } = await userController.getUsers();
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
            const { ok, payLoad, message } = await userController.getDepartmentUsers(dept);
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
            const { ok, payLoad, message } = await userController.getUser(id);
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
            const data = req.body
            const { ok, payLoad, message } = await userController.updateUser(id, data);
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




