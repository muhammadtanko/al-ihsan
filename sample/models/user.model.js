const mongoose = require('mongoose');
const bcrypt = require("bcrypt")
const Schema = mongoose.Schema;

const userSchema = new Schema({
    firstName: { type: String },
    lastName: { type: String },
    middleName: { type: String },
    email: { type: String },
    gender: { type: String },
    password: { type: String },
    refreshToken: { type: String },
    status: {
        type: String,
        enum: ["Pending", "Active", "Disabled"], default: "Active"
    },
    dob: { type: Date },
    photo: { type: String },
    phoneNumber: { type: String },
    emergencyContact: { type: String },
    department: { type: String, enum: ["Business_Development", "ICT", "Operations", "Admin", "Accounts", "Finance/Audit", "Planning"] },
    nNumber: { type: String },
    ApptType: { type: String, enum: ["Permanent", "Temporary", "Adhoc", "Nysc"] },
    // staffType: { type: String, enum: ["Volunteer", "Intern", "Contract", "NYSC"] },
    designation: { type: String, enum: ["Department_Head", "Staff", "DG"], default: "User" },
    // -------------------------------------------------------roles-----------------------------------------------
    role: { type: String, enum: ["Admin", "Auditor", "Accounts", "DG", "User", "Administrator"], default: "User" },
    bankAccountNumber: { type: String },
    bankName: { type: String },
    psn: { type: String },
    openFileNum: { type: String },
    secFileNum: { type: String },
    cadre: { type: String },
    rank: { type: String },
    gradeLevel: { type: String },
    step: { type: String },
    LGA: { type: String },
    state: { type: String },
    bvn: { type: String },
    nin: { type: String },
    highestQualification: { type: String },
    employmentDate: { type: Date },
    dateofFirstAppointment: { type: Date },
    dateofConfirmation: { type: Date },
    dateofpresentappointment: { type: Date },
    dateOfRetirement: { type: Date },
    leaveRequests: [{ type: mongoose.Types.ObjectId, ref: 'LeaveRequest' }] // Reference to LaveRequest model
    // salary: { type: Date }
}, {
    timestamps: true,
    strictPopulate: false
});
userSchema.pre("save", async function (next) {
    if (!this.isModified('password')) {
        next();
    }
    const salt = await bcrypt.genSalt();
    this.password = await bcrypt.hash(this.password, salt);

})
userSchema.methods.isValidPassword = async function (password) {
    return bcrypt.compare(password, this.password);
};
module.exports = mongoose.model('User', userSchema);






// {
//     "firstName": "BALA",
//     "lastName": "SAIDU",
//     "nin": "31840724210",
//     "role": "User",
//     "department": "Planning",
//     "email": "balasaidu0@gmail.com",
//     "gender": "Male",
//     "phoneNumber": "08021144431",
//     "bankAccountNumber": "0002886372",
//     "bankName": "JAIZ",
//     "bvn": "22226986531",
//     "LGA": "KAURU",
//     "highestQualification": "B.PHARM",
//     "employmentDate": "",
//     "ApptType": "Permanent",
//     "cadre": "PHARMACIST",
//     "designation": "",
//     "state": "",
//     "password": "08021144431",
//     "gradeLevel": "GL 12",
//     "openFileNum": "901",
//     "secFileNum": "CP/S/745",
//     "psn": "11460415940",
//     "rank": "PRINCIPAL PHARMACIST ",
//     "step": "7",
//     "dateofFirstAppointment": "14/10/2019",
// }