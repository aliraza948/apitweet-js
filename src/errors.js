class ApitweetError extends Error {
  constructor(message, { status, data } = {}) {
    super(message);
    this.name = "ApitweetError";
    this.status = status;
    this.data = data;
  }
}

module.exports = {
  ApitweetError,
};
