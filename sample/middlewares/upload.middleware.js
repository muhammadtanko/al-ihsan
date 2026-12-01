// // middlewares/upload.js
// const multer = require('multer');
// const { S3Client, DeleteObjectCommand } = require('@aws-sdk/client-s3');
// const { Upload } = require('@aws-sdk/lib-storage');
// const { NodeHttpHandler } = require('@smithy/node-http-handler');
// // const { parseUrl } = require('@smithy/url-parser');
// const { v4: uuidv4 } = require('uuid');
// const { cloudFlareAccessKey, cloudFlareAccountId, cloudFlareApi, cloudFlareBucket, cloudFlareSecret } = require('../config');

// const upload = multer({ storage: multer.memoryStorage() });

// // Patch workaround for CompletedMultipartUpload typo
// const patchS3CompleteMultipartUpload = (client) => {
//     client.middlewareStack.add(
//         (next) => async (args) => {
//             if (
//                 typeof args.request?.body === 'string' &&
//                 args.request.body.includes('CompletedMultipartUpload')
//             ) {
//                 args.request.body = args.request.body.replace(
//                     /CompletedMultipartUpload/g,
//                     'CompleteMultipartUpload'
//                 );
//             }
//             return next(args);
//         },
//         {
//             step: 'build',
//             priority: 'high',
//         }
//     );
// };

// // Initialize S3 client for MinIO
// const s3Client = new S3Client({
//     // endpoint: parseUrl(minioUrl),
//     endpoint: minioUrl,
//     region: 'us-east-1', // any dummy region
//     credentials: {
//         accessKeyId: minioUser,
//         secretAccessKey: minioPass,
//     },
//     forcePathStyle: true,
//     requestHandler: new NodeHttpHandler(),
// });

// patchS3CompleteMultipartUpload(s3Client);

// // Middleware to handle file upload
// const uploadFile = (fieldName) => {
//     return (req, res, next) => {
//         upload.single(fieldName)(req, res, async (err) => {
//             if (err) {
//                 console.error('Multer error:', err);
//                 return res.status(400).json({ ok: false, message: err.message });
//             }

//             const file = req.file;
//             if (!file) return next(); // No file uploaded, continue

//             const ext = file.originalname.split('.').pop();
//             const fileName = `${uuidv4().replace(/-/g, '')}.${ext}`;

//             try {
//                 const upload = new Upload({
//                     client: s3Client,
//                     params: {
//                         Bucket: minioBucket,
//                         Key: fileName,
//                         Body: file.buffer,
//                         ContentType: file.mimetype,
//                     },
//                 });

//                 const result = await upload.done();
//                 console.log('Upload result:', result);
//                 req.fileUrl = result.Location;
//                 req.fileKey = fileName;
//                 req.fileExt = ext;
//                 req.fileSize = file.size;

//                 next();
//             } catch (uploadError) {
//                 console.error('Upload error:', uploadError);
//                 await rollbackUpload(fileName); // rollback on failure
//                 return res.status(500).json({ ok: false, message: 'File upload failed' });
//             }
//         });
//     };
// };

// // Function to delete uploaded file from MinIO
// const rollbackUpload = async (key) => {
//     try {
//         await s3Client.send(
//             new DeleteObjectCommand({
//                 Bucket: minioBucket,
//                 Key: key,
//             })
//         );
//         console.log(`Rolled back uploaded file: ${key}`);
//     } catch (err) {
//         console.error(`Rollback failed for file ${key}:`, err.message);
//     }
// };

// module.exports = {
//     uploadFile,
//     rollbackUpload,
// };
// middlewares/upload.js

const multer = require("multer");
const { S3Client, DeleteObjectCommand } = require("@aws-sdk/client-s3");
const { Upload } = require("@aws-sdk/lib-storage");
const { v4: uuidv4 } = require("uuid");

