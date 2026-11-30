import {
  Controller,
  ForbiddenException,
  HttpCode,
  HttpStatus,
  Post,
  Body,
} from "@nestjs/common";
import { ApiExcludeController } from "@nestjs/swagger";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { IsIn, IsNotEmpty, IsOptional, IsString } from "class-validator";
import { User } from "../../database/entities/user.entity";
import { UserRole } from "@qatfa/shared-types";
import { AuthService } from "../auth/auth.service";

class SeedUserDto {
  @IsString()
  @IsNotEmpty()
  phoneNumber: string;

  @IsString()
  @IsNotEmpty()
  fullName: string;

  @IsOptional()
  @IsIn(["CUSTOMER", "SELLER", "ADMIN"])
  role?: "CUSTOMER" | "SELLER" | "ADMIN";
}

/**
 * ❌ غير موجود في الإنتاج ولا في Swagger.
 *
 * يُسجَّل فقط عندما يكون NODE_ENV=test و DB_ALLOW_IN_MEMORY=true، دون أي طريقة
 * لتفعيله في بيئة أخرى. الغرض الوحيد: إنشاء مستخدمين برول معروف لاختبارات E2E
 * (الوضع الافتراضي عبر OTP ينشئ CUSTOMER فقط، ورمز OTP محجوب عن أي مسار HTTP).
 *
 * الأمان:
 *  - لا يقبل الدور إلا من قائمة بيضاء.
 *  - لا يعدّل مستخدماً موجوداً.
 *  - لا يعيد أي بيانات حسّاسة.
 */
@ApiExcludeController()
@Controller("test-only")
export class TestSupportController {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly authService: AuthService,
  ) {}

  @Post("seed-user")
  @HttpCode(HttpStatus.CREATED)
  async seedUser(@Body() dto: SeedUserDto) {
    if (!TestSupportController.isEnabled()) {
      throw new ForbiddenException("Not available");
    }

    const normalized = dto.phoneNumber.trim();
    const existing = await this.userRepository.findOne({
      where: { phoneNumber: normalized },
    });
    if (existing) {
      return { created: false, id: existing.id, role: existing.role };
    }

    const saved = await this.userRepository.save(
      this.userRepository.create({
        phoneNumber: normalized,
        fullName: dto.fullName.trim(),
        role: (dto.role as UserRole) || UserRole.CUSTOMER,
        isActive: true,
      }),
    );

    return { created: true, id: saved.id, role: saved.role };
  }

  /**
   * إصدار جلسة حقيقية عبر AuthService (نفس مسار OTP الناجح) دون المرور بـ OTP.
   * لا يُفعّل إلا في بيئة الاختبار؛ لا يتحقق من كلمة مرور ولا يتخطى أي تحقق
   * مصرّح به في الإنتاج لأنه غير مسجّل هناك أصلاً.
   */
  @Post("login")
  @HttpCode(HttpStatus.OK)
  async login(@Body() dto: SeedUserDto) {
    if (!TestSupportController.isEnabled()) {
      throw new ForbiddenException("Not available");
    }

    const normalized = dto.phoneNumber.trim();
    let user = await this.userRepository.findOne({
      where: { phoneNumber: normalized },
      relations: ["store"],
    });
    if (!user) {
      user = await this.userRepository.save(
        this.userRepository.create({
          phoneNumber: normalized,
          fullName: dto.fullName.trim(),
          role: (dto.role as UserRole) || UserRole.CUSTOMER,
          isActive: true,
        }),
      );
    }

    const issued = await this.authService.issueSessionForUser(user, "qatfa-mobile", {
      platform: "mobile",
      scope: "user",
      deviceName: "e2e-test",
    });

    return { accessToken: issued.accessToken, userId: user.id, role: user.role };
  }

  static isEnabled(): boolean {
    return (
      process.env.NODE_ENV === "test" &&
      String(process.env.DB_ALLOW_IN_MEMORY ?? "").toLowerCase() === "true"
    );
  }
}
