const fs = require("node:fs/promises");
const path = require("node:path");
const DocumentIntelligence = require("@azure-rest/ai-document-intelligence").default;
const {
  getLongRunningPoller,
  isUnexpected,
} = require("@azure-rest/ai-document-intelligence");

const MAX_RATE_LIMIT_RETRIES = 8;
const BASE_RETRY_DELAY_MS = 2_000;

function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function isRateLimitResponse(response) {
  return response?.status === "429" || response?.status === 429;
}

function isRateLimitError(error) {
  const message = String(error?.message || "").toLowerCase();

  return (
    error?.statusCode === 429 ||
    error?.code === 429 ||
    message.includes("429") ||
    message.includes("rate limit") ||
    message.includes("too many requests")
  );
}

function getRetryDelayMs(source, attempt) {
  const retryAfterMs = Number(
    source?.headers?.["retry-after-ms"] ||
      source?.headers?.["x-ms-retry-after-ms"] ||
      0,
  );

  if (Number.isFinite(retryAfterMs) && retryAfterMs > 0) {
    return retryAfterMs;
  }

  const retryAfterSeconds = Number(source?.headers?.["retry-after"] || 0);

  if (Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0) {
    return retryAfterSeconds * 1_000;
  }

  return BASE_RETRY_DELAY_MS * 2 ** Math.max(0, attempt - 1);
}

async function analyzePdfWithRead(filePath, azureConfig) {
  const resolvedPath = path.resolve(filePath);
  const base64Source = await fs.readFile(resolvedPath, { encoding: "base64" });

  const client = DocumentIntelligence(azureConfig.endpoint, {
    key: azureConfig.apiKey,
  });

  for (let attempt = 1; attempt <= MAX_RATE_LIMIT_RETRIES; attempt += 1) {
    const initialResponse = await client
      .path("/documentModels/{modelId}:analyze", "prebuilt-read")
      .post({
        contentType: "application/json",
        body: {
          base64Source,
        },
      });

    if (isUnexpected(initialResponse)) {
      if (isRateLimitResponse(initialResponse) && attempt < MAX_RATE_LIMIT_RETRIES) {
        const delayMs = getRetryDelayMs(initialResponse, attempt);
        console.warn(
          `Azure rate limit hit before analysis started. Retrying in ${delayMs}ms (attempt ${attempt}/${MAX_RATE_LIMIT_RETRIES}).`,
        );
        await sleep(delayMs);
        continue;
      }

      throw new Error(
        `Azure analyze request failed: ${initialResponse.body?.error?.message || "unknown error"}`,
      );
    }

    try {
      const poller = getLongRunningPoller(client, initialResponse);
      const finalResponse = await poller.pollUntilDone();
      const analyzeResult = finalResponse.body?.analyzeResult;

      if (!analyzeResult) {
        throw new Error("Azure returned no analyzeResult payload.");
      }

      return analyzeResult;
    } catch (error) {
      if (isRateLimitError(error) && attempt < MAX_RATE_LIMIT_RETRIES) {
        const delayMs = getRetryDelayMs(error, attempt);
        console.warn(
          `Azure rate limit hit while polling analysis. Retrying in ${delayMs}ms (attempt ${attempt}/${MAX_RATE_LIMIT_RETRIES}).`,
        );
        await sleep(delayMs);
        continue;
      }

      throw error;
    }
  }

  throw new Error("Azure analysis failed after repeated rate-limit retries.");
}

module.exports = {
  analyzePdfWithRead,
};
