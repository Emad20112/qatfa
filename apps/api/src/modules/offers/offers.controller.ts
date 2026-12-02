import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { AuthGuard } from "@nestjs/passport";
import { UserRole } from "@qatfa/shared-types";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Public, Roles } from "../../common/decorators/roles.decorator";
import { RolesGuard } from "../../common/guards/roles.guard";
import { User } from "../../database/entities/user.entity";
import { CreateOfferDto } from "./dto/create-offer.dto";
import { ModerateOfferDto } from "./dto/moderate-offer.dto";
import { OffersService } from "./offers.service";

@Controller()
export class OffersController {
  constructor(private readonly offersService: OffersService) {}

  @Public()
  @Get("offers")
  listPublic(@Query("type") type?: string) {
    return this.offersService.listPublic(type);
  }

  @Public()
  @Get("offers/vip")
  listVip() {
    return this.offersService.listPublic("VIP");
  }

  @Public()
  @Get("offers/:id")
  getPublic(@Param("id", ParseUUIDPipe) id: string) {
    return this.offersService.getPublic(id);
  }

  @UseGuards(AuthGuard("jwt"), RolesGuard)
  @Roles(UserRole.SELLER, UserRole.ADMIN)
  @Post("seller/offers")
  create(@CurrentUser() user: User, @Body() dto: CreateOfferDto) {
    return this.offersService.create(user, dto);
  }

  @UseGuards(AuthGuard("jwt"), RolesGuard)
  @Roles(UserRole.SELLER, UserRole.ADMIN)
  @Get("seller/offers")
  listMine(@CurrentUser() user: User) {
    return this.offersService.listMine(user);
  }

  @UseGuards(AuthGuard("jwt"), RolesGuard)
  @Roles(UserRole.SELLER, UserRole.ADMIN)
  @Get("seller/offers/products")
  listMyProducts(@CurrentUser() user: User) {
    return this.offersService.listMyProducts(user);
  }

  @UseGuards(AuthGuard("jwt"), RolesGuard)
  @Roles(UserRole.SELLER, UserRole.ADMIN)
  @Delete("seller/offers/:id")
  cancel(@Param("id", ParseUUIDPipe) id: string, @CurrentUser() user: User) {
    return this.offersService.cancel(id, user);
  }

  @UseGuards(AuthGuard("jwt"), RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.MODERATOR)
  @Get("admin/offers")
  listAdmin(@Query("status") status?: string) {
    return this.offersService.listAdmin(status);
  }

  @UseGuards(AuthGuard("jwt"), RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.MODERATOR)
  @Post("admin/offers/:id/approve")
  approve(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
    @Body() dto: ModerateOfferDto,
  ) {
    return this.offersService.approve(id, user, dto.notes);
  }

  @UseGuards(AuthGuard("jwt"), RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.MODERATOR)
  @Post("admin/offers/:id/reject")
  reject(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
    @Body() dto: ModerateOfferDto,
  ) {
    return this.offersService.reject(id, user, dto.notes);
  }
}