const transactionModel = require("../models/transaction.model");
const accountModel = require("../models/account.model")
const accountController = require("../controllers/account.controller")
const requestModel = require("../models/request.model")

class TransactionController {
    constructor() {
    }

    async creditAccount(data) {
        try {
            const { accountId, amount } = data;

            if (amount <= 0) {
                return { ok: false, message: "Amount must be greater than zero" };
            }

            // Find the account by ID
            const accountToCredit = await accountModel.findById(accountId);
            if (!accountToCredit) {
                return { ok: false, message: "Account not found" };
            }

            // Add the amount
            accountToCredit.balance += amount;

            // Save the updated account
            await accountToCredit.save();
            data.tittle = "Credit"

            const newTransaction = new transactionModel(data);

            const transaction = await newTransaction.save();
            const { ok } = await accountController.registerAccountTransactions(accountId, transaction._id)

            if (ok) {
                const updatedRequest = await requestModel.findByIdAndUpdate(
                    request,
                    { status: "Approved by Accounts" },
                    { new: true } // This ensures the updated document is returned
                );
                return {
                    ok: true, payLoad: {
                        data: { transaction, updatedRequest }, message: "Transaction successfull",
                    },
                };
            } else {
                return { ok: false, message: "Transaction not successfull" };
            }


        } catch (error) {
            return { ok: false, message: error.message };

        }
    }

    async debitAccount({ accountId, amount, request }) {
        try {
            if (amount <= 0) {
                return { ok: false, message: "Amount must be greater than zero" };
            }
            // Find the account by ID
            const accountToDeduct = await accountModel.findById(accountId);

            if (!accountToDeduct) {
                return { ok: false, message: "Account not found" };
            }

            // Check if the account has sufficient balance
            if (accountToDeduct.balance < amount) {
                return { ok: false, message: "Insufficient balance" };
            }

            // Deduct the amount
            accountToDeduct.balance -= amount;

            // Save the updated account
            await accountToDeduct.save();

            // -------------------------------//
            // const newTransaction = new transactionModel(data);

            // const transaction = await newTransaction.save();

            const { ok } = await accountController.registerAccountTransactions(accountId, transaction._id)

            if (ok) {
                const updatedRequest = await requestModel.findByIdAndUpdate(
                    request,
                    { status: "Approved by Accounts" },
                    { new: true } // This ensures the updated document is returned
                );
                return {
                    ok: true, payLoad: { data: {  updatedRequest }, message: "Transaction successfull", },
                };
            } else {
                return { ok: false, message: "Transaction not successfull" };
            }

        } catch (error) {
            console.log("error", error);
            return { ok: false, message: error.message };

        }
    }

    async createPendingTransaction(request) {


        try {
            const { totalCost, _id, department, account, header } = request
            const data = { amount: totalCost, request: _id, department, account, description: header, type: "Debit" };
            const newTransaction = new transactionModel(data);

            const transaction = await newTransaction.save();

            const { ok } = await accountController.registerAccountTransactions(account, transaction._id)

            if (ok) {
                return {
                    ok: true, payLoad: {
                        data: { transaction }, message: "Transaction created successfully",
                    },
                };
            } else {
                return { ok: false, message: "Transaction not successfull" };
            }

        } catch (error) {
            return { ok: false, message: error.message };

        }
    }

    async updateTransaction(id, data) {
        try {
            const transaction = await transactionModel.findByIdAndUpdate(id, data, { new: true });
            console.log("transaction", transaction);
            const request = await requestModel.findById(transaction.request);
            console.log("request", request);
            if (request) {
                request.supportingDocument = transaction.document;
                const updatedRequest = await request.save();
                return { ok: true, payLoad: { transaction, updatedRequest, message: "Transaction Updated successfully" } }
            } else {
                return { ok: false, message: "Request not found" };
            }
        } catch (error) {
            return { ok: false, message: error.message };
        }
    }
    async getTransactions() {
        try {
            const transactions = await transactionModel.find();
            return { ok: true, payLoad: { data: transactions } }
        } catch (error) {
            return { ok: false, message: error.message };
        }
    }
}

module.exports = new TransactionController();
