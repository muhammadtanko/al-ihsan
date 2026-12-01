const accountModel = require("../models/account.model");

class AccountController {
    constructor() {
    }

    // Create a new account
    async addAccount(data) {
        try {
            const newAccount = new accountModel(data);
            const account = await newAccount.save();
            return { ok: true, payLoad: { data: account, message: "Account created successfully" } };
        } catch (error) {
            return { ok: false, message: error.message };
        }
    }

    // Fetch all accounts  .populate('user', 'firstName lastName')
    async getAccounts() {
        try {
            const accounts = await accountModel.find().populate("transactions", "amount description type createdAt")
            return { ok: true, payLoad: { data: accounts } };
        } catch (error) {
            return { ok: false, message: error.message };
        }
    }

    // Fetch a single account by ID
    async getAccountById(id) {
        try {
            const account = await accountModel.findById(id);
            if (account) {
                return { ok: true, payLoad: { data: account } };
            } else {
                return { ok: false, message: "Account not found" };
            }
        } catch (error) {
            return { ok: false, message: error.message };
        }
    }

    // Update an account
    async updateAccount(id, data) {
        try {
            const account = await accountModel.findByIdAndUpdate(id, data, { new: true });
            if (account) {
                return { ok: true, payLoad: { data: account, message: "Account updated successfully" } };
            } else {
                return { ok: false, message: "Account not found" };
            }
        } catch (error) {
            return { ok: false, message: error.message };
        }
    }


    async registerAccountTransactions(AccountId, transactionId) {
        try {
            const account = await accountModel.findOneAndUpdate(
                { "_id": AccountId },
                {
                    $push: {
                        transactions: transactionId
                    }
                },
                { new: true } // Return the updated user
            );

            if (account) {
                return { ok: true };
            } else {
                return { ok: false, message: "Account not found" };
            }
        } catch (error) {
            return { ok: false, message: error.message };
        }
    }

    // Delete an account
    async deleteAccount(id) {
        try {
            const account = await accountModel.findByIdAndDelete(id);
            if (account) {
                return { ok: true, payLoad: "Account deleted successfully" };
            } else {
                return { ok: false, message: "Account not found" };
            }
        } catch (error) {
            return { ok: false, message: error.message };
        }
    }

}

module.exports = new AccountController();
