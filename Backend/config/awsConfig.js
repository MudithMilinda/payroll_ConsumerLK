const { S3Client } = require('@aws-sdk/client-s3');

const s3 = new S3Client({
  region: 'ap-southeast-1',  // Singapore
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY,
    secretAccessKey: process.env.AWS_SECRET_KEY
  }
});
module.exports = s3;
