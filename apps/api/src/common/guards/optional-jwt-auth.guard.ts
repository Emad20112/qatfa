  import { ExecutionContext, Injectable } from "@nestjs/common";
  import { AuthGuard } from "@nestjs/passport";

  /**
   * مصادقة اختيارية: تمرّر المستخدم عند صلاحية الرمز، وتسمح بالمرور بدونه.
   * لا تُستخدم لأي مسار يحتاج هوية إلزامية.
   */
  @Injectable()
  export class OptionalJwtAuthGuard extends AuthGuard("jwt") {
    handleRequest<TUser = any>(
      err: any,
      user: any,
      _info: any,
      _context: ExecutionContext,
    ): TUser {
      if (err || !user) {
        // لا نرمي UnauthorizedException — الطلب مجهول ومسموح.
        return undefined as unknown as TUser;
      }
      return user as TUser;
    }
  }
