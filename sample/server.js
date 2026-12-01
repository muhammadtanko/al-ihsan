require("dotenv").config();
require("./connections/mongo.conn")();



const { cloudFlareAccessKey, cloudFlareAccountId, cloudFlareBucket, cloudFlareSecret, cloudFlareApi} = require('./config');



const userRoutes = require("./routes/user.routes");
const leaveRoutes = require("./routes/leave.routes");
const requestRoutes = require("./routes/request.route");
const accountRoutes = require("./routes/account.route");
const analyticsRoutes = require("./routes/analytics.route");
const transactionRoutes = require("./routes/transaction.route");
const meetingRoutes = require("./routes/meeting.route");

const { appPort } = require("./config")
const express = require("express");
const cors = require("cors")

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }))

app.use("/api/v1/user", userRoutes());
app.use("/api/v1/leave", leaveRoutes());
app.use("/api/v1/request", requestRoutes());
app.use("/api/v1/account", accountRoutes());
app.use("/api/v1/analytics", analyticsRoutes());
app.use("/api/v1/transaction", transactionRoutes());
app.use("/api/v1/meeting", meetingRoutes());

app.listen(appPort, () => {
    console.log("App listening on port " + appPort);
 
})