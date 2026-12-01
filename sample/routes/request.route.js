const { Router } = require("express");
const requestController = require("../controllers/request.controller");
const { uploadFile } = require("../middlewares/upload.middleware");
module.exports = () => {

    const api = Router();


    api.post("/", uploadFile('document'), async (req, res) => {
        try {
            const { fileUrl } = req;
            const body = {
                ...req.body,
                document: fileUrl
            };
            const { ok, payLoad, message } = await requestController.addRequest(body);
            if (ok) {
                res.status(201).json({ ok, payLoad });
            } else {
                res.status(500).json({ ok, message });
            }
        } catch (error) {
            res.status(500).json({ ok: false, message: error.message });
        }
    });

    api.post("/comment/:requestId/", async (req, res) => {
        try {
            const requestId = req.params.requestId;
            const data = req.body;
            const { ok, payLoad, message } = await requestController.addComment(requestId, data);
            if (ok) {
                res.status(201).json({ ok, payLoad });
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
            const { ok, payLoad, message } = await requestController.getDepartmentRequest(dept);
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
            const { ok, payLoad, message } = await requestController.getRequests();
            if (ok) {
                res.status(200).json({ ok, payLoad });
            } else {
                res.status(500).json({ ok, message });
            }
        } catch (error) {
            res.status(500).json({ ok, message });
        }
    });

    api.get("/status", async (req, res) => {
        try {
            const statuses = req.query.status ? req.query.status.split(",") : [];
            const { ok, message, payLoad } = await requestController.getRequestsByStatus(statuses);
            if (ok) {
                res.status(200).json({ ok, payLoad });
            } else {
                res.status(500).json({ ok, message });
            }
        } catch (error) {

        }
    })

    api.get("/:id", async (req, res) => {
        try {
            const id = req.params
            const { ok, payLoad, message } = await requestController.getUserRequests(id);
            if (ok) {
                res.status(200).json({ ok, payLoad });
            } else {
                res.status(500).json({ ok, message });
            }
        } catch (error) {
            res.status(500).json({ ok, message });
        }
    })

    api.put("/:id", uploadFile('supportingDocument'), async (req, res) => {
        try {
            const { fileUrl, fileKey, fileExt, fileSize } = req;
            const body = {
                ...req.body,
                supportingDocument: fileUrl,
            };
            const id = req.params.id
            const { ok, payLoad, message } = await requestController.updateRequest(id, body);
            if (ok) {
                res.status(200).json({ ok, payLoad });
            } else {
                res.status(500).json({ ok, message });
            }
        } catch (error) {
            res.status(500).json({ ok, message });
        }
    })

    api.delete("/:id", async (req, res) => {
        try {
            const id = req.params.id
            const { ok, payLoad, message } = await requestController.deleteRequest(id);
            if (ok) {
                res.status(200).json({ ok, payLoad });
            } else {
                res.status(500).json({ ok, message });
            }
        } catch (error) {
            res.status(500).json({ ok, message });
        }
    })


    api.get("/pdf/:id", async (req, res) => {
        try {
            const id = req.params.id;
            const { ok, data, message } = await requestController.GeneratePDF(id);
            if (ok) {
                res.set({
                    'Content-Type': 'application/pdf',
                    'Content-Disposition': `attachment; filename=request_${id}.pdf`,
                });
                res.write(data, 'binary');  // Write the PDF data in binary format
                res.end(null, 'binary');
                // res.send(data);
            } else {
                res.status(500).json({ ok, data, message });
            }
        } catch (error) {
            res.status(500).json({ ok: false, message: error.message });
        }
    });

    return api;
}




