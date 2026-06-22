const { ApitweetError } = require("./errors.js");

function normalizePath(requestPath) {
  if (/^https?:\/\//i.test(requestPath)) {
    return requestPath;
  }

  return requestPath.startsWith("/") ? requestPath : `/${requestPath}`;
}

function apiPath(requestPath) {
  const normalized = normalizePath(requestPath);
  if (/^https?:\/\//i.test(normalized)) {
    return normalized;
  }
  if (normalized.startsWith("/api/") || normalized === "/api") {
    return normalized;
  }
  return `/api${normalized}`;
}

async function performRequest({ baseUrl, apiKey, headers = {} }, request) {
  const target = apiPath(request.path);
  const url = /^https?:\/\//i.test(target) ? target : `${baseUrl}${target}`;

  const requestHeaders = {
    Accept: "application/json",
    ...headers,
    ...request.headers,
  };

  if (apiKey) {
    requestHeaders.Authorization = `Bearer ${apiKey}`;
  }

  let body;
  if (request.body !== undefined) {
    requestHeaders["Content-Type"] = requestHeaders["Content-Type"] || "application/json";
    body = requestHeaders["Content-Type"].includes("application/json")
      ? JSON.stringify(request.body)
      : String(request.body);
  }

  const response = await fetch(url, {
    method: request.method,
    headers: requestHeaders,
    body,
  });

  const text = await response.text();
  const contentType = response.headers.get("content-type") || "";
  const isJson = contentType.includes("application/json");
  let data = text;

  if (isJson && text) {
    try {
      data = JSON.parse(text);
    } catch (error) {
      throw new ApitweetError("Failed to parse JSON response.", {
        status: response.status,
        data: { message: error.message, body: text },
      });
    }
  }

  if (!response.ok) {
    throw new ApitweetError(`ApiTweet request failed with status ${response.status}.`, {
      status: response.status,
      data,
    });
  }

  return {
    response,
    text,
    isJson,
    data,
  };
}

module.exports = {
  apiPath,
  performRequest,
};
