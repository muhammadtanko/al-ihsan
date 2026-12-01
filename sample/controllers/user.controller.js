const userModel = require("../models/user.model")
const bcrypt = require("bcrypt");

class UserController {
    constructor() { }

    async registerUser(obj) {
        try {

            const NewUser = userModel(obj);
            let userEmail = NewUser.email;
            let emailFound = await userModel.findOne({ email: userEmail })
            if (emailFound) {
                return { ok: false, message: "Email already registered" };
            } else {
                // If all checks pass, upload the image to Firebase
                // const imageName = `${uuid()}-${imageFile.originalName}`;
                // const imgUrl = await uploadToFireStore(imageFile.buffer, imageName);
                // NewUser.photo = imgUrl; // Save image URL to the user document

                const user = await NewUser.save();
                user.password = "******"
                return { ok: true, payLoad: { data: user, message: "User Registered successfully" } };
            }
        } catch (error) {
            return { ok: false, message: error.message };

        }
    }

    async loginUser({ email, password }) {
        try {
            let user = await userModel.findOne({ email: email }).populate("leaveRequests");
            if (user) {
                const isValid = await user.isValidPassword(password)
                if (isValid) {
                    // const token = jwt.sign({
                    //     id: user._id,
                    //     email: user.email,
                    //     position: user.position,
                    //     userType: user.userType
                    // }, webToken.secretKey, { expiresIn: webToken.expiresIn });
                    user = user.toJSON(user);
                    user.password = "******";
                    // user.jwToken = token;
                    return { ok: true, payLoad: { data: user, customMessage: "Logged in successfully" } };
                } else {
                    return { ok: false, message: "Password incorrect, Please try again" };
                }
            } else {
                return { ok: false, message: "User not found" };
            }
        } catch (error) {
            return { ok: false, message: error.message };

        }
    }




    async getUser(id) {
        try {
            const user = await userModel.findById(id);
            if (!user) {
                return { ok: false, message: "User not found" };
            }
            return { ok: true, payLoad: user };
        } catch (error) {
            return { ok: false, message: error.message };
        }
    }
    async getUsers() {
        try {
            const users = await userModel.find().populate({
                path: 'leaveRequests',
                model: 'LeaveRequest',
            });
            return { ok: true, payLoad: users };
        } catch (error) {
            return { ok: false, message: error.message };
        }
    }

    async getDepartmentUsers(dept) {
        try {
            const users = await userModel.find({ department: dept });
            return { ok: true, payLoad: users };
        } catch (error) {
            return { ok: false, message: error.message };
        }
    }

    async updateUser(id, data) {
        try {
            // Remove fields that shouldn't be updated directly
            delete data._id;
            delete data.__v;
            delete data.createdAt;
            delete data.updatedAt;
            if (data.password) {
                const salt = await bcrypt.genSalt();
                data.password = await bcrypt.hash(data.password, salt);
            }
            const user = await userModel.findOneAndUpdate(
                { "_id": id },
                { $set: data },
                { new: true }
            );

            if (user) {
                return { ok: true, payLoad: {  customMessage: "User details updated successfully" } };
            } else {
                return { ok: false, message: "User not found" };
            }
        } catch (error) {
            return { ok: false, message: error.message };
        }
    }



    async registerUserLeave(id, leaveId) {
        try {
            const user = await userModel.findOneAndUpdate(
                { "_id": id },
                {
                    $push: {
                        leaveRequests: leaveId
                    }
                },
                { new: true } // Return the updated user
            );

            if (user) {
                return { ok: true };
            } else {
                return { ok: false, message: "User not found" };
            }
        } catch (error) {
            return { ok: false, message: error.message };
        }
    }

    async bulkUploadUsers(jsonData) {
        try {
            if (!Array.isArray(jsonData)) {
                return { ok: false, message: "Invalid JSON format. Expected an array of users." };
            }
            // Hash passwords before inserting
            const usersWithHashedPasswords = await Promise.all(jsonData.map(async (user) => {
                if (user.password) {
                    const salt = await bcrypt.genSalt();
                    user.password = await bcrypt.hash(user.password, salt);
                }
                return user;
            }));
            // Insert users into MongoDB
            const result = await userModel.insertMany(usersWithHashedPasswords, { ordered: false });


            return { ok: true, payLoad: { count: result.length, message: "Users uploaded successfully" } };
        } catch (error) {
            return { ok: false, message: error.message };
        }
    }

}

module.exports = new UserController();