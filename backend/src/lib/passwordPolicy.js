const PASSWORD_MIN_LENGTH = 8;
const BCRYPT_MAX_BYTES = 72;
const passwordByteLength = (value) => Buffer.byteLength(value, "utf8");

function validateNewPassword(password) {
  if (typeof password !== "string" || !password) {
    const error = new Error("This field is required."); error.statusCode = 400; error.field = "new_password"; throw error;
  }
  if (Array.from(password).length < PASSWORD_MIN_LENGTH) {
    const error = new Error("Password must contain at least 8 characters."); error.statusCode = 400; error.field = "new_password"; throw error;
  }
  if (passwordByteLength(password) > BCRYPT_MAX_BYTES) {
    const error = new Error("Password must be 72 bytes or fewer."); error.statusCode = 400; error.field = "new_password"; throw error;
  }
  return true;
}

module.exports = { PASSWORD_MIN_LENGTH, BCRYPT_MAX_BYTES, passwordByteLength, validateNewPassword };
