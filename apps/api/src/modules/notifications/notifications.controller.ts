import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Query,
  UseGuards,
} from "@nestjs/common";
import { AuthGuard } from "@nestjs/passport";
import { ApiBearerAuth, ApiOperation, ApiParam, ApiResponse, ApiTags } from "@nestjs/swagger";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { Notification } from "../../database/entities/notification.entity";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { User } from "../../database/entities/user.entity";
import { RedisService } from "../../common/redis/redis.service";
import { decodeCursor, encodeCursor } from "../../common/utils/cursor.util";
import {
  ApiErrorResponseDto,
  StandardSuccessResponseDto,
} from "../../common/dto/api-response.dto";

/**
 * إشعارات داخل التطبيق — تُنشأ في الخادم فقط.
 * لا Push عبر Firebase في هذه المرحلة (قرار D6).
 */
@ApiTags("Notifications (الإشعارات)")
@Controller("notifications")
@UseGuards(AuthGuard("jwt"))
@ApiBearerAuth()
export class NotificationsController {
  constructor(
    @InjectRepository(Notification)
    private readonly notificationRepository: Repository<Notification>,
    private readonly redisService: RedisService,
  ) {}

  @Get()
  @ApiOperation({
    summary: "قائمة إشعاراتي بالترقيم المؤشري",
    description: "أحدث الإشعارات أولاً، مع دعم فلتر غير المقروءة فقط.",
  })
  @ApiResponse({ status: 200, type: StandardSuccessResponseDto })
  async list(
    @CurrentUser() user: User,
    @Query()
    query: {
      cursor?: string;
      limit?: number;
      unreadOnly?: string | boolean;
    },
  ) {
    const limit = Math.min(Math.max(Number(query.limit) || 20, 1), 50);
    const qb = this.notificationRepository
      .createQueryBuilder("n")
      .where("n.userId = :userId", { userId: user.id });

    if (query.unreadOnly === "true" || query.unreadOnly === true) {
      qb.andWhere("n.isRead = :isRead", { isRead: false });
    }

    const decoded = decodeCursor(query.cursor);
    if (decoded && decoded.sortValue) {
      qb.andWhere("(n.createdAt, n.id) < (:cursorDate, :cursorId)", {
        cursorDate: new Date(decoded.sortValue),
        cursorId: decoded.id,
      });
    }

    qb.orderBy("n.createdAt", "DESC").addOrderBy("n.id", "DESC").take(limit + 1);
    const rows = await qb.getMany();
    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const last = page[page.length - 1];
    const nextCursor =
      hasMore && last ? encodeCursor(last.createdAt.toISOString(), last.id) : null;

    const unreadCount = await this.notificationRepository.count({
      where: { userId: user.id, isRead: false },
    });

    return {
      data: page,
      meta: { limit, hasMore, nextCursor, unreadCount },
      pagination: { nextCursor, hasMore, limit },
    };
  }

  @Get("unread-count")
  @ApiOperation({
    summary: "عدد الإشعارات غير المقروءة",
    description:
      "عدّاد خفيف يستخدمه جرس الإشعارات في التطبيق بدل تحميل القائمة. يعيد حقلي count وunreadCount لنفس القيمة لتفادي اختلاف القراءة بين الإصدارات.",
  })
  @ApiResponse({ status: 200, type: StandardSuccessResponseDto })
  async unreadCount(@CurrentUser() user: User) {
    const count = await this.notificationRepository.count({
      where: { userId: user.id, isRead: false },
    });
    return { data: { count, unreadCount: count } };
  }

  @Patch("read-all")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "تعليم كل إشعاراتي كمقروءة" })
  @ApiResponse({ status: 200, type: StandardSuccessResponseDto })
  async markAllRead(@CurrentUser() user: User) {
    const unread = await this.notificationRepository.find({
      where: { userId: user.id, isRead: false },
    });
    if (unread.length > 0) {
      for (const row of unread) row.isRead = true;
      await this.notificationRepository.save(unread);
    }
    await this.redisService.delByPattern(`notifications:${user.id}:*`);
    return { updated: unread.length };
  }

  @Patch(":id/read")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "تعليم إشعار كمقروء (idempotent، للمالك فقط)" })
  @ApiParam({ name: "id", description: "معرف الإشعار" })
  @ApiResponse({ status: 200, type: StandardSuccessResponseDto })
  @ApiResponse({ status: 404, description: "الإشعار غير موجود", type: ApiErrorResponseDto })
  async markRead(@CurrentUser() user: User, @Param("id") id: string) {
    const notification = await this.notificationRepository.findOne({
      where: { id, userId: user.id },
    });
    if (!notification) {
      // لا نكشف وجود إشعار يخص مستخدماً آخر.
      return { updated: false };
    }
    if (!notification.isRead) {
      notification.isRead = true;
      await this.notificationRepository.save(notification);
    }
    await this.redisService.delByPattern(`notifications:${user.id}:*`);
    return { updated: true };
  }
}
