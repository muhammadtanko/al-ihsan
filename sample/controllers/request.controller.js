const requestModel = require("../models/request.model")
const ejs = require('ejs');
const path = require('path');
const fs = require('fs');
const puppeteer = require('puppeteer');
const transactionController = require("../controllers/transaction.controller")


class RequestController {
    constructor() { }

    async addRequest(data) {
        try {
            const newRequest = new requestModel(data);
            const request = await newRequest.save();
            // console.log("controller,>>", request);
            return { ok: true, payLoad: { data: request, message: "Request applied successfully" } }
        } catch (error) {
            return { ok: false, message: error.message };
        }
    }

    async getRequests() {
        try {
            const requests = await requestModel.find();
            return { ok: true, payLoad: { data: requests } }
        } catch (error) {
            return { ok: false, message: error.message };
        }
    }

    async getUserRequests(id) {
        try {
            const requests = await requestModel.find({ user: id.id });
            return { ok: true, payLoad: { data: requests } }
        } catch (error) {
            return { ok: false, message: error.message };
        }
    }


    async deleteRequest() {
        try {
            const requests = await requestModel.findOneAndDelete();
            if (requests) {
                return { ok: true, payLoad: "Request deleted" }
            } else {
                return { ok: false, message: "Request not found" };
            }
        } catch (error) {
            return { ok: false, message: error.message };
        }
    }

    async getDepartmentRequest(dept) {
        try {
            const requests = await requestModel.find({ department: dept }).populate('user', 'firstName lastName');
            return { ok: true, payLoad: { data: requests } }
        } catch (error) {
            return { ok: false, message: error.message };
        }
    }

    async getRequestsByStatus(status) {
        try {
            const requests = await requestModel.find({ status: status }).populate('account');
            return { ok: true, payLoad: { data: requests } }
        } catch (error) {
            return { ok: false, message: error.message };
        }
    }

    async addComment(requestId, data) {
        try {
            const { name, comment } = data;
            const request = await requestModel.findById(requestId);

            if (!request) {
                return res.status(404).json({ ok: false, message: 'Request not found.' });
            }
            request.comments.push({ name, comment });

            const updatedRequest = await request.save();

            return { ok: true, payLoad: { data: updatedRequest, message: 'Comment added successfully.' } };

        } catch (error) {
            return { ok: false, message: error.message };
        }
    }

    async updateRequest(id, data) {
        try {
            const { recommendation, approval, status, account, comments, supportingDocument, totalCost } = data;
            const request = await requestModel.findById(id);
            if (recommendation) request.recommendation = recommendation;
            if (approval) request.approval = approval;
            if (status) request.status = status;
            if (account) request.account = account;
            if (supportingDocument) request.supportingDocument = supportingDocument;
            if (totalCost) request.totalCost = totalCost;
            if (comments) {
                request.comments.push(comments);
            }
            // Save the updated request
            const updatedRequest = await request.save();
            // console.log({updatedRequest});
            if (status === "Approved by DG") {
                const { ok, payLoad } = await transactionController.createPendingTransaction(updatedRequest);
                if (ok) {
                    return { ok: true, payLoad: { data: { updatedRequest, payLoad }, message: "Request Updated successfully" } }
                }
            }
            else {
                return { ok: true, payLoad: { data: updatedRequest, message: "Request Updated successfully" } }
            }

        } catch (error) {
            return { ok: false, message: error.message };
        }
    }

    async GeneratePDF(id) {
        try {
            // Read the EJS file
            const templatePath = path.join(__dirname, 'templates', 'request-template.ejs');
            const template = await fs.promises.readFile(templatePath, 'utf-8');

            const request = await requestModel.findById(id);
            // Render the HTML with base64 letterhead
            const htmlContent = ejs.render(template, { request })

            // Launch a headless browser
            const browser = await puppeteer.launch({
                headless: true,
                args: ['--no-sandbox', '--disable-setuid-sandbox'],
            });
            const page = await browser.newPage();
            // Set the HTML content of the page
            await page.setContent(htmlContent, { waitUntil: 'networkidle0' });
            // Generate PDF
            const pdfBuffer = await page.pdf({
                format: 'A4',
                printBackground: true,
                margin: {
                    top: '5mm',
                    right: '5mm',
                    bottom: '5mm',
                    left: '5mm'
                }
            });
            // Close the browser
            await browser.close();

            return { ok: true, data: pdfBuffer };
        } catch (error) {
            return { ok: false, message: error.message };

        }
    }
}

module.exports = new RequestController();


