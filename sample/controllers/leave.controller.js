const leaveModel = require("../models/leave.model")
const userController = require("../controllers/user.controller")


class LeaveController {
    constructor() { }



    async requestLeave(data) {
        try {
            const NewLeave = leaveModel(data);
            const leave = await NewLeave.save();
            // save to the user account after creating
            const { ok } = await userController.registerUserLeave(data.user, leave._id);
            if (ok) {
                return { ok: true, payLoad: { data: leave, message: "Leave applied successfully" } };
            }

        } catch (error) {
            return { ok: false, message: error.message };

        }
    }


    async getAllLeaves() {
        try {
            const data = await leaveModel.find().populate({
                path: 'user',
                model: 'User',
            });;
            return { ok: true, payLoad: data };
        } catch (error) {
            return { ok: false, message: error.message };
        }
    }

    async getUserLeaves(id) {
        try {
            const data = await leaveModel.find({ user: id });
            return { ok: true, payLoad: data };
        } catch (error) {
            return { ok: false, message: error.message };
        }
    }

    async getDepartmentLeaves(dept) {
        try {
            const data = await leaveModel.find({ department: dept }).populate('user', 'firstName lastName');
            return { ok: true, payLoad: data };
        } catch (error) {
            return { ok: false, message: error.message };
        }
    }

    async approveLeave(id, updatData) {
        try {
            const data = await leaveModel.findByIdAndUpdate({ "_id": id },
                {
                    $set: {
                        status: updatData.status
                    }
                },
                { new: true });

            return { ok: true, payLoad: data };
        } catch (error) {
            return { ok: false, message: error.message };
        }
    }

    async getLeaveRequestsByStatus(statuses) {
        try {
            const requests = await leaveModel.find({ status: { $in: statuses } }).populate('user', 'firstName lastName')
            return { ok: true, payLoad: { data: requests } }
        } catch (error) {
            return { ok: false, message: error.message }
        }
    }

}











module.exports = new LeaveController();