const { cloudFlareAccessKey, cloudFlareAccountId, cloudFlareBucket, cloudFlareSecret, cloudFlareApi, cloudFlareDomain } = require("../config");

/**
 * Allowed file types
 */
const ALLOWED_TYPES = [
    "application/pdf",
    "image/jpeg",
    "image/png",
    "image/jpg",
    "image/webp",
];

/**
 * Max file size (10MB)
 */
const MAX_FILE_SIZE = 10 * 1024 * 1024;

/**
 * Multer configuration
 */
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_FILE_SIZE },
    fileFilter: (req, file, cb) => {
        if (!ALLOWED_TYPES.includes(file.mimetype)) {
            return cb(
                new Error("Invalid file type. Only PDF and images are allowed."),
                false
            );
        }
        cb(null, true);
    },
});

/**
 * Cloudflare R2 client
 */
const s3Client = new S3Client({
    region: "auto",
    endpoint: `https://${cloudFlareAccountId}.r2.cloudflarestorage.com`,
    credentials: {
        accessKeyId: cloudFlareAccessKey,
        secretAccessKey: cloudFlareSecret,
    },
});

/**
 * Upload Middleware
 * @param {string} fieldName
 * @param {string} folder
 */
const uploadFile = (fieldName, folder = "uploads") => {
    return (req, res, next) => {
        const { fileUrl, fileKey, fileExt, fileSize } = req;
        console.log("middleware.   fileUrl, fileKey, fileExt, fileSize ", fileUrl, fileKey, fileExt, fileSize);
        upload.single(fieldName)(req, res, async (err) => {
            if (err) {
                console.error("Upload error:", err.message);

                if (err.code === "LIMIT_FILE_SIZE") {
                    return res
                        .status(400)
                        .json({ ok: false, message: "File exceeds 10MB limit" });
                }

                return res.status(400).json({ ok: false, message: err.message });
            }

            const file = req.file;
            if (!file) return next();

            const ext = file.originalname.split(".").pop();
            const uniqueId = uuidv4().replace(/-/g, "");
            console.log("uniqueId>>>>", uniqueId);
            /**
             * Automatic folder structure
             * Example:
             * documents/2026/03/file.pdf
             */
            const year = new Date().getFullYear();
            const month = String(new Date().getMonth() + 1).padStart(2, "0");
            // https://monflex.com.ng/uploads/2026/03/44df55e06f104f9083887271cf56b7a9.pdf
            const fileKey = `${folder}/${year}/${month}/${uniqueId}.${ext}`;
            console.log("Generated fileKey:", fileKey);
            try {
                const uploader = new Upload({
                    client: s3Client,
                    params: {
                        Bucket: cloudFlareBucket,
                        Key: fileKey,
                        Body: file.buffer,
                        ContentType: file.mimetype,
                    },
                });

                const result = await uploader.done();
                console.log('Upload result:', result);
                // const fileUrl = `${cloudFlareApi}/${fileKey}`;

                req.fileUrl = `${cloudFlareDomain}${fileKey}`;
                // req.fileUrl = fileKey;

                // const fileKey = `${cloudFlareDomain}/${fileKey}`;

                // req.fileKey = fileKey;
                req.fileExt = ext;
                req.fileSize = file.size;

                next();
            } catch (uploadError) {
                console.error("Upload failed:", uploadError);

                await rollbackUpload(fileKey);

                return res
                    .status(500)
                    .json({ ok: false, message: "File upload failed" });
            }
        });
    };
};

/**
 * Delete file from R2
 */
const rollbackUpload = async (key) => {
    try {
        await s3Client.send(
            new DeleteObjectCommand({
                Bucket: cloudFlareBucket,
                Key: key,
            })
        );

        console.log(`Rolled back uploaded file: ${key}`);
    } catch (err) {
        console.error(`Rollback failed for file ${key}:`, err.message);
    }
};

module.exports = {
    uploadFile,
    rollbackUpload,
};