const mongoose = require('mongoose');
const Schema = mongoose.Schema;

// Define the LeaveRequest schema
const transactionSchema = new Schema({
    account: { type: Schema.Types.ObjectId, ref: 'Account' },
    request: { type: Schema.Types.ObjectId, ref: 'Request' },
    type: {
        type: String,
        enum: ["Debit", "Credit"]
    },
    amount: { type: Number },
    description: { type: String },
    department: { type: String, enum: ["Business_Development", "ICT", "Operations", "Admin", "Accounts"] },
    document: { type: String },
    user: { type: Schema.Types.ObjectId, ref: 'User' },
    status: {
        type: String,
        enum: ["Pending", "Declined", "Completed", "Approved"],
        default: "Pending"
    }
}, {
    timestamps: true,
    strictPopulate: false
});


module.exports = mongoose.model('Transaction', transactionSchema);



const document = new Schema({
    name: { type: String },
    filePath: { type: String },
});
