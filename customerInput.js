// Only fields from the customer add/edit forms may reach a database write.
const customerFields = [
  "firstName", "lastName", "email", "phoneNumber", "age", "country", "gender",
];

const MAX_SEARCH_LENGTH = 256;

function customerInput(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;

  const result = {};
  for (const field of customerFields) {
    if (!Object.prototype.hasOwnProperty.call(body, field)) continue;
    // URL-encoded forms submit strings. Reject ambiguous repeated or nested fields.
    if (typeof body[field] !== "string") return null;
    result[field] = body[field];
  }
  return Object.keys(result).length ? result : null;
}

function searchInput(value) {
  if (value === undefined) return "";
  if (typeof value !== "string" || value.length > MAX_SEARCH_LENGTH) return null;
  return value.trim();
}

module.exports = { customerInput, searchInput };
