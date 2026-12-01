const UserController = require("../models/user.model");
const RequestController = require("../models/request.model");
const LeaveRequestController = require("../models/leave.model");
const AccountController = require("../models/account.model");

class AnalyticsController {
    constructor() { }

    async getAnalytics() {
        try {
            const totalUsers = await UserController.countDocuments();
            const totalAccounts = await AccountController.countDocuments();
            const totalRequests = await RequestController.countDocuments();
            const totalLeaveRequests = await LeaveRequestController.countDocuments();

            // Fetch accounts with their categories and balances
            const accountBalances = await AccountController.find({}, "name balance categories").lean();

            // Transform accountBalances to include category-wise balances
            const formattedAccountBalances = accountBalances.map(account => ({
                name: account.name,
                balance: account.balance,
                categories: account.categories?.map(category => ({
                    name: category.name,
                    balance: category.balance,
                })) || [],
            }));

            const departmentStats = await UserController.aggregate([
                { $group: { _id: "$department", count: { $sum: 1 } } },
                { $project: { department: "$_id", count: 1, _id: 0 } },
            ]);

            const departmentStatsObject = departmentStats.reduce(
                (acc, { department, count }) => ({ ...acc, [department]: count }),
                {}
            );

            return {
                ok: true,
                payLoad: {
                    totalUsers,
                    totalAccounts,
                    totalRequests,
                    totalLeaveRequests,
                    accountBalances: formattedAccountBalances,
                    departmentStats: departmentStatsObject,
                },
            };
        } catch (error) {
            return { ok: false, message: error.message };
        }
    }
}

module.exports = new AnalyticsController();
