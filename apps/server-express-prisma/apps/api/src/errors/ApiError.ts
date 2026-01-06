export class ApiError extends Error {
  statusCode: number;
  code: string;
  details?: unknown;

  constructor(args: {
    statusCode: number;
    code: string;
    message: string;
    details?: unknown;
  }) {
    super(args.message);
    this.statusCode = args.statusCode;
    this.code = args.code;
    this.details = args.details;
  }
}

