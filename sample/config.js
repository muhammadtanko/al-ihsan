const dotenv = require("dotenv");
dotenv.config();

const { APP_PORT, MONGO_URI, JWT_KEY, CLOUDFLARE_API_ENDPOINT, CLOUDFLARE_BUCKET, CLOUDFLARE_SECRET_ACCESS_KEY, CLOUDFLARE_ACCESS_KEY_ID, CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_DOMAIN } = process.env;
module.exports = {
    appPort: APP_PORT,
    mongoURI: MONGO_URI,
    webToken: {
        secretKey: JWT_KEY,
        expiresIn: "2h"
    },
    cloudFlareApi: CLOUDFLARE_API_ENDPOINT,
    cloudFlareBucket: CLOUDFLARE_BUCKET,
    cloudFlareSecret: CLOUDFLARE_SECRET_ACCESS_KEY,
    cloudFlareAccessKey: CLOUDFLARE_ACCESS_KEY_ID,
    cloudFlareAccountId: CLOUDFLARE_ACCOUNT_ID,
    cloudFlareDomain: CLOUDFLARE_DOMAIN
}


