import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import { ApiResponse } from "@qatfa/shared-types";
import { redactSensitiveData } from "../utils/redaction.util";

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse();
    const request = ctx.getRequest();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = "حدث خطأ داخلي في الخادم، يرجى المحاولة لاحقاً";
    let errorCode: string = "INTERNAL_SERVER_ERROR";
    let errorDetails: any = null;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const res = exception.getResponse();
      if (typeof res === "string") {
        message = res;
        errorCode = exception.name || "HTTP_ERROR";
      } else if (typeof res === "object" && res !== null) {
        const rawRes = res as Record<string, any>;
        message = rawRes.message || message;
        errorCode =
          rawRes.code ||
          rawRes.error ||
          (status === 400
            ? "VALIDATION_ERROR"
            : status === 401
              ? "UNAUTHORIZED"
              : status === 403
                ? "FORBIDDEN"
                : status === 404
                  ? "NOT_FOUND"
                  : status === 409
                    ? "CONFLICT"
                    : status === 429
                      ? "RATE_LIMITED"
                      : "HTTP_ERROR");

        if (Array.isArray(rawRes.message)) {
          errorDetails = rawRes.message;
        } else if (rawRes.details) {
          errorDetails = rawRes.details;
        }
      }
    } else if (exception instanceof Error) {
      // حجب وتنقية أي معطيات حساسة قد تظهر في مسار الطلب أو رسالة الخطأ
      const safeUrl = typeof request?.url === "string" ? request.url.split("?")[0] : "[UNKNOWN]";
      this.logger.error(
        `Unhandled Exception at ${safeUrl}: ${exception.message}`,
        exception.stack,
      );
      errorCode = exception.name || "INTERNAL_SERVER_ERROR";
    }

    const formattedMessage = Array.isArray(message) ? message.join("، ") : message;

    const payload: ApiResponse<null> = {
      success: false,
      statusCode: status,
      message: redactSensitiveData(formattedMessage),
      data: null,
      meta: null,
      pagination: null,
      error: errorDetails
        ? {
            code: String(errorCode),
            details: redactSensitiveData(errorDetails),
          }
        : redactSensitiveData(errorCode),
    };

    response.status(status).send(payload);
  }
}
