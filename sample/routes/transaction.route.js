const { Router } = require("express")
const { uploadFile } = require("../middlewares/upload.middleware");
const transactionController = require("../controllers/transaction.controller");


module.exports = () => {
    const api = Router();


    api.get("/", async (req, res) => {
        try {
            const { ok, payLoad, message } = await transactionController.getTransactions();
            if (ok) {
                res.status(200).json({ ok, payLoad });
            } else {
                res.status(500).json({ ok, message });
            }
        } catch (error) {
            res.status(500).json({ ok, message });
        }
    });


    api.post("/credit", async (req, res) => {
        try {
            const { accountId, amount, description, document, user } = req.body;
            console.log(object);
            const { ok, payLoad, message } = await transactionController.creditAccount(accountId, amount, tittle, description, document, user);

            if (ok) {
                res.status(201).json({ ok, payLoad });
            } else {
                res.status(400).json({ ok, message });
            }
        } catch (error) {
            res.status(500).json({ ok: false, message: error.message });
        }
    });

    api.post("/debit", async (req, res) => {
        try {
            const { accountId, amount, request } = req.body;
            const { ok, payLoad, message } = await transactionController.debitAccount({ accountId, amount, request });
            console.log("ok,payload,message", ok, payLoad, message );
            // const data = await transactionController.debitAccount({accountId, amount, request});
            if (ok) {
                res.status(201).json({ ok, payLoad });
            } else {
                res.status(400).json({ ok, message });
            }
        } catch (error) {
            res.status(500).json({ ok: false, message: error.message });
        }
    });
    api.put("/voucher/:id", uploadFile('voucher'), async (req, res) => {
        try {
            const { fileUrl, fileKey, fileExt, fileSize } = req;
            const { id } = req.params
            const body = {
                ...req.body,
                document: fileUrl,
            };
            // const data = req.body;
            const { ok, payLoad, message } = await transactionController.updateTransaction(id, body);
            if (ok) {
                res.status(201).json({ ok, payLoad });
            } else {
                res.status(400).json({ ok, message });
            }
        } catch (error) {
            res.status(500).json({ ok: false, message: error.message });
        }
    });
    return api;
};
