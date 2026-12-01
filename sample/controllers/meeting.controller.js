const MeetingModel = require("../models/meeting.model");

class MeetingController {
    constructor() { }

    async createMeeting(data) {
        try {
            const newMeeting = new MeetingModel(data);
            // console.log("New meeting data", newMeeting);
            const savedMeeting = await newMeeting.save();
            return { ok: true, payLoad: { data: savedMeeting, message: "Meeting created successfully" } };
        } catch (error) {
            return { ok: false, message: error.message };
        }
    }

    async updateMeeting(id, updateData) {
        try {
            delete updateData._id;
            delete updateData.__v;
            delete updateData.createdAt;
            delete updateData.updatedAt;

            const updatedMeeting = await MeetingModel.findByIdAndUpdate(
                id,
                { $set: updateData },
                { new: true }
            );

            if (updatedMeeting) {
                return { ok: true, payLoad: { data: updatedMeeting, message: "Meeting updated successfully" } };
            } else {
                return { ok: false, message: "Meeting not found" };
            }
        } catch (error) {
            return { ok: false, message: error.message };
        }
    }

    async getMeetings() {
        try {
            // console.log("Fetching all meetings controller");

            const meetings = await MeetingModel.find().populate("uploadedBy", "name email position");
            return { ok: true, payLoad: meetings };
        } catch (error) {
            return { ok: false, message: error.message };
        }
    }

    // async getMeeting(id) {
    //     try {
    //         const meeting = await MeetingModel.findById(id).populate("uploadedBy", "name email position");
    //         if (!meeting) {
    //             return { ok: false, message: "Meeting not found" };
    //         }
    //         return { ok: true, payLoad: meeting };
    //     } catch (error) {
    //         return { ok: false, message: error.message };
    //     }
    // }

    // async getMeetingsByRole(userRole) {
    //     try {
    //         let query = {};
    //         if (userRole === "HOD") {
    //             query.classification = "Management Meeting";
    //         } else if (userRole === "Staff") {
    //             query.classification = "General Meeting";
    //         }
    //         const meetings = await MeetingModel.find(query).populate("uploadedBy", "name email position");
    //         return { ok: true, payLoad: meetings };
    //     } catch (error) {
    //         return { ok: false, message: error.message };
    //     }
    // }
}

module.exports = new MeetingController();
