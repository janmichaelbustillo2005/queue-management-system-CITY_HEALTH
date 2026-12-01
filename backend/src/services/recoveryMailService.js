const env = require("../config/env");

async function deliver(template, recipient, data) {
  if (!env.recovery?.mailerUrl || !env.recovery?.mailerToken) {
    throw new Error("Recovery email delivery is not configured.");
  }
  const response = await fetch(env.recovery.mailerUrl + "/send", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: "Bearer " + env.recovery.mailerToken
    },
    body: JSON.stringify({ template, recipient, ...data }),
    signal: AbortSignal.timeout(12000)
  });
  if (!response.ok) throw new Error("Recovery email delivery is temporarily unavailable.");
}

module.exports = { deliver };
