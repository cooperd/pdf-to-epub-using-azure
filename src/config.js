const path = require("node:path");
const dotenv = require("dotenv");

dotenv.config();

function getAzureConfig() {
  const endpoint = process.env.DOCUMENT_INTELLIGENCE_ENDPOINT;
  const apiKey = process.env.DOCUMENT_INTELLIGENCE_API_KEY;

  if (!endpoint || !apiKey) {
    throw new Error(
      "Missing Azure credentials. Set DOCUMENT_INTELLIGENCE_ENDPOINT and DOCUMENT_INTELLIGENCE_API_KEY in .env.",
    );
  }

  return { endpoint, apiKey };
}

function buildOutputPath(inputPath, requestedOutputPath) {
  if (requestedOutputPath) {
    return path.resolve(requestedOutputPath);
  }

  const parsed = path.parse(inputPath);
  return path.resolve(process.cwd(), "dist", `${parsed.name}.epub`);
}

module.exports = {
  buildOutputPath,
  getAzureConfig,
};
