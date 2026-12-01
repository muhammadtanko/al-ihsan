const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const meetingSchema = new Schema({

    title: { type: String, required: true }, // Optional, but can be useful

    classification: {
        type: String,
        enum: ["General Meeting", "Management Meeting"],
        required: true
    },

    meetingDate: {
        type: Date,
        required: true
    },

    meetingMinutes: {
        type: String, // Could also be a file path or reference
        required: true
    },

    meetingAgenda: {
        type: String,
        required: true
    },
    uploadedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  },

}, {
    timestamps: true
});

module.exports = mongoose.model('Meeting', meetingSchema);
// management meeting to be uploaded by the admin, and viewable by all hods, while general meeting to be uploaded by the admin staff and viewable by all staff

