export class NotFoundError extends Error {
  override name = 'NotFoundError';
}

/** A syntactically valid request for something the data does not offer, e.g. an unknown year. */
export class InvalidRequestError extends Error {
  override name = 'InvalidRequestError';
}
